import { randomInt } from 'node:crypto';
import payos from '../config/payos.js';
import supabaseAdmin from '../config/supabaseAdmin.js';

const unavailable = (res) => res.status(503).json({ success: false, message: 'Thanh toán chưa được cấu hình an toàn trên máy chủ' });

export const createPaymentLink = async (req, res) => {
  if (!supabaseAdmin) return unavailable(res);
  const amount = Number(req.body.amount);
  if (!Number.isSafeInteger(amount) || amount < 10000 || amount > 50000000) {
    return res.status(400).json({ success: false, message: 'Số tiền phải từ 10.000 đến 50.000.000 VNĐ' });
  }

  let orderCode;
  try {
    let inserted = false;
    for (let attempt = 0; attempt < 3 && !inserted; attempt += 1) {
      orderCode = randomInt(100000000, 999999999);
      const result = await supabaseAdmin.from('wallet_topups').insert({
        order_code: orderCode,
        user_id: req.auth.id,
        amount,
        status: 'pending',
      });
      if (!result.error) inserted = true;
      else if (result.error.code !== '23505') throw result.error;
    }
    if (!inserted) throw new Error('Could not allocate unique payment order');

    const payment = await payos.paymentRequests.create({
      orderCode,
      amount,
      description: `Topup ${orderCode}`,
      returnUrl: process.env.PAYOS_RETURN_URL || 'http://localhost:5173/wallet',
      cancelUrl: process.env.PAYOS_RETURN_URL || 'http://localhost:5173/wallet',
    });
    const { error: updateError } = await supabaseAdmin.from('wallet_topups')
      .update({ payment_link_id: payment.paymentLinkId || payment.id })
      .eq('order_code', orderCode);
    if (updateError) throw updateError;
    return res.json({ success: true, data: { checkoutUrl: payment.checkoutUrl, orderCode } });
  } catch (error) {
    console.error('Payment link creation failed:', error.message);
    if (orderCode) await supabaseAdmin.from('wallet_topups').update({ status: 'failed' }).eq('order_code', orderCode);
    return res.status(500).json({ success: false, message: 'Không thể tạo giao dịch thanh toán' });
  }
};

export const getPaymentStatus = async (req, res) => {
  if (!supabaseAdmin) return unavailable(res);
  const orderCode = Number(req.params.orderCode);
  if (!Number.isSafeInteger(orderCode)) return res.status(400).json({ success: false, message: 'Mã giao dịch không hợp lệ' });
  const { data, error } = await supabaseAdmin.from('wallet_topups')
    .select('order_code, amount, status')
    .eq('order_code', orderCode)
    .eq('user_id', req.auth.id)
    .maybeSingle();
  if (error) return res.status(500).json({ success: false, message: 'Không thể kiểm tra giao dịch' });
  if (!data) return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' });
  return res.json({ success: true, data });
};

export const receivePaymentWebhook = async (req, res) => {
  if (!supabaseAdmin) return unavailable(res);
  try {
    const payment = await payos.webhooks.verify(req.body);
    if (payment.code !== '00') return res.status(200).json({ success: true });

    const { data: topup, error } = await supabaseAdmin.from('wallet_topups')
      .select('order_code, amount, status')
      .eq('order_code', payment.orderCode)
      .maybeSingle();
    if (error) throw error;
    if (!topup || Number(topup.amount) !== Number(payment.amount)) {
      return res.status(400).json({ success: false, message: 'Giao dịch không khớp đơn hàng' });
    }
    if (topup.status !== 'paid') {
      const { error: creditError } = await supabaseAdmin.rpc('credit_wallet_topup', { p_order_code: payment.orderCode });
      if (creditError) throw creditError;
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Payment webhook rejected:', error.message);
    return res.status(400).json({ success: false });
  }
};

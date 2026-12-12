import supabase from '../config/supabase.js';
import transporter from '../config/nodemailer.js';
import { loginRequests } from '../store/store.js';
import { getIpLocation } from '../utils/ipLocation.js';
import { renderApprovalPage, renderLoginApprovalForm } from '../utils/htmlTemplate.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { hashPassword, isPasswordHash, verifyPassword } from '../utils/password.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters');
}

const publicUser = ({ password, two_factor_secret, ...user }) => user;

// Helper: Tạo Pending Login và gửi thông báo
export async function createPendingLoginAndNotify(user, req) {
  let ip = req.ip || req.socket.remoteAddress || 'Unknown IP';
  
  const locData = await getIpLocation(ip);
  ip = locData.ip;
  const location = locData.location;

  const requestId = crypto.randomUUID();
  loginRequests[requestId] = {
    id: requestId,
    user: user,
    email: user.email,
    role: user.role,
    ip: ip,
    location: location,
    device: req.headers['user-agent'] || 'Unknown Device',
    status: 'pending',
    timestamp: Date.now()
  };

  // Gửi email xác nhận cho Người dùng (User) đang cố gắng đăng nhập
  const mailOptions = {
    from: `"LearnHub Security" <${process.env.EMAIL_USER}>`,
    to: user.email, // Gửi về email của chính user đó
    subject: `🚨 Xác nhận yêu cầu đăng nhập LearnHub`,
    html: `
      <h2>Phát hiện đăng nhập mới vào tài khoản của bạn</h2>
      <p>Hệ thống ghi nhận một phiên đăng nhập mới với thông tin sau:</p>
      <p><strong>Tài khoản:</strong> ${user.email} (${user.role})</p>
      <p><strong>IP:</strong> ${ip}</p>
      <p><strong>Vị trí:</strong> ${location}</p>
      <p><strong>Thiết bị:</strong> ${String(req.headers['user-agent'] || 'Unknown Device').replace(/[&<>"']/g, '')}</p>
      <p>Nếu đây là bạn, vui lòng bấm CHẤP NHẬN để đăng nhập. Nếu không, hãy bấm TỪ CHỐI để bảo vệ tài khoản.</p>
      <br/>
      <a href="${process.env.API_PUBLIC_URL || 'http://localhost:3001'}/api/auth/email-approve?id=${requestId}">Mở trang xác nhận</a>
    `
  };
  transporter.sendMail(mailOptions).catch(console.error);

  return requestId;
}

export const loginRequest = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: 'Email và mật khẩu là bắt buộc' });
    }
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .single();

    if (error || !user) return res.status(401).json({ success: false, message: 'Sai email hoặc mật khẩu' });
    const { data: credential, error: credentialError } = await supabase
      .from('user_credentials').select('password_hash').eq('user_id', user.id).maybeSingle();
    if (credentialError || !credential) return res.status(401).json({ success: false, message: 'Sai email hoặc mật khẩu' });
    
    const storedPassword = credential.password_hash;
    const passwordValid = isPasswordHash(storedPassword)
      ? await verifyPassword(password, storedPassword)
      : storedPassword === password;

    if (!passwordValid) {
      let ip = req.ip || req.socket.remoteAddress || 'Unknown IP';
      const locData = await getIpLocation(ip);
      ip = locData.ip;
      const location = locData.location;

      const mailOptions = {
        from: `"LearnHub Security" <${process.env.EMAIL_USER}>`,
        to: user.email,
        subject: `🚨 Cảnh báo đăng nhập sai mật khẩu`,
        html: `
          <h2>Cảnh báo bảo mật</h2>
          <p>Hệ thống ghi nhận một nỗ lực đăng nhập sai mật khẩu vào tài khoản của bạn.</p>
          <p><strong>Tài khoản:</strong> ${user.email}</p>
          <p><strong>IP:</strong> ${ip}</p>
          <p><strong>Vị trí:</strong> ${location}</p>
          <p><strong>Thiết bị:</strong> ${req.headers['user-agent']}</p>
          <p>Nếu không phải bạn, vui lòng đổi mật khẩu ngay lập tức để đảm bảo an toàn.</p>
        `
      };
      transporter.sendMail(mailOptions).catch(console.error);
      
      return res.status(401).json({ success: false, message: 'Sai email hoặc mật khẩu' });
    }

    if (user.status === 'inactive') return res.status(403).json({ success: false, message: 'Tài khoản đã bị khóa' });

    // Migrate legacy plaintext credentials after a successful login.
    if (!isPasswordHash(storedPassword)) {
      const passwordHash = await hashPassword(password);
      const { error: migrationError } = await supabase
        .from('user_credentials')
        .update({ password_hash: passwordHash, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('password_hash', storedPassword);
      if (migrationError) console.error('Legacy password migration failed for user:', user.id);
    }

    const requestId = await createPendingLoginAndNotify(user, req);
    res.json({ success: true, pendingApproval: true, requestId });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

export const registerUser = async (req, res) => {
  try {
    const { email, password, username, fullname } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' || password.length < 12) {
      return res.status(400).json({ success: false, message: 'Email không hợp lệ hoặc mật khẩu dưới 12 ký tự' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const safeUsername = typeof username === 'string' && username.trim()
      ? username.trim().slice(0, 80)
      : normalizedEmail.split('@')[0];
    const { data: existing } = await supabase.from('users').select('id').eq('email', normalizedEmail).maybeSingle();
    if (existing) return res.status(409).json({ success: false, message: 'Email đã được sử dụng' });

    const { data: newUser, error } = await supabase.from('users').insert({
      username: safeUsername,
      email: normalizedEmail,
      full_name: typeof fullname === 'string' ? fullname.trim().slice(0, 120) : 'Người dùng mới',
      role: 'user',
      status: 'active',
      join_date: new Date().toISOString().slice(0, 10),
    }).select('id').single();
    if (error) throw error;
    const { error: credentialError } = await supabase.from('user_credentials').insert({
      user_id: newUser.id,
      password_hash: await hashPassword(password),
    });
    if (credentialError) {
      await supabase.from('users').delete().eq('id', newUser.id);
      throw credentialError;
    }
    return res.status(201).json({ success: true, message: 'Đăng ký thành công' });
  } catch (error) {
    console.error('Registration failed:', error.message);
    return res.status(500).json({ success: false, message: 'Không thể tạo tài khoản' });
  }
};

export const checkLoginStatus = (req, res) => {
  const { requestId } = req.query;
  const reqData = loginRequests[requestId];
  
  if (!reqData) return res.json({ status: 'not_found' });
  if (Date.now() - reqData.timestamp > 10 * 60 * 1000) {
    delete loginRequests[requestId];
    return res.json({ status: 'not_found' });
  }
  
  if (reqData.status === 'approved') {
    const token = jwt.sign(
      { id: reqData.user.id, email: reqData.user.email, role: reqData.user.role },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
    const refreshToken = jwt.sign(
      { id: reqData.user.id, email: reqData.user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    // Xoá request sau khi đã trả token thành công
    delete loginRequests[requestId];
    
    return res.json({
      status: 'approved',
      token: token,
      refreshToken: refreshToken,
      user: publicUser(reqData.user)
    });
  }
  
  if (reqData.status === 'rejected') {
    delete loginRequests[requestId];
    return res.json({ status: 'rejected' });
  }
  
  res.json({ status: 'pending' });
};

export const emailApprove = (req, res) => {
  const { id } = req.query;
  const reqData = loginRequests[id];
  if (!reqData) return res.send(renderApprovalPage('warning', 'Yêu cầu không tồn tại, đã hết hạn hoặc đã được xử lý. Vui lòng thử lại.'));
  if (Date.now() - reqData.timestamp > 10 * 60 * 1000) {
    delete loginRequests[id];
    return res.send(renderApprovalPage('warning', 'Yêu cầu đăng nhập đã hết hạn. Vui lòng thử lại.'));
  }
  return res.type('html').send(renderLoginApprovalForm(String(id)));
};

export const emailApproveAction = (req, res) => {
  const { id, action } = req.body;
  const reqData = loginRequests[id];
  if (!reqData || Date.now() - reqData.timestamp > 10 * 60 * 1000) {
    if (reqData) delete loginRequests[id];
    return res.send(renderApprovalPage('warning', 'Yêu cầu không tồn tại hoặc đã hết hạn. Vui lòng thử lại.'));
  }
  if (action === 'approve') {
    reqData.status = 'approved';
    res.send(renderApprovalPage('success', 'Đã CHẤP NHẬN đăng nhập thành công!<br/>Trình duyệt ở thiết bị kia sẽ tự động đăng nhập.'));
  } else if (action === 'reject') {
    reqData.status = 'rejected';
    res.send(renderApprovalPage('error', 'Đã TỪ CHỐI đăng nhập thành công để bảo vệ tài khoản.'));
  } else return res.status(400).send(renderApprovalPage('warning', 'Hành động không hợp lệ.'));
};

export const getPendingLogins = (req, res) => {
  const pending = Object.values(loginRequests)
    .filter(r => r.status === 'pending' && Date.now() - r.timestamp <= 10 * 60 * 1000)
    .map(({ user, ...request }) => ({ ...request, user: publicUser(user) }));
  res.json({ success: true, requests: pending });
};

export const approveLogin = (req, res) => {
  const { requestId, action } = req.body;
  if (loginRequests[requestId]) {
    loginRequests[requestId].status = action === 'approve' ? 'approved' : 'rejected';
    res.json({ success: true });
  } else {
    res.json({ success: false, message: 'Not found' });
  }
};

export const refreshToken = async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(401).json({ success: false, message: 'Không tìm thấy refresh token' });

  try {
    const decoded = jwt.verify(refreshToken, JWT_SECRET);
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', decoded.id)
      .single();

    if (error || !user || user.status === 'inactive') {
      return res.status(401).json({ success: false, message: 'Token không hợp lệ hoặc tài khoản bị khóa' });
    }

    const newToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
    const newRefreshToken = jwt.sign(
      { id: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      token: newToken,
      refreshToken: newRefreshToken,
      user: publicUser(user)
    });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Refresh token hết hạn hoặc không hợp lệ' });
  }
};

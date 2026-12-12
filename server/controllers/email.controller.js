import transporter from '../config/nodemailer.js';

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

export const sendCertificate = async (req, res) => {
  const { courseName, userName, pdfBase64 } = req.body;
  const email = req.auth.email;

  if (!email || !pdfBase64) {
    return res.status(400).json({ success: false, message: 'Thiếu email hoặc file chứng chỉ' });
  }

  if (typeof pdfBase64 !== 'string' || pdfBase64.length > 8_000_000) {
    return res.status(400).json({ success: false, message: 'File chứng chỉ không hợp lệ' });
  }
  const base64Content = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64Content)) {
    return res.status(400).json({ success: false, message: 'File chứng chỉ không hợp lệ' });
  }
  const pdf = Buffer.from(base64Content, 'base64');
  if (pdf.subarray(0, 5).toString() !== '%PDF-') {
    return res.status(400).json({ success: false, message: 'Chỉ chấp nhận file PDF' });
  }
  const safeCourseName = String(courseName || 'Khoa hoc').replace(/[^\p{L}\p{N}_ -]/gu, '').slice(0, 80);
  const mailOptions = {
    from: `"LearnHub Certification" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: `🎓 Chúc mừng! Chứng chỉ khóa học ${courseName} của bạn`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #0284c7; text-align: center;">Chúc Mừng Bạn Đã Hoàn Thành Khóa Học!</h2>
        <p>Chào <strong>${escapeHtml(userName)}</strong>,</p>
        <p>Hệ thống LearnHub xin chúc mừng bạn đã xuất sắc hoàn thành khóa học <strong>${escapeHtml(safeCourseName)}</strong>.</p>
        <p>Thành quả học tập của bạn đã được ghi nhận. Vui lòng kiểm tra file đính kèm để nhận chứng chỉ hoàn thành khóa học của mình.</p>
        <br/>
        <p>Chúc bạn gặt hái thêm nhiều thành công trên con đường học tập và sự nghiệp!</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px; text-align: center;">Hệ thống giáo dục trực tuyến LearnHub.</p>
      </div>
    `,
    attachments: [
      {
        filename: `ChungChi_${safeCourseName.replace(/\s+/g, '_')}.pdf`,
        content: pdf
      }
    ]
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`Đã gửi chứng chỉ đến email: ${email}`);
    res.json({ success: true, message: 'Certificate sent successfully' });
  } catch (error) {
    console.error('Lỗi khi gửi email chứng chỉ:', error);
    res.status(500).json({ success: false, message: 'Failed to send certificate' });
  }
};

export const sendAdminEmail = async (req, res) => {
  const { emails, subject, content, level } = req.body;

  if (!emails || !Array.isArray(emails) || emails.length === 0 || !subject || !content) {
    return res.status(400).json({ success: false, message: 'Thiếu thông tin người nhận, tiêu đề hoặc nội dung' });
  }

  if (emails.length > 100 || emails.some((email) => typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      typeof subject !== 'string' || subject.length > 160 || /[\r\n]/.test(subject) || typeof content !== 'string' || content.length > 10000) {
    return res.status(400).json({ success: false, message: 'Thông tin email vượt giới hạn cho phép' });
  }

  let color = '#3b82f6'; // info (blue)
  if (level === 'warning') color = '#f59e0b';
  if (level === 'error') color = '#ef4444';
  if (level === 'success') color = '#10b981';

  const mailOptions = {
    from: `"LearnHub System" <${process.env.EMAIL_USER}>`,
    to: emails.join(','), // Gửi BCC hoặc To danh sách
    subject: subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: ${color}; border-bottom: 2px solid ${color}; padding-bottom: 10px;">${escapeHtml(subject)}</h2>
        <div style="color: #334155; line-height: 1.6; font-size: 15px; white-space: pre-wrap;">${escapeHtml(content)}</div>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px; text-align: center;">Đây là email tự động từ hệ thống giáo dục trực tuyến LearnHub. Vui lòng không trả lời trực tiếp email này.</p>
      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`Đã gửi thông báo Admin đến ${emails.length} người dùng.`);
    res.json({ success: true, message: 'Admin email sent successfully' });
  } catch (error) {
    console.error('Lỗi khi gửi email admin:', error);
    res.status(500).json({ success: false, message: 'Failed to send admin email' });
  }
};

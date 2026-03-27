// server/services/emailService.js
const nodemailer = require("nodemailer");
require("dotenv").config();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendWelcomeEmail = async (email, tempPassword, role) => {
  const resetLink = `${process.env.FRONTEND_URL}/reset-password?email=${encodeURIComponent(email)}&tempPassword=${encodeURIComponent(tempPassword)}`;
  const roleLabel = role === "client_admin" ? "Client Admin" : "User";
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2c3e50;">Welcome to BI Analytics Portal!</h2>
      <p>Your ${roleLabel} account has been successfully created. Here are your credentials:</p>
      <div style="background: #f8f9fa; padding: 15px; border-radius: 5px;">
        <p><strong>Username:</strong> ${email}</p>
        <p><strong>Temporary Password:</strong> ${tempPassword}</p>
      </div>
      <p style="margin-top: 20px;">Please reset your password immediately:</p>
      <a href="${resetLink}" style="display: inline-block; background: #3498db; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a>
      <p style="margin-top: 30px; color: #7f8c8d;">If you didn't request this account, please contact support immediately.</p>
    </div>
  `;
  await transporter.sendMail({
    from: `"BI Analytics Portal" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: `Your ${roleLabel} Account Created`,
    html,
  });
  console.log(`Welcome email sent to ${email}`);
};

module.exports = { sendWelcomeEmail };

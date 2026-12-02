// backend/utils/email.js
const nodemailer = require('nodemailer');
const { Resend } = require('resend');

const FRONTEND_URL = process.env.FRONTEND_URL || 'https://ultimate-social-app.vercel.app';
const SENDER_EMAIL = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'onboarding@resend.dev';

const buildEmailTemplate = ({ subject, otp, purpose = 'verify' }) => {
  const safeOtp = String(otp || '').trim();
  if (purpose === 'reset' || /reset/i.test(subject)) {
    return {
      title: 'Reset Your Password',
      intro: 'Use the one-time verification code below to reset your SocialVerse ∞ password.',
      footer: 'Expires in 10 minutes. If you did not request a password reset, ignore this email.',
      buttonHtml: '',
    };
  }
  if (purpose === '2fa' || /2fa/i.test(subject)) {
    return {
      title: 'Two-Factor Authentication Code',
      intro: 'Enter this security code in your active SocialVerse ∞ login prompt to complete sign-in.',
      footer: 'Expires in 10 minutes. Never share this code with anyone.',
      buttonHtml: '',
    };
  }
  return {
    title: 'Verify Your Account',
    intro: `Welcome to SocialVerse ∞! Enter this code on ${FRONTEND_URL}/verify-account to verify your email address.`,
    footer: `This code expires in 15 minutes. Code: ${safeOtp}`,
    buttonHtml: `<div style="text-align:center;margin-bottom:20px;"><a href="${FRONTEND_URL}/verify-account" style="background-color:#4f46e5;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;">Open Verification Page</a></div>`,
  };
};

exports.sendOtpEmail = async (to, otp, subject = 'Your Verification Code', purpose) => {
  try {
    const tpl = buildEmailTemplate({ subject, otp, purpose });
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #4f46e5; text-align: center;">${tpl.title}</h2>
        <p style="font-size: 16px; color: #333;">Hello,</p>
        <p>${tpl.intro}</p>
        <div style="background-color: #f3f4f6; padding: 15px; text-align: center; border-radius: 8px; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #111827;">${otp}</span>
        </div>
        ${tpl.buttonHtml}
        <p style="font-size: 12px; color: #888; text-align: center;">${tpl.footer}</p>
      </div>
    `;

    // 1. Primary HTTPS transport (Resend API — works on Render Free tier where SMTP ports are blocked)
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const { error } = await resend.emails.send({
        from: `SocialVerse Team <${SENDER_EMAIL}>`,
        to: [to],
        subject,
        html,
      });
      if (error) {
        console.error('❌ RESEND EMAIL ERROR:', error.message || error);
      } else {
        console.log(`✅ Email sent via Resend HTTPS API to ${to}`);
        return true;
      }
    }

    // 2. SMTP fallback (with explicit socket timeouts so requests never hang indefinitely)
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const transporter = nodemailer.createTransport({
        service: process.env.EMAIL_SERVICE || 'gmail',
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });
      const info = await transporter.sendMail({
        from: `"SocialVerse Team" <${process.env.EMAIL_USER}>`,
        to,
        subject,
        html,
      });
      console.log(`✅ Email sent via SMTP! Message ID: ${info.messageId}`);
      return true;
    }

    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_MOCK_EMAIL !== 'true') {
      console.error('❌ EMAIL CONFIGURATION ERROR: RESEND_API_KEY or EMAIL_USER/EMAIL_PASS required in production.');
      return false;
    }
    console.log(`[📧 MOCK MODE] Email service not configured in dev. Code for ${to}: [${otp}]`);
    return true;
  } catch (error) {
    console.error('❌ EMAIL DISPATCH ERROR:', error.message);
    return process.env.NODE_ENV === 'development';
  }
};

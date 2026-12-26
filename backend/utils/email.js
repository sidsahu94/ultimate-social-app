// backend/utils/email.js
const nodemailer = require('nodemailer');
const { Resend } = require('resend');

const FRONTEND_URL = process.env.FRONTEND_URL || 'https://ultimate-social-app.vercel.app';
const SENDER_EMAIL = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'onboarding@resend.dev';

const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildEmailTemplate = ({ subject, otp, purpose = 'verify' }) => {
  const safeOtp = escapeHtml(String(otp || '').trim());
  const safeUrl = escapeHtml(FRONTEND_URL);
  if (purpose === 'reset' || /reset/i.test(subject)) {
    return {
      title: 'Reset Your Password',
      intro: 'Use the one-time verification code below to reset your SocialVerse password.',
      footer: 'Expires in 10 minutes. If you did not request a password reset, ignore this email.',
      buttonHtml: '',
    };
  }
  if (purpose === '2fa' || /2fa/i.test(subject)) {
    return {
      title: 'Two-Factor Authentication Code',
      intro: 'Enter this security code in your active SocialVerse login prompt to complete sign-in.',
      footer: 'Expires in 10 minutes. Never share this code with anyone.',
      buttonHtml: '',
    };
  }
  return {
    title: 'Verify Your Account',
    intro: `Welcome to SocialVerse. Enter this code on ${safeUrl}/verify-account to verify your email address.`,
    footer: `This code expires in 15 minutes. Code: ${safeOtp}`,
    buttonHtml: `<div style="text-align:center;margin-bottom:20px;"><a href="${safeUrl}/verify-account" style="background-color:#C9957A;color:#140F12;padding:12px 24px;text-decoration:none;border-radius:4px;font-weight:bold;display:inline-block;">Open Verification Page</a></div>`,
  };
};

exports.sendOtpEmail = async (to, otp, subject = 'Your Verification Code', purpose) => {
  try {
    const safeOtp = escapeHtml(String(otp || '').trim());
    const tpl = buildEmailTemplate({ subject, otp, purpose });
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background-color: #141013; color: #EFE7DC; border: 1px solid #2E262A; border-radius: 4px;">
        <h2 style="color: #C9957A; text-align: center; margin-top: 0;">${tpl.title}</h2>
        <p style="font-size: 15px; color: #EFE7DC;">Hello,</p>
        <p style="font-size: 14px; color: #C9CED6; line-height: 1.5;">${tpl.intro}</p>
        <div style="background-color: #1A1518; border: 1px solid #C9957A; padding: 16px; text-align: center; border-radius: 4px; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #EFE7DC; font-family: monospace;">${safeOtp}</span>
        </div>
        ${tpl.buttonHtml}
        <p style="font-size: 12px; color: #9E968E; text-align: center;">${tpl.footer}</p>
      </div>
    `;

    // 1. Brevo HTTPS API (free 300/day, works with verified Gmail sender & never blocked on Render Free tier)
    if (process.env.BREVO_API_KEY) {
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'SocialVerse Team', email: SENDER_EMAIL },
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (brevoRes.ok) {
        console.log(`Email sent via Brevo HTTPS API to ${to}`);
        return true;
      }
      const errText = await brevoRes.text().catch(() => '');
      console.error('BREVO EMAIL ERROR:', brevoRes.status, errText.slice(0, 200));
    }

    // 2. Resend HTTPS API (requires verified custom domain for non-owner recipients)
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const { error } = await resend.emails.send({
        from: `SocialVerse Team <${SENDER_EMAIL}>`,
        to: [to],
        subject,
        html,
      });
      if (error) {
        console.error('RESEND EMAIL ERROR:', error.message || error);
      } else {
        console.log(`Email sent via Resend HTTPS API to ${to}`);
        return true;
      }
    }

    // 3. SMTP fallback (Gmail App Password, explicit timeouts prevent hanging requests)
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
      console.log(`Email sent via SMTP. Message ID: ${info.messageId}`);
      return true;
    }

    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_MOCK_EMAIL !== 'true') {
      console.error('EMAIL CONFIGURATION ERROR: BREVO_API_KEY, RESEND_API_KEY, or EMAIL_USER/EMAIL_PASS required in production.');
      return false;
    }
    console.log(`[DEV EMAIL] Delivery provider not configured; OTP generated for ${to}.`);
    return true;
  } catch (error) {
    console.error('EMAIL DISPATCH ERROR:', error.message);
    return process.env.NODE_ENV === 'development';
  }
};

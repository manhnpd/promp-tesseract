/**
 * Email service. Uses Resend in production; in dev, logs to console.
 */

interface EmailArgs {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export function isResendConfigured(): boolean {
  return !!process.env.RESEND_API_KEY;
}

const FROM_EMAIL = process.env.EMAIL_FROM ?? 'Prompt Optimizer <noreply@promptoptimizer.app>';

export async function sendEmail(args: EmailArgs): Promise<{ sent: boolean; via: 'resend' | 'console'; id?: string }> {
  if (isResendConfigured()) {
    try {
      const { Resend } = await import('resend');
      const resend = new Resend(process.env.RESEND_API_KEY!);
      const result = await resend.emails.send({
        from: FROM_EMAIL,
        to: args.to,
        subject: args.subject,
        html: args.html,
        text: args.text,
      });
      if ('error' in result && result.error) {
        throw new Error(result.error.message);
      }
      const id = 'data' in result ? result.data?.id : undefined;
      return { sent: true, via: 'resend', id };
    } catch (err) {
      console.error('[email] Resend failed, falling back to console:', err);
      logEmailToConsole(args);
      return { sent: false, via: 'console' };
    }
  }
  logEmailToConsole(args);
  return { sent: true, via: 'console' };
}

function logEmailToConsole(args: EmailArgs) {
  console.log('──────────────────────────────────────────────');
  console.log('[email/mock] To:', args.to);
  console.log('[email/mock] Subject:', args.subject);
  console.log('[email/mock] Text:', args.text ?? '(see html)');
  console.log('──────────────────────────────────────────────');
}

// ─────────────────────────────────────────────────────────
// HTML templates (Vietnamese + English)
// ─────────────────────────────────────────────────────────

interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export function welcomeEmail(name: string, locale: 'vi' | 'en' = 'vi'): EmailTemplate {
  if (locale === 'en') {
    return {
      subject: 'Welcome to Prompt Optimizer!',
      text: `Hi ${name || 'there'},\n\nThanks for signing up! You can now optimize prompts with AI, save them to your dashboard, and publish to the public Gallery.\n\nGet started: https://promptoptimizer.app\n\n— The Prompt Optimizer team`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
        <h1 style="color:#7c3aed;">Welcome aboard 🎉</h1>
        <p>Hi ${name || 'there'},</p>
        <p>Thanks for signing up. You can now optimize prompts with AI, save them, and publish to the Gallery.</p>
        <p><a href="https://promptoptimizer.app" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Open Dashboard</a></p>
        <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
        <p style="color:#666;font-size:12px;">— The Prompt Optimizer team</p>
      </div>`,
    };
  }
  return {
    subject: 'Chào mừng bạn đến với Prompt Optimizer!',
    text: `Xin chào ${name || 'bạn'},\n\nCảm ơn bạn đã đăng ký! Giờ bạn có thể tối ưu prompt với AI, lưu vào Dashboard và đăng công khai lên Gallery.\n\nBắt đầu: https://promptoptimizer.app\n\n— Đội ngũ Prompt Optimizer`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
      <h1 style="color:#7c3aed;">Chào mừng 🎉</h1>
      <p>Xin chào ${name || 'bạn'},</p>
      <p>Cảm ơn bạn đã đăng ký. Bạn có thể tối ưu prompt với AI, lưu vào Dashboard và đăng công khai lên Gallery.</p>
      <p><a href="https://promptoptimizer.app" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Mở Dashboard</a></p>
      <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
      <p style="color:#666;font-size:12px;">— Đội ngũ Prompt Optimizer</p>
    </div>`,
  };
}

export function passwordResetEmail(
  resetUrl: string,
  locale: 'vi' | 'en' = 'vi',
): EmailTemplate {
  if (locale === 'en') {
    return {
      subject: 'Reset your Prompt Optimizer password',
      text: `Click this link to reset your password:\n${resetUrl}\n\nThis link expires in 1 hour.`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
        <h1 style="color:#7c3aed;">Reset password</h1>
        <p>Click the button below to set a new password. The link expires in 1 hour.</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Reset password</a></p>
        <p style="color:#666;font-size:12px;">If you didn't request this, you can ignore this email.</p>
      </div>`,
    };
  }
  return {
    subject: 'Đặt lại mật khẩu Prompt Optimizer',
    text: `Click vào link để đặt lại mật khẩu:\n${resetUrl}\n\nLink hết hạn sau 1 giờ.`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
      <h1 style="color:#7c3aed;">Đặt lại mật khẩu</h1>
      <p>Click vào nút bên dưới để đặt mật khẩu mới. Link hết hạn sau 1 giờ.</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Đặt lại mật khẩu</a></p>
      <p style="color:#666;font-size:12px;">Nếu bạn không yêu cầu điều này, có thể bỏ qua email.</p>
    </div>`,
  };
}

export function verificationEmail(
  verifyUrl: string,
  locale: 'vi' | 'en' = 'vi',
): EmailTemplate {
  if (locale === 'en') {
    return {
      subject: 'Verify your email',
      text: `Welcome! Verify your email to unlock all features:\n${verifyUrl}`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
        <h1 style="color:#7c3aed;">Verify your email</h1>
        <p>Click the button to verify your email and unlock all features.</p>
        <p><a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Verify email</a></p>
      </div>`,
    };
  }
  return {
    subject: 'Xác minh email của bạn',
    text: `Chào mừng! Xác minh email để mở khoá tất cả tính năng:\n${verifyUrl}`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
      <h1 style="color:#7c3aed;">Xác minh email</h1>
      <p>Click vào nút bên dưới để xác minh email và mở khoá tất cả tính năng.</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Xác minh email</a></p>
    </div>`,
  };
}

export interface WeeklyDigestStats {
  promptCount: number;
  publicCount: number;
  tokensUsed: number;
  /** Locale-driven greeting — mirrors welcomeEmail pattern */
  locale?: 'vi' | 'en';
}

export function weeklyDigestEmail(
  name: string,
  stats: WeeklyDigestStats,
  appUrl: string = 'https://promptoptimizer.app',
): EmailTemplate {
  const locale = stats.locale ?? 'vi';
  const greeting = name?.trim() ? (locale === 'en' ? `Hi ${name}` : `Xin chào ${name}`) : (locale === 'en' ? 'Hi there' : 'Xin chào bạn');

  if (locale === 'en') {
    return {
      subject: `Your week with Prompt Optimizer — ${stats.promptCount} prompts optimized`,
      text: [
        greeting,
        '',
        `Here's your week:`,
        `• ${stats.promptCount} prompts optimized`,
        `• ${stats.publicCount} published to the Gallery`,
        `• ${stats.tokensUsed.toLocaleString('en-US')} tokens used`,
        '',
        stats.promptCount >= 50
          ? 'You\'re a power user! Upgrade to Pro for unlimited tokens and access to Claude & GPT-4o.'
          : 'Want more tokens and access to other models? Upgrade to Pro:',
        '',
        `${appUrl}/pricing`,
        '',
        '— The Prompt Optimizer team',
      ].join('\n'),
      html: renderDigestHtml({ greeting, promptCount: stats.promptCount, publicCount: stats.publicCount, tokensUsed: stats.tokensUsed, cta: `${appUrl}/pricing`, appUrl, locale: 'en' }),
    };
  }

  return {
    subject: `Tuần qua bạn đã tối ưu ${stats.promptCount} prompt`,
    text: [
      greeting,
      '',
      `Tổng kết tuần:`,
      `• ${stats.promptCount} prompt đã tối ưu`,
      `• ${stats.publicCount} đã đăng công khai lên Gallery`,
      `• ${stats.tokensUsed.toLocaleString('vi-VN')} token đã dùng`,
      '',
      stats.promptCount >= 50
        ? 'Bạn đang dùng rất tích cực! Nâng cấp Pro để có token không giới hạn và dùng Claude + GPT-4o.'
        : 'Muốn có thêm token và truy cập model khác? Nâng cấp Pro:',
      '',
      `${appUrl}/pricing`,
      '',
      '— Đội ngũ Prompt Optimizer',
    ].join('\n'),
    html: renderDigestHtml({ greeting, promptCount: stats.promptCount, publicCount: stats.publicCount, tokensUsed: stats.tokensUsed, cta: `${appUrl}/pricing`, appUrl, locale: 'vi' }),
  };
}

function renderDigestHtml(opts: {
  greeting: string;
  promptCount: number;
  publicCount: number;
  tokensUsed: number;
  cta: string;
  appUrl: string;
  locale: 'vi' | 'en';
}): string {
  const isVi = opts.locale === 'vi';
  return `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">${isVi ? '📊 Tổng kết tuần' : '📊 Your weekly digest'}</h1>
    <p>${opts.greeting},</p>
    <p>${isVi ? 'Đây là những gì bạn đã làm tuần qua:' : 'Here\'s what you did this week:'}</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">${isVi ? '📝 Prompt đã tối ưu' : '📝 Prompts optimized'}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${opts.promptCount}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">${isVi ? '🌐 Đã đăng công khai' : '🌐 Published'}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${opts.publicCount}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;">⚡ ${isVi ? 'Token đã dùng' : 'Tokens used'}</td>
        <td style="padding:8px 0;text-align:right;font-weight:bold;">${opts.tokensUsed.toLocaleString(isVi ? 'vi-VN' : 'en-US')}</td>
      </tr>
    </table>
    ${opts.promptCount >= 50
      ? `<p><strong>${isVi ? '🎉 Bạn đang dùng rất tích cực!' : '🎉 You\'re a power user!'}</strong> ${isVi ? 'Nâng cấp Pro để có token không giới hạn và dùng Claude + GPT-4o.' : 'Upgrade to Pro for unlimited tokens and access to Claude & GPT-4o.'}</p>`
      : `<p>${isVi ? 'Muốn có thêm token và truy cập model khác?' : 'Want more tokens and access to other models?'}</p>`}
    <p><a href="${opts.cta}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">${isVi ? 'Mở khóa Pro' : 'Unlock Pro'}</a></p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">${isVi ? 'Bạn có thể tắt email tổng kết tại ' : 'You can disable this digest at '}<a href="${opts.appUrl}/settings" style="color:#7c3aed;">${isVi ? 'Cài đặt' : 'Settings'}</a>.</p>
  </div>`;
}
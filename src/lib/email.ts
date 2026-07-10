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
/**
 * Team invite email — sent to the invited person when a team owner/admin
 * invites them. Includes Accept CTA + role description + expiry.
 */
export function teamInviteEmail(args: {
  inviterName: string;
  inviterEmail: string;
  teamName: string;
  teamSlug: string;
  role: 'admin' | 'member' | 'viewer';
  inviteUrl: string;
  expiresInDays: number;
}): EmailTemplate {
  const ROLE_DESC: Record<string, string> = {
    admin: 'quản lý thành viên, mời người mới, và chia sẻ prompt với team',
    member: 'tạo, chỉnh sửa và chia sẻ prompt trong team',
    viewer: 'xem các prompt được chia sẻ trong team (chỉ đọc)',
  };
  const roleVi = args.role === 'admin' ? 'Admin' : args.role === 'member' ? 'Member' : 'Viewer';
  const inv = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lời mời vào team ${inv(args.teamName)}</title></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;padding:40px 16px;"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(0,0,0,0.08);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#7c3aed 0%,#a855f7 50%,#ec4899 100%);padding:32px 32px 24px;text-align:center;"><div style="display:inline-block;background:rgba(255,255,255,0.2);border-radius:12px;padding:8px 12px;font-weight:700;color:#fff;font-size:18px;letter-spacing:0.5px;">✨ Prompt Optimizer</div></td></tr>
<tr><td style="padding:32px;">
<h1 style="margin:0 0 8px 0;font-size:24px;font-weight:700;color:#0f172a;">Bạn được mời vào team</h1>
<p style="margin:0 0 24px 0;font-size:14px;color:#64748b;">Lời mời từ <strong style="color:#0f172a;">${inv(args.inviterName)}</strong></p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin-bottom:24px;"><tr><td>
<div style="font-size:18px;font-weight:600;color:#0f172a;margin-bottom:4px;">${inv(args.teamName)}</div>
<div style="font-size:13px;color:#64748b;margin-bottom:12px;">/${inv(args.teamSlug)} · Prompt Optimizer</div>
<div style="display:inline-block;background:#7c3aed;color:#fff;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;padding:4px 10px;border-radius:999px;">${roleVi}</div>
<div style="margin-top:10px;font-size:13px;color:#475569;line-height:1.5;">Vai trò này cho phép bạn ${ROLE_DESC[args.role]}.</div>
</td></tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:8px 0 24px 0;"><a href="${args.inviteUrl}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#a855f7);color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 32px;border-radius:10px;box-shadow:0 2px 8px rgba(124,58,237,0.25);">Chấp nhận lời mời →</a></td></tr></table>
<p style="margin:0 0 24px 0;font-size:12px;color:#94a3b8;line-height:1.5;word-break:break-all;">Nút không hoạt động? Copy link này vào trình duyệt:<br><a href="${args.inviteUrl}" style="color:#7c3aed;text-decoration:underline;">${args.inviteUrl}</a></p>
<hr style="border:0;border-top:1px solid #e2e8f0;margin:24px 0;">
<p style="margin:0 0 8px 0;font-size:12px;color:#94a3b8;line-height:1.5;">⏰ Lời mời hết hạn sau <strong>${args.expiresInDays} ngày</strong>.</p>
<p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">Không phải bạn? Có thể bỏ qua email này.</p>
</td></tr></table>
<p style="margin:16px 0 0 0;text-align:center;font-size:11px;color:#94a3b8;">© 2026 Prompt Optimizer</p>
</td></tr></table>
</body></html>`;

  return {
    subject: `[Prompt Optimizer] ${args.inviterName} mời bạn vào team "${args.teamName}"`,
    text: [
      `${args.inviterName} mời bạn vào team "${args.teamName}" trên Prompt Optimizer.`,
      '',
      `Vai trò: ${roleVi} — ${ROLE_DESC[args.role]}.`,
      '',
      `Chấp nhận lời mời: ${args.inviteUrl}`,
      '',
      `Lời mời hết hạn sau ${args.expiresInDays} ngày.`,
      `Không phải bạn? Bỏ qua email này.`,
    ].join('\n'),
    html,
  };
}

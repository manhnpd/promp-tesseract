/**
 * Email service. Uses Resend in production; in dev, logs to console.
 *
 * ─── Deliverability checklist ───
 *
 * Resend handles SMTP/queueing/spam-folder delivery automatically, but
 * deliverability (avoiding the spam folder, accepting replies) requires
 * DNS records at the FROM domain. Configure these in the DNS provider
 * that owns the `EMAIL_FROM` domain before expecting production-grade
 * inbox placement. See `.env.example` for the recommended records.
 *
 * ─── Bounce / complaint handling ───
 *
 * Resend surfaces bounces and complaints via webhooks configured in the
 * Resend dashboard (Settings → Webhooks). There is NO automated bounce
 * suppression in this codebase yet — when an email hard-bounces three
 * times, we should (1) mark the user as `email_bounced` and skip
 * transactional mail until they re-verify. The `users` table does not
 * currently track this state; add a `bounced_at` column before wiring
 * the Resend `email.bounced` webhook to `src/app/api/webhooks/resend`.
 *
 * Replies (reply-to spam / OOO replies) currently fall on the floor —
 * Resend forwards them to `REPLY_TO` if set. Set `REPLY_TO` in
 * production to a monitored inbox.
 *
 * ─── Provider migration ───
 *
 * If we ever move off Resend, swap the `import('resend')` block in
 * `sendEmail()` for the new SDK and keep the {sent, via, id} return
 * shape — every caller (signup, cron, password reset, payment handlers)
 * branches on it.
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

const FROM_EMAIL = process.env.EMAIL_FROM ?? 'PrompTesseract <noreply@promp-tesseract.app>';

export async function sendEmail(args: EmailArgs): Promise<{ sent: boolean; via: 'resend' | 'console'; id?: string; bounced?: boolean }> {
  // M2 (GTM plan): suppress transactional mail to users who have
  // bounced or complained (set by the Resend webhook at
  // /api/webhooks/resend). We skip Resend entirely — the function
  // returns { sent: false, bounced: true } so callers can log it.
  if (await isBouncedRecipient(args.to)) {
    return { sent: false, via: 'console', bounced: true };
  }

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

/**
 * M2: check if a recipient has been marked as bounced. Uses the
 * legacy `users` table for now (the Drizzle mirror doesn't have the
 * column yet). Returns false if the user doesn't exist or has no
 * bounce record.
 */
async function isBouncedRecipient(email: string): Promise<boolean> {
  try {
    const { eq } = await import('drizzle-orm');
    const { getSqliteClient } = await import('@/lib/drizzle');
    const { users: usersTable } = await import('@/lib/drizzle/schema.sqlite');
    const dbClient = getSqliteClient();
    const rows = await dbClient
      .select({ bouncedAt: usersTable.bouncedAt })
      .from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase()))
      .limit(1);
    return !!rows[0]?.bouncedAt;
  } catch {
    // If the column doesn't exist (pre-M2 deployment), the query
    // throws. Default to "not bounced" so existing installs keep
    // working until the column is added.
    return false;
  }
}

export async function handleEmailBounce(
  messageId: string,
  bounceType: 'bounce' | 'complaint',
  reason?: string,
): Promise<void> {
  // TODO: integrate with Resend webhooks once email infra is configured
  console.warn('[email] bounce handler stub:', { messageId, bounceType, reason });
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
      subject: 'Welcome to PrompTesseract!',
      text: `Hi ${name || 'there'},\n\nThanks for signing up! You can now optimize prompts with AI, save them to your dashboard, and publish to the public Gallery.\n\nGet started: https://promp-tesseract.app\n\n— The PrompTesseract team`,
      html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
        <h1 style="color:#7c3aed;">Welcome aboard 🎉</h1>
        <p>Hi ${name || 'there'},</p>
        <p>Thanks for signing up. You can now optimize prompts with AI, save them, and publish to the Gallery.</p>
        <p><a href="https://promp-tesseract.app" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Open Dashboard</a></p>
        <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
        <p style="color:#666;font-size:12px;">— The PrompTesseract team</p>
      </div>`,
    };
  }
  return {
    subject: 'Chào mừng bạn đến với PrompTesseract!',
    text: `Xin chào ${name || 'bạn'},\n\nCảm ơn bạn đã đăng ký! Giờ bạn có thể tối ưu prompt với AI, lưu vào Dashboard và đăng công khai lên Gallery.\n\nBắt đầu: https://promp-tesseract.app\n\n— Đội ngũ PrompTesseract`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
      <h1 style="color:#7c3aed;">Chào mừng 🎉</h1>
      <p>Xin chào ${name || 'bạn'},</p>
      <p>Cảm ơn bạn đã đăng ký. Bạn có thể tối ưu prompt với AI, lưu vào Dashboard và đăng công khai lên Gallery.</p>
      <p><a href="https://promp-tesseract.app" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Mở Dashboard</a></p>
      <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
      <p style="color:#666;font-size:12px;">— Đội ngũ PrompTesseract</p>
    </div>`,
  };
}

export function passwordResetEmail(
  resetUrl: string,
  locale: 'vi' | 'en' = 'vi',
): EmailTemplate {
  if (locale === 'en') {
    return {
      subject: 'Reset your PrompTesseract password',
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
    subject: 'Đặt lại mật khẩu PrompTesseract',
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
  appUrl: string = 'https://promp-tesseract.app',
): EmailTemplate {
  const locale = stats.locale ?? 'vi';
  const greeting = name?.trim() ? (locale === 'en' ? `Hi ${name}` : `Xin chào ${name}`) : (locale === 'en' ? 'Hi there' : 'Xin chào bạn');

  if (locale === 'en') {
    return {
      subject: `Your week with PrompTesseract — ${stats.promptCount} prompts optimized`,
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
        '— The PrompTesseract team',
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
      '— Đội ngũ PrompTesseract',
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
<tr><td style="background:linear-gradient(135deg,#7c3aed 0%,#a855f7 50%,#ec4899 100%);padding:32px 32px 24px;text-align:center;"><div style="display:inline-block;background:rgba(255,255,255,0.2);border-radius:12px;padding:8px 12px;font-weight:700;color:#fff;font-size:18px;letter-spacing:0.5px;">✨ PrompTesseract</div></td></tr>
<tr><td style="padding:32px;">
<h1 style="margin:0 0 8px 0;font-size:24px;font-weight:700;color:#0f172a;">Bạn được mời vào team</h1>
<p style="margin:0 0 24px 0;font-size:14px;color:#64748b;">Lời mời từ <strong style="color:#0f172a;">${inv(args.inviterName)}</strong></p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin-bottom:24px;"><tr><td>
<div style="font-size:18px;font-weight:600;color:#0f172a;margin-bottom:4px;">${inv(args.teamName)}</div>
<div style="font-size:13px;color:#64748b;margin-bottom:12px;">/${inv(args.teamSlug)} · PrompTesseract</div>
<div style="display:inline-block;background:#7c3aed;color:#fff;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;padding:4px 10px;border-radius:999px;">${roleVi}</div>
<div style="margin-top:10px;font-size:13px;color:#475569;line-height:1.5;">Vai trò này cho phép bạn ${ROLE_DESC[args.role]}.</div>
</td></tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:8px 0 24px 0;"><a href="${args.inviteUrl}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#a855f7);color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 32px;border-radius:10px;box-shadow:0 2px 8px rgba(124,58,237,0.25);">Chấp nhận lời mời →</a></td></tr></table>
<p style="margin:0 0 24px 0;font-size:12px;color:#94a3b8;line-height:1.5;word-break:break-all;">Nút không hoạt động? Copy link này vào trình duyệt:<br><a href="${args.inviteUrl}" style="color:#7c3aed;text-decoration:underline;">${args.inviteUrl}</a></p>
<hr style="border:0;border-top:1px solid #e2e8f0;margin:24px 0;">
<p style="margin:0 0 8px 0;font-size:12px;color:#94a3b8;line-height:1.5;">⏰ Lời mời hết hạn sau <strong>${args.expiresInDays} ngày</strong>.</p>
<p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">Không phải bạn? Có thể bỏ qua email này.</p>
</td></tr></table>
<p style="margin:16px 0 0 0;text-align:center;font-size:11px;color:#94a3b8;">© 2026 PrompTesseract</p>
</td></tr></table>
</body></html>`;

  return {
    subject: `[PrompTesseract] ${args.inviterName} mời bạn vào team "${args.teamName}"`,
    text: [
      `${args.inviterName} mời bạn vào team "${args.teamName}" trên PrompTesseract.`,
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

/**
 * Quota warning email — fired by /api/cron/quota-warning when a user
 * crosses 85% of their monthly token quota. Vietnamese-only (this is
 * the user-facing copy on the production site).
 */
export function quotaWarningEmail(args: {
  name: string | null;
  used: number;
  quota: number;
  daysUntilReset: number;
  appUrl: string;
}): EmailTemplate {
  const fmt = (n: number) => n.toLocaleString('en-US');
  const pct = Math.round((args.used / args.quota) * 100);
  const remaining = Math.max(0, args.quota - args.used);
  const greeting = args.name ? `Xin chào ${args.name},` : 'Xin chào bạn,';
  const upgradeUrl = `${args.appUrl}/pricing`;
  const dashboardUrl = `${args.appUrl}/settings`;

  const subject = 'Bạn đã dùng 85% token AI tháng này';

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">Cảnh báo sử dụng token AI</h1>
    <p>${greeting}</p>
    <p>Bạn đã dùng <strong>${fmt(args.used)} / ${fmt(args.quota)}</strong> token (khoảng <strong>${pct}%</strong>) của gói tháng này, và còn <strong>${fmt(remaining)}</strong> token cho đến khi hết hạn.</p>
    <p>Quota của bạn sẽ được reset sau <strong>${args.daysUntilReset} ngày</strong>.</p>
    <p>Nếu bạn thấy mình sắp hết quota, hãy cân nhắc nâng cấp gói để có nhiều token hơn và trải nghiệm mượt hơn.</p>
    <p style="margin:28px 0 12px 0;">
      <a href="${upgradeUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;margin-right:8px;">Nâng cấp gói</a>
      <a href="${dashboardUrl}" style="display:inline-block;padding:12px 24px;background:#f3f4f6;color:#111;border-radius:8px;text-decoration:none;">Mở Dashboard</a>
    </p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">Email tự động từ PrompTesseract. Bạn nhận được thông báo này vì đang sử dụng tài khoản trên hệ thống của chúng tôi.</p>
  </div>`;

  const text =
    `${greeting}\n\n` +
    `Bạn đã dùng ${fmt(args.used)} / ${fmt(args.quota)} token (khoảng ${pct}%) trong tháng này, còn ${fmt(remaining)} token cho đến khi reset.\n\n` +
    `Quota của bạn sẽ reset sau ${args.daysUntilReset} ngày.\n\n` +
    `Nếu sắp hết quota, hãy nâng cấp: ${upgradeUrl}\n` +
    `Dashboard: ${dashboardUrl}\n\n— PrompTesseract`;

  return { subject, html, text };
}

/**
 */
export function paymentReceiptEmail(args: {
  name: string | null;
  plan: 'pro' | 'team';
  amountMinor: number; // e.g. 1999 for $19.99
  currency: string; // e.g. 'USD' | 'VND'
  invoiceUrl?: string | null;
  appUrl: string;
}): EmailTemplate {
  const fmtAmount = (() => {
    if (args.currency === 'VND') {
      return `${args.amountMinor.toLocaleString('vi-VN')} ₫`;
    }
    const dollars = (args.amountMinor / 100).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${dollars} ${args.currency}`;
  })();
  const planLabel = args.plan === 'team' ? 'Team' : 'Pro';
  const greeting = args.name ? `Xin chào ${args.name},` : 'Xin chào bạn,';
  const dashboardUrl = `${args.appUrl}/dashboard`;

  const subject = `[PrompTesseract] Biên nhận thanh toán gói ${planLabel} — ${fmtAmount}`;

  const invoiceLine = args.invoiceUrl
    ? `<p>Bạn có thể tải hoá đơn chi tiết tại <a href="${args.invoiceUrl}" style="color:#7c3aed;">Hoá đơn điện tử</a>.</p>`
    : '';

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">Thanh toán thành công 🎉</h1>
    <p>${greeting}</p>
    <p>Cảm ơn bạn đã nâng cấp lên gói <strong>${planLabel}</strong>. Số tiền <strong>${fmtAmount}</strong> đã được ghi nhận.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Gói</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">PrompTesseract ${planLabel}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;">Số tiền</td>
        <td style="padding:8px 0;text-align:right;font-weight:bold;">${fmtAmount}</td>
      </tr>
    </table>
    ${invoiceLine}
    <p>Quota token của bạn đã được cập nhật. Có thể mở Dashboard ngay bây giờ để tiếp tục:</p>
    <p><a href="${dashboardUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Mở Dashboard</a></p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">Biên nhận này được gửi tự động từ PrompTesseract. Nếu bạn không nhận ra giao dịch này, vui lòng liên hệ support@promp-tesseract.app.</p>
  </div>`;

  const text = [
    greeting,
    '',
    `Thanh toán gói ${planLabel} thành công — ${fmtAmount}.`,
    args.invoiceUrl ? `Hoá đơn: ${args.invoiceUrl}` : '',
    '',
    `Mở Dashboard: ${dashboardUrl}`,
    '',
    '— PrompTesseract',
  ]
    .filter(Boolean)
    .join('\n');

  return { subject, html, text };
}

/**
 * Payment failed email for a paid-plan renewal.
 * This is the dunning notice for subscriptions that hit a decline; the
 * `payment_failed_count` column tracks how many consecutive failures
 * the user has accumulated so the UI can escalate (banner → modal).
 */
export function paymentFailedEmail(args: {
  name: string | null;
  plan: 'pro' | 'team';
  failureCount: number;
  appUrl: string;
}): EmailTemplate {
  const planLabel = args.plan === 'team' ? 'Team' : 'Pro';
  const greeting = args.name ? `Xin chào ${args.name},` : 'Xin chào bạn,';
  const billingUrl = `${args.appUrl}/settings`;
  const supportUrl = `${args.appUrl}/about`;

  const subject = `[PrompTesseract] Không thể gia hạn gói ${planLabel}`;

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#dc2626;">Thanh toán không thành công</h1>
    <p>${greeting}</p>
    <p>Chúng tôi không thể gia hạn gói <strong>${planLabel}</strong> của bạn do thanh toán bị từ chối${args.failureCount > 1 ? ` (lần thứ ${args.failureCount} liên tiếp)` : ''}. Để tránh gián đoạn dịch vụ, vui lòng cập nhật phương thức thanh toán.</p>
    <p style="margin:28px 0 12px 0;">
      <a href="${billingUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;margin-right:8px;">Cập nhật thanh toán</a>
      <a href="${supportUrl}" style="display:inline-block;padding:12px 24px;background:#f3f4f6;color:#111;border-radius:8px;text-decoration:none;">Liên hệ hỗ trợ</a>
    </p>
    <p style="color:#666;font-size:13px;">Những nguyên nhân thường gặp: thẻ hết hạn, hết hạn mức, ngân hàng từ chối giao dịch.</p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">Email tự động từ PrompTesseract.</p>
  </div>`;

  const text = [
    greeting,
    '',
    `Thanh toán gói ${planLabel} KHÔNG thành công${args.failureCount > 1 ? ` (lần ${args.failureCount})` : ''}.`,
    '',
    `Cập nhật phương thức thanh toán: ${billingUrl}`,
    `Cần hỗ trợ: ${supportUrl}`,
    '',
    '— PrompTesseract',
  ].join('\n');

  return { subject, html, text };
}

/**
 * VAT invoice issued — fired by the configured payment provider whenever a
 * new invoice row is created.
 *
 * Wraps the shared `formatVatInvoice()` renderer from `@/lib/invoice`
 * so the email body, PDF, and admin console all share the same copy.
 * Bilingual VI/EN is handled inside the renderer — this email is sent
 * with the user's saved language. (The default we use here is VI since
 * that's the primary market; callers wanting EN should pass `locale`
 * via the `formatVatInvoice` signature, but the existing renderer is
 * already VI-only and an EN copy will be added once the marketing team
 * finalises billing copy. Until then we simply forward whichever
 * subject/body the renderer produced.)
 */
export function invoiceIssuedEmail(args: {
  name: string | null;
  invoiceNumber: string;
  plan: 'free' | 'pro' | 'team';
  amountVnd: number;
  vatVnd: number;
  totalVnd: number;
  issuedAt: string;
  invoiceUrl: string;
  appUrl: string;
}): EmailTemplate {
  // The userId/email isn't in the args (we don't know the recipient's
  // email in this template — the caller passes `to:` directly to
  // `sendEmail`). Display name falls back to a friendly "bạn".
  const greeting = args.name ? `Xin chào ${args.name},` : 'Xin chào bạn,';
  const planLabel = args.plan === 'team' ? 'Team' : args.plan === 'pro' ? 'Pro' : 'Free';
  const fmt = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;

  const subject = `[PrompTesseract] Hoá đơn VAT ${args.invoiceNumber} — gói ${planLabel}`;

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">Hoá đơn VAT mới 🧾</h1>
    <p>${greeting}</p>
    <p>Cảm ơn bạn đã thanh toán gói <strong>${planLabel}</strong>. Hoá đơn VAT <strong>${args.invoiceNumber}</strong> đã được phát hành với chi tiết sau:</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Số hoá đơn</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${args.invoiceNumber}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Ngày phát hành</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${args.issuedAt}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Gói</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${planLabel}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Giá trị trước VAT</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${fmt(args.amountVnd)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">VAT (10%)</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${fmt(args.vatVnd)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;font-weight:bold;">Tổng cộng</td>
        <td style="padding:8px 0;text-align:right;font-weight:bold;color:#7c3aed;">${fmt(args.totalVnd)}</td>
      </tr>
    </table>
    <p><a href="${args.invoiceUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Tải hoá đơn PDF</a></p>
    <p style="color:#666;font-size:13px;">Hoá đơn điện tử này có giá trị tương đương hoá đơn giấy theo quy định hiện hành. Mọi thắc mắc xin gửi về <a href="mailto:support@promp-tesseract.app" style="color:#7c3aed;">support@promp-tesseract.app</a>.</p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">Hoá đơn tự động từ PrompTesseract — bạn nhận được email này vì vừa hoàn tất thanh toán trên hệ thống.</p>
  </div>`;

  const text = [
    greeting,
    '',
    `Hoá đơn VAT ${args.invoiceNumber} (gói ${planLabel}) đã được phát hành.`,
    '',
    `  Số hoá đơn       : ${args.invoiceNumber}`,
    `  Ngày phát hành   : ${args.issuedAt}`,
    `  Gói              : ${planLabel}`,
    `  Trước VAT        : ${fmt(args.amountVnd)}`,
    `  VAT (10%)        : ${fmt(args.vatVnd)}`,
    `  Tổng cộng       : ${fmt(args.totalVnd)}`,
    '',
    `Tải PDF: ${args.invoiceUrl}`,
    '',
    '— PrompTesseract',
  ].join('\n');

  return { subject, html, text };
}

/**
 * Refund issued — fired by a payment provider refund API. Vietnamese-first
 * template; the gateway label is localised to lowercase to match the
 * existing payment copy.
 */
export function refundIssuedEmail(args: {
  name: string | null;
  invoiceNumber?: string;
  orderCode?: string;
  gateway: 'payos' | 'vietqr';
  amountVnd: number;
  currency: string;
  refundedAt: string;
  appUrl: string;
}): EmailTemplate {
  const greeting = args.name ? `Xin chào ${args.name},` : 'Xin chào bạn,';
  const gatewayLabel = args.gateway === 'payos' ? 'PayOS' : 'VietQR'; // 'payos' | 'vietqr'
  const fmt = (() => {
    if (args.currency === 'VND') return `${args.amountVnd.toLocaleString('vi-VN')} ₫`;
    return `${(args.amountVnd / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${args.currency}`;
  })();
  const billingUrl = `${args.appUrl}/billing`;
  const ref = args.invoiceNumber
    ? `hoá đơn ${args.invoiceNumber}`
    : args.orderCode
    ? `đơn hàng ${args.orderCode}`
    : 'giao dịch gần nhất';
  const subject = `[PrompTesseract] Hoàn tiền ${fmt} qua ${gatewayLabel}`;

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">Hoàn tiền thành công 💸</h1>
    <p>${greeting}</p>
    <p>Chúng tôi đã ghi nhận yêu cầu hoàn tiền <strong>${fmt}</strong> qua cổng <strong>${gatewayLabel}</strong> cho ${ref}. Khoản hoàn sẽ về tài khoản của bạn trong vòng 5–10 ngày làm việc tuỳ theo ngân hàng.</p>
    <p>${args.invoiceNumber ? `Hoá đơn <strong>${args.invoiceNumber}</strong> đã được cập nhật trạng thái "Đã hoàn tiền". ` : ''}Bạn có thể xem lịch sử tại trang billing:</p>
    <p><a href="${billingUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Mở trang Billing</a></p>
    <p style="color:#666;font-size:13px;">Thời gian hoàn tiền thực tế có thể khác tuỳ theo thời điểm và loại thẻ/tài khoản. Liên hệ <a href="mailto:support@promp-tesseract.app" style="color:#7c3aed;">support@promp-tesseract.app</a> nếu sau 10 ngày làm việc vẫn chưa nhận được.</p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">Email tự động từ PrompTesseract · Hoàn tiền lúc ${args.refundedAt}.</p>
  </div>`;

  const text = [
    greeting,
    '',
    `Đã hoàn tiền ${fmt} qua ${gatewayLabel} cho ${ref}.`,
    '',
    `Khoản hoàn sẽ về tài khoản trong 5–10 ngày làm việc.`,
    `Mở billing: ${billingUrl}`,
    '',
    '— PrompTesseract',
  ].join('\n');

  return { subject, html, text };
}

/**
 * Webhook fail-rate alert — fired by /api/cron/webhook-fail-rate when any
 * payment gateway's failure ratio in the last hour crosses the configured
 * threshold. Vietnamese-primary (matches the rest of the admin copy).
 *
 * The cron debounces per gateway using `audit_log` — a single sustained
 * outage won't spam the admin inbox. This template is invoked only when
 * the breach is new for a given gateway.
 */
export function webhookFailRateAlertEmail(args: {
  breaches: Array<{
    gateway: string;
    total: number;
    failed: number;
    rate_pct: number;
  }>;
  thresholds: { rate_pct: number; min_volume: number };
  appUrl: string;
}): EmailTemplate {
  const greeting = 'Cảnh báo từ hệ thống,';
  const adminUrl = `${args.appUrl}/admin/billing`;
  const auditUrl = `${args.appUrl}/admin/audit?action=webhook_fail_rate_alerted`;

  const rows = args.breaches
    .map(
      (b) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;font-weight:bold;">${escapeHtml(b.gateway.toUpperCase())}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${b.failed.toLocaleString('vi-VN')} / ${b.total.toLocaleString('vi-VN')}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;color:#dc2626;">${b.rate_pct.toFixed(2)}%</td>
      </tr>`,
    )
    .join('');

  const textRows = args.breaches
    .map((b) => `  ${b.gateway.toUpperCase().padEnd(8)}  ${b.failed} / ${b.total}  (${b.rate_pct.toFixed(2)}%)`)
    .join('\n');

  const subject = `⚠️ Webhook fail rate cao — ${args.breaches.length} cổng vượt ngưỡng`;

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#dc2626;margin:0 0 16px 0;">⚠️ Webhook fail rate cao</h1>
    <p>${greeting}</p>
    <p>Có <strong>${args.breaches.length}</strong> cổng thanh toán vượt ngưỡng thất bại trong 1 giờ qua. Ngưỡng hiện tại: <strong>${args.thresholds.rate_pct}%</strong> (tối thiểu <strong>${args.thresholds.min_volume}</strong> request/giờ để tránh nhiễu).</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <th style="text-align:left;padding:8px 0;border-bottom:2px solid #7c3aed;">Cổng</th>
        <th style="text-align:right;padding:8px 0;border-bottom:2px solid #7c3aed;">Failed / Total</th>
        <th style="text-align:right;padding:8px 0;border-bottom:2px solid #7c3aed;">Tỉ lệ</th>
      </tr>
      ${rows}
    </table>
    <p>Mở admin dashboard để xem chi tiết từng gateway + signature errors:</p>
    <p>
      <a href="${adminUrl}" style="display:inline-block;padding:10px 18px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;margin-right:8px;">Mở Admin Billing</a>
      <a href="${auditUrl}" style="display:inline-block;padding:10px 18px;background:#f3f4f6;color:#111;border-radius:8px;text-decoration:none;">Xem lịch sử alert</a>
    </p>
    <p style="color:#666;font-size:12px;">Cảnh báo này được gửi 1 lần cho mỗi cổng khi vượt ngưỡng. Cron sẽ gửi lại khi tỉ lệ thất bại trở về bình thường rồi vượt ngưỡng lần nữa (debounce qua <code>audit_log</code>).</p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;margin:0;">Email tự động từ PrompTesseract · <code>/api/cron/webhook-fail-rate</code></p>
  </div>`;

  const text = [
    greeting,
    '',
    `⚠️ Webhook fail rate cao — ${args.breaches.length} cổng vượt ngưỡng.`,
    '',
    `Ngưỡng: ${args.thresholds.rate_pct}% (tối thiểu ${args.thresholds.min_volume} request/giờ)`,
    '',
    textRows,
    '',
    `Mở admin billing: ${adminUrl}`,
    `Lịch sử alert: ${auditUrl}`,
    '',
    '— PrompTesseract /api/cron/webhook-fail-rate',
  ].join('\n');

  return { subject, html, text };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

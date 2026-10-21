import nodemailer from 'nodemailer';
import type { ServerConfig } from './config';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
  /** Development mailbox (newest first), when enabled. */
  outbox?: (Mail & { sentAt: string })[];
}

/**
 * SMTP when SMTP_URL is set (an smtp:// or smtps:// address with the account in it, see
 * .env.example). Otherwise emails are printed to the console, where whoever runs the server can
 * read the codes and links.
 */
export const createMailer = (config: ServerConfig): Mailer => {
  if (config.smtpUrl) {
    const transport = nodemailer.createTransport(config.smtpUrl);
    return { send: async (mail) => { await transport.sendMail({ from: config.mailFrom, ...mail }); } };
  }
  const outbox: (Mail & { sentAt: string })[] = [];
  return {
    outbox: config.devMailbox ? outbox : undefined,
    send: async (mail) => {
      console.log(`\n[email] Tới: ${mail.to}\nTiêu đề: ${mail.subject}\n${mail.text}\n`);
      if (!config.devMailbox) return;
      outbox.unshift({ ...mail, sentAt: new Date().toISOString() });
      outbox.length = Math.min(outbox.length, 50);
    },
  };
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

/** A short email: paragraphs, then a button for the link (also written out for plain-text readers). */
const compose = (to: string, subject: string, paragraphs: string[], link?: { url: string; label: string }, footer?: string): Mail => {
  const text = [...paragraphs, ...(link ? [`${link.label}: ${link.url}`] : []), ...(footer ? [footer] : [])].join('\n\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1c1917;max-width:520px">
${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
${link ? `<p><a href="${escapeHtml(link.url)}" style="display:inline-block;background:#b45309;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapeHtml(link.label)}</a></p>` : ''}
${footer ? `<p style="color:#78716c;font-size:13px">${escapeHtml(footer)}</p>` : ''}
</div>`;
  return { to, subject, text, html };
};

const IGNORE = 'Nếu bạn không yêu cầu, hãy bỏ qua email này.';

export const emails = {
  login: (to: string, code: string, url: string) => compose(to, `Mã đăng nhập Gia Phả: ${code}`, [
    `Mã đăng nhập của bạn là: ${code}`,
    'Mã và liên kết dưới đây có hiệu lực trong 15 phút.',
  ], { url, label: 'Đăng nhập ngay' }, IGNORE),

  register: (to: string, code: string, url: string) => compose(to, `Mã xác nhận đăng ký Gia Phả: ${code}`, [
    `Mã xác nhận email của bạn là: ${code}`,
    'Nhập mã này để hoàn tất đăng ký, hoặc bấm vào liên kết dưới đây. Mã có hiệu lực trong 15 phút.',
  ], { url, label: 'Xác nhận và đăng nhập' }, IGNORE),

  reset: (to: string, code: string, url: string) => compose(to, 'Đặt lại mật khẩu Gia Phả', [
    `Mã đặt lại mật khẩu của bạn là: ${code}`,
    'Nhập mã này cùng mật khẩu mới, hoặc bấm vào liên kết dưới đây. Mã có hiệu lực trong 15 phút.',
  ], { url, label: 'Đặt mật khẩu mới' }, IGNORE),

  invite: (to: string, familyName: string, inviter: string, role: string, url: string) => compose(to, `${inviter} mời bạn tham gia gia phả "${familyName}"`, [
    `${inviter} mời bạn cùng xem và giữ gìn gia phả "${familyName}" với vai trò: ${role}.`,
    'Lời mời có hiệu lực trong 14 ngày và chỉ dùng được một lần.',
  ], { url, label: 'Nhận lời mời' }),

  proposal: (to: string, familyName: string, author: string, summary: string, url: string) => compose(to, `Đề xuất mới cho gia phả "${familyName}"`, [
    `${author} đề xuất thay đổi: ${summary}.`,
    'Mở gia phả để xem chi tiết và duyệt hoặc từ chối.',
  ], { url, label: 'Xem đề xuất' }),
};

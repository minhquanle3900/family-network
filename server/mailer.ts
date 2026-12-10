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
 * Without a mail service, emails are printed to the console (or the Worker's logs), where whoever
 * runs the server can read the codes and links. With `devMailbox` they are also kept for
 * /api/dev/outbox.
 */
export const consoleMailer = (devMailbox: boolean): Mailer => {
  const outbox: (Mail & { sentAt: string })[] = [];
  return {
    outbox: devMailbox ? outbox : undefined,
    send: async (mail) => {
      console.log(`\n[email] Tới: ${mail.to}\nTiêu đề: ${mail.subject}\n${mail.text}\n`);
      if (!devMailbox) return;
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

  joinRequest: (to: string, familyName: string, who: string, message: string, url: string) => compose(to, `${who} xin tham gia gia phả "${familyName}"`, [
    `${who} muốn tham gia gia phả "${familyName}".`,
    ...(message ? [`Lời nhắn: ${message}`] : []),
    'Mở gia phả, vào mục Thành viên để chọn vai trò và duyệt, hoặc từ chối.',
  ], { url, label: 'Xem yêu cầu' }),

  joinApproved: (to: string, familyName: string, role: string, url: string) => compose(to, `Bạn đã được nhận vào gia phả "${familyName}"`, [
    `Yêu cầu tham gia gia phả "${familyName}" của bạn đã được duyệt, với vai trò: ${role}.`,
  ], { url, label: 'Mở gia phả' }),

  proposal: (to: string, familyName: string, author: string, summary: string, url: string) => compose(to, `Đề xuất mới cho gia phả "${familyName}"`, [
    `${author} đề xuất thay đổi: ${summary}.`,
    'Mở gia phả để xem chi tiết và duyệt hoặc từ chối.',
  ], { url, label: 'Xem đề xuất' }),
};

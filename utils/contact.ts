import { ContactInfo, SocialNetwork } from '../types';

/** Digits and a leading "+" only: "0912 345.678" → "0912345678". */
export const cleanPhone = (phone: string): string => phone.trim().replace(/(?!^\+)[^\d]/g, '');

/** Vietnamese mobile/landline: 0xxxxxxxxx (10–11 digits) or +84xxxxxxxxx. */
export const isLikelyVnPhone = (phone: string): boolean => /^(\+84|84|0)\d{9,10}$/.test(cleanPhone(phone));

/** Local form used by Zalo links: "+84912345678" → "0912345678". */
const localPhone = (phone: string) => cleanPhone(phone).replace(/^(\+84|84)/, '0');

/** "0912345678" → "0912 345 678" for display. */
export const formatPhone = (phone: string): string => {
  const p = cleanPhone(phone);
  return /^0\d{9}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : phone.trim();
};

export const telUrl = (phone: string) => `tel:${cleanPhone(phone)}`;
export const zaloPhoneUrl = (phone: string) => `https://zalo.me/${localPhone(phone)}`;

const isUrl = (value: string) => /^https?:\/\//i.test(value.trim());
/** Username without a leading "@" and surrounding spaces. */
const handle = (value: string) => value.trim().replace(/^@/, '');

export interface SocialNetworkInfo {
  label: string;
  placeholder: string;
  /** Brand-ish colour for the chip. */
  color: string;
  toUrl: (value: string) => string;
}

/** Networks people in Vietnam commonly use, most common first. */
export const SOCIAL_NETWORKS: Record<SocialNetwork, SocialNetworkInfo> = {
  zalo: { label: 'Zalo', placeholder: 'Số điện thoại Zalo hoặc link zalo.me', color: 'bg-blue-600', toUrl: (v) => (isUrl(v) ? v : zaloPhoneUrl(v)) },
  facebook: { label: 'Facebook', placeholder: 'Tên người dùng hoặc link facebook.com/…', color: 'bg-blue-700', toUrl: (v) => (isUrl(v) ? v : `https://www.facebook.com/${handle(v)}`) },
  messenger: { label: 'Messenger', placeholder: 'Tên người dùng Facebook', color: 'bg-violet-600', toUrl: (v) => (isUrl(v) ? v : `https://m.me/${handle(v)}`) },
  tiktok: { label: 'TikTok', placeholder: '@tennguoidung', color: 'bg-gray-900', toUrl: (v) => (isUrl(v) ? v : `https://www.tiktok.com/@${handle(v)}`) },
  instagram: { label: 'Instagram', placeholder: '@tennguoidung', color: 'bg-pink-600', toUrl: (v) => (isUrl(v) ? v : `https://www.instagram.com/${handle(v)}`) },
  youtube: { label: 'YouTube', placeholder: '@kenh hoặc link youtube.com/…', color: 'bg-red-600', toUrl: (v) => (isUrl(v) ? v : `https://www.youtube.com/@${handle(v)}`) },
  telegram: { label: 'Telegram', placeholder: '@tennguoidung', color: 'bg-sky-500', toUrl: (v) => (isUrl(v) ? v : `https://t.me/${handle(v)}`) },
  viber: { label: 'Viber', placeholder: 'Số điện thoại Viber', color: 'bg-purple-700', toUrl: (v) => `viber://chat?number=${encodeURIComponent(cleanPhone(v).replace(/^0/, '+84'))}` },
  website: { label: 'Trang web', placeholder: 'https://…', color: 'bg-gray-600', toUrl: (v) => (isUrl(v) ? v : `https://${v.trim()}`) },
};

/** Drops empty entries so an untouched contact section is stored as undefined. */
export const cleanContact = (contact: ContactInfo | undefined): ContactInfo | undefined => {
  if (!contact) return undefined;
  const phones = contact.phones?.filter((p) => p.number.trim());
  const socials = contact.socials?.filter((s) => s.value.trim());
  const email = contact.email?.trim();
  const result: ContactInfo = {
    ...(phones?.length ? { phones } : {}),
    ...(email ? { email } : {}),
    ...(socials?.length ? { socials } : {}),
  };
  return Object.keys(result).length > 0 ? result : undefined;
};

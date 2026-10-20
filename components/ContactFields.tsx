import React from 'react';
import { ContactInfo, SocialNetwork } from '../types';
import { isLikelyVnPhone, SOCIAL_NETWORKS } from '../utils/contact';

interface ContactFieldsProps {
  contact?: ContactInfo;
  onChange: (contact: ContactInfo) => void;
}

const inputStyle = 'block w-full border border-gray-300 rounded-md p-2 text-sm bg-white focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50';
const PHONE_LABELS = ['Di động', 'Nhà', 'Cơ quan', 'Khác'];

/** "Liên hệ" section of the member form: phone numbers, email and social accounts. */
const ContactFields: React.FC<ContactFieldsProps> = ({ contact = {}, onChange }) => {
  const phones = contact.phones ?? [];
  const socials = contact.socials ?? [];
  const usedNetworks = new Set(socials.map((s) => s.network));
  const nextNetwork = (Object.keys(SOCIAL_NETWORKS) as SocialNetwork[]).find((n) => !usedNetworks.has(n)) ?? 'website';

  const setPhones = (next: typeof phones) => onChange({ ...contact, phones: next });
  const setSocials = (next: typeof socials) => onChange({ ...contact, socials: next });

  return (
    <fieldset className="border border-gray-200 rounded-lg p-4 space-y-3">
      <legend className="px-1 text-sm font-semibold text-gray-700">Liên hệ</legend>

      <div className="space-y-2">
        <p className="text-sm font-medium text-gray-700">Số điện thoại</p>
        {phones.map((phone, i) => (
          <div key={i}>
            <div className="flex gap-2">
              <select
                value={phone.label ?? PHONE_LABELS[0]}
                onChange={(e) => setPhones(phones.map((p, j) => (j === i ? { ...p, label: e.target.value } : p)))}
                className="border border-gray-300 rounded-md p-1.5 text-sm bg-white"
                aria-label="Loại số"
              >
                {PHONE_LABELS.map((l) => <option key={l}>{l}</option>)}
              </select>
              <input
                type="tel"
                inputMode="tel"
                value={phone.number}
                onChange={(e) => setPhones(phones.map((p, j) => (j === i ? { ...p, number: e.target.value } : p)))}
                placeholder="VD: 0912 345 678"
                className={inputStyle}
                aria-label="Số điện thoại"
              />
              <button type="button" onClick={() => setPhones(phones.filter((_, j) => j !== i))} className="px-2 text-gray-400 hover:text-red-600" aria-label="Xoá số">✕</button>
            </div>
            {phone.number.trim() && !isLikelyVnPhone(phone.number) && (
              <p className="mt-0.5 text-xs text-amber-700">Số này không giống số Việt Nam (0xxx… hoặc +84…). Vẫn có thể lưu nếu là số nước ngoài.</p>
            )}
          </div>
        ))}
        <button type="button" onClick={() => setPhones([...phones, { number: '', label: phones.length === 0 ? 'Di động' : 'Nhà' }])} className="text-sm font-semibold text-blue-600 hover:text-blue-800">+ Thêm số điện thoại</button>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700" htmlFor="contact-email">Email</label>
        <input id="contact-email" type="email" value={contact.email ?? ''} onChange={(e) => onChange({ ...contact, email: e.target.value })} placeholder="ten@vidu.com" className={`${inputStyle} mt-1`} />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-gray-700">Mạng xã hội</p>
        {socials.map((social, i) => (
          <div key={i} className="flex gap-2">
            <select
              value={social.network}
              onChange={(e) => setSocials(socials.map((s, j) => (j === i ? { ...s, network: e.target.value as SocialNetwork } : s)))}
              className="border border-gray-300 rounded-md p-1.5 text-sm bg-white"
              aria-label="Mạng xã hội"
            >
              {(Object.keys(SOCIAL_NETWORKS) as SocialNetwork[]).map((n) => <option key={n} value={n}>{SOCIAL_NETWORKS[n].label}</option>)}
            </select>
            <input
              type="text"
              value={social.value}
              onChange={(e) => setSocials(socials.map((s, j) => (j === i ? { ...s, value: e.target.value } : s)))}
              placeholder={SOCIAL_NETWORKS[social.network].placeholder}
              className={inputStyle}
              aria-label={`Tài khoản ${SOCIAL_NETWORKS[social.network].label}`}
            />
            <button type="button" onClick={() => setSocials(socials.filter((_, j) => j !== i))} className="px-2 text-gray-400 hover:text-red-600" aria-label="Xoá tài khoản">✕</button>
          </div>
        ))}
        <div className="flex flex-wrap gap-1.5">
          {/* Quick add for the networks most used in Vietnam. */}
          {(['zalo', 'facebook', 'tiktok'] as SocialNetwork[]).filter((n) => !usedNetworks.has(n)).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSocials([...socials, { network: n, value: n === 'zalo' && phones[0]?.number ? phones[0].number : '' }])}
              className="px-2.5 py-1 rounded-full border border-gray-200 text-xs font-semibold text-gray-700 hover:border-blue-400"
            >
              + {SOCIAL_NETWORKS[n].label}
            </button>
          ))}
          <button type="button" onClick={() => setSocials([...socials, { network: nextNetwork, value: '' }])} className="px-2.5 py-1 rounded-full border border-dashed border-gray-300 text-xs text-gray-600 hover:border-blue-400">
            + Khác…
          </button>
        </div>
      </div>
      <p className="text-xs text-gray-400">Thông tin liên hệ chỉ lưu trên máy này và trong bản sao lưu bạn tải về — cân nhắc trước khi chia sẻ tệp sao lưu.</p>
    </fieldset>
  );
};

export default ContactFields;

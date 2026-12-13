import React from 'react';

interface WelcomeScreenProps {
  onCreate: () => void;
  /** The choices below are left out where the member may not replace the tree. */
  onRestore?: () => void;
  onImportGedcom?: () => void;
  onLoadSample?: () => void;
  /** An empty family on the server rather than in this browser. */
  onServer?: boolean;
  /** Offered when no one is signed in: open the family's shared tree on the server. */
  onSignIn?: () => void;
}

const Choice: React.FC<{ icon: React.ReactNode; title: string; text: string; onClick: () => void; primary?: boolean }> = ({ icon, title, text, onClick, primary }) => (
  <button
    type="button"
    onClick={onClick}
    className={`group text-left rounded-2xl border p-5 transition-all duration-200 flex items-start gap-4 ${
      primary
        ? 'bg-teal-600 border-teal-600 text-white hover:bg-teal-700 hover:-translate-y-0.5 shadow-md shadow-teal-900/10'
        : 'bg-white border-slate-200/90 hover:border-teal-300 hover:-translate-y-0.5 shadow-xs hover:shadow-md hover:shadow-slate-900/5'
    }`}
  >
    <span
      aria-hidden="true"
      className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
        primary ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600 group-hover:bg-teal-50 group-hover:text-teal-700'
      }`}
    >
      {icon}
    </span>
    <span className="min-w-0">
      <span className={`block font-semibold text-[15px] tracking-tight ${primary ? 'text-white' : 'text-slate-900 group-hover:text-teal-900'}`}>{title}</span>
      <span className={`block text-sm mt-1 leading-relaxed ${primary ? 'text-teal-50/90' : 'text-slate-500'}`}>{text}</span>
    </span>
  </button>
);

const IconPlus = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const IconRestore = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" />
  </svg>
);

const IconGedcom = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 16V4m0 0L3 8m4-4 4 4M17 8v12m0 0 4-4m-4 4-4-4" />
  </svg>
);

const IconSample = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="5" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" />
    <path d="M12 7.5V12m0 0H6v3.5M12 12h6v3.5" />
  </svg>
);

const IconCloud = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
  </svg>
);

/** Shown while the tree is empty: the first visit, or after leaving the sample family. */
const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onCreate, onRestore, onImportGedcom, onLoadSample, onServer, onSignIn }) => (
  <div className="max-w-3xl mx-auto py-8 md:py-16 px-1">
    <div className="text-center mb-8 md:mb-10">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-teal-800 text-xs font-semibold tracking-wide mb-5">
        <span className="w-1.5 h-1.5 rounded-full bg-teal-500" aria-hidden="true" />
        {onServer ? 'Gia phả đồng bộ trực tuyến' : 'Lưu trực tiếp trên máy · Hỗ trợ dùng offline'}
      </div>
      <div className="flex justify-center mb-4">
        <span className="inline-flex w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white items-center justify-center shadow-lg shadow-teal-900/15 ring-4 ring-white">
          <IconSample />
        </span>
      </div>
      <h2 className="text-2xl md:text-4xl font-bold tracking-tight text-slate-900">
        Bắt đầu gia phả dòng họ
      </h2>
      <p className="mt-3 text-slate-500 text-sm md:text-base max-w-xl mx-auto leading-relaxed">
        {onServer
          ? 'Gia phả này lưu trên máy chủ: mọi thành viên được mời cùng xem, phân quyền biên tập theo chi và ghi lại nhật ký thay đổi.'
          : 'Dựng cây gia phả, tra cách xưng hô hai chiều, nhắc ngày giỗ âm lịch và lưu mộ phần trên bản đồ — dữ liệu nằm gọn trong trình duyệt của bạn.'}
      </p>
    </div>

    <div className="grid gap-3.5 md:grid-cols-2">
      <Choice
        primary
        icon={<IconPlus />}
        title="Tạo gia phả mới"
        text="Thêm người đầu tiên: thủy tổ hoặc chính bạn — cha mẹ, ông bà có thể nối thêm sau."
        onClick={onCreate}
      />
      {onRestore && (
        <Choice
          icon={<IconRestore />}
          title="Khôi phục bản sao lưu"
          text="Mở tệp .json đã tải về từ ứng dụng này, trên máy này hay thiết bị khác."
          onClick={onRestore}
        />
      )}
      {onImportGedcom && (
        <Choice
          icon={<IconGedcom />}
          title="Nhập tệp GEDCOM"
          text="Chuyển dữ liệu gia phả chuẩn quốc tế (.ged) từ phần mềm khác."
          onClick={onImportGedcom}
        />
      )}
      {onLoadSample && (
        <Choice
          icon={<IconSample />}
          title="Khám phá gia phả mẫu"
          text="Trải nghiệm ngay trên dòng họ 3 chi dựng sẵn; xoá hoặc thay thế bất cứ lúc nào."
          onClick={onLoadSample}
        />
      )}
    </div>

    {onSignIn && (
      <div className="mt-5 rounded-2xl border border-slate-200/90 bg-white p-4 md:p-5 shadow-xs flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
          <IconCloud />
        </span>
        <div className="flex-1 min-w-[14rem]">
          <p className="text-sm font-semibold text-slate-900">Họ hàng đã có gia phả dùng chung?</p>
          <p className="text-xs text-slate-500 mt-0.5">Đăng nhập để mở gia phả cả họ cùng xem, đề xuất và duyệt thay đổi trên máy chủ.</p>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm py-2.5 px-4 rounded-xl whitespace-nowrap transition shadow-xs"
        >
          Đăng nhập
        </button>
      </div>
    )}
  </div>
);

export default WelcomeScreen;

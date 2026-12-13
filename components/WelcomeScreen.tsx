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
    className={`group text-left rounded-xl border p-4 transition-colors flex items-start gap-3.5 ${
      primary
        ? 'bg-zinc-900 border-zinc-900 text-white hover:bg-zinc-800'
        : 'bg-white border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/70'
    }`}
  >
    <span
      aria-hidden="true"
      className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${
        primary ? 'bg-white/10 text-white' : 'bg-zinc-100 text-zinc-600 group-hover:text-zinc-900'
      }`}
    >
      {icon}
    </span>
    <span className="min-w-0">
      <span className={`block font-semibold text-sm ${primary ? 'text-white' : 'text-zinc-900'}`}>{title}</span>
      <span className={`block text-[13px] mt-0.5 leading-relaxed ${primary ? 'text-zinc-300' : 'text-zinc-500'}`}>{text}</span>
    </span>
  </button>
);

const IconPlus = () => (
  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const IconRestore = () => (
  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" />
  </svg>
);

const IconGedcom = () => (
  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 16V4m0 0L3 8m4-4 4 4M17 8v12m0 0 4-4m-4 4-4-4" />
  </svg>
);

const IconSample = () => (
  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="5" r="2.2" /><circle cx="6.5" cy="18" r="2.2" /><circle cx="17.5" cy="18" r="2.2" />
    <path d="M12 7.2V12m0 0H6.5v3.8M12 12h5.5v3.8" />
  </svg>
);

const IconCloud = () => (
  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
  </svg>
);

/** Shown while the tree is empty: the first visit, or after leaving the sample family. */
const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onCreate, onRestore, onImportGedcom, onLoadSample, onServer, onSignIn }) => (
  <div className="max-w-2xl mx-auto py-8 md:py-16">
    <div className="mb-7">
      <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-zinc-900">
        Bắt đầu gia phả dòng họ
      </h2>
      <p className="mt-2 text-sm md:text-[15px] text-zinc-500 leading-relaxed max-w-xl">
        {onServer
          ? 'Gia phả này lưu trên máy chủ: các thành viên được mời cùng xem, phân quyền theo chi và ghi lại nhật ký thay đổi.'
          : 'Dữ liệu được lưu trực tiếp trong trình duyệt này và dùng được khi không có mạng. Hãy tải bản sao lưu định kỳ để giữ an toàn.'}
      </p>
    </div>

    <div className="grid gap-2.5 sm:grid-cols-2">
      <Choice
        primary
        icon={<IconPlus />}
        title="Tạo gia phả mới"
        text="Thêm người đầu tiên — thủy tổ hoặc chính bạn; cha mẹ, ông bà có thể nối thêm sau."
        onClick={onCreate}
      />
      {onRestore && (
        <Choice
          icon={<IconRestore />}
          title="Khôi phục bản sao lưu"
          text="Mở tệp .json đã tải về từ ứng dụng này trên máy này hay thiết bị khác."
          onClick={onRestore}
        />
      )}
      {onImportGedcom && (
        <Choice
          icon={<IconGedcom />}
          title="Nhập tệp GEDCOM"
          text="Chuyển dữ liệu gia phả (.ged) từ các phần mềm gia phả khác."
          onClick={onImportGedcom}
        />
      )}
      {onLoadSample && (
        <Choice
          icon={<IconSample />}
          title="Xem gia phả mẫu"
          text="Mở sẵn một dòng họ 3 chi để thử các tính năng; xoá đi bất cứ lúc nào."
          onClick={onLoadSample}
        />
      )}
    </div>

    {onSignIn && (
      <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 flex flex-wrap items-center gap-3.5">
        <span aria-hidden="true" className="shrink-0 w-9 h-9 rounded-lg bg-zinc-100 text-zinc-600 flex items-center justify-center">
          <IconCloud />
        </span>
        <div className="flex-1 min-w-[14rem]">
          <p className="text-sm font-semibold text-zinc-900">Họ hàng đã có gia phả dùng chung?</p>
          <p className="text-[13px] text-zinc-500 mt-0.5">Đăng nhập để mở gia phả cả họ cùng xem và cập nhật trên máy chủ.</p>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 font-medium text-sm py-2 px-3.5 rounded-lg whitespace-nowrap transition"
        >
          Đăng nhập
        </button>
      </div>
    )}
  </div>
);

export default WelcomeScreen;

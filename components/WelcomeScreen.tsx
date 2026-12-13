import React, { useState } from 'react';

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

const REPO_URL = 'https://github.com/phuongfullstack/family-network';

const FEATURES = [
  {
    title: 'Cây gia phả lớn, mượt',
    text: 'Vợ chồng cùng đời, con nuôi, nhiều đời vợ, thu gọn nhánh; mở cây 3.000 người trong ~0,1 giây, xuất PNG và in sổ A4.',
  },
  {
    title: 'Xưng hô tiếng Việt hai chiều',
    text: 'Tự tính bên nội/ngoại, chú bác cô cậu dì, thím mợ dượng, anh em họ theo vai vế và chế độ "Đây là tôi".',
  },
  {
    title: 'Ngày giỗ âm lịch chính xác',
    text: 'Tính giỗ đầu, giỗ hết, tháng nhuận, hỗ trợ người chỉ biết ngày giỗ âm hoặc ngày sinh ước tính; tải lịch .ics.',
  },
  {
    title: 'Bản đồ mộ phần & từ đường',
    text: 'Lưu tọa độ từng ngôi mộ, nghĩa trang dòng họ, nhà thờ họ và nhà ở họ hàng; mở chỉ đường và lộ trình tảo mộ.',
  },
  {
    title: 'Dữ liệu thuộc về bạn',
    text: 'Lưu trực tiếp trong trình duyệt (IndexedDB), dùng không cần mạng, sao lưu JSON và nhập/xuất GEDCOM 5.5.1 không mất trường.',
  },
  {
    title: 'Cả họ cùng giữ một gia phả',
    text: 'Tự chạy máy chủ Node/Docker hoặc Cloudflare Workers: phân quyền theo chi, đề xuất – duyệt, nhật ký và link chia sẻ ẩn thông tin riêng tư.',
  },
] as const;

/** Minimal schematic preview of a 3-generation Vietnamese family tree. */
const TreePreview: React.FC = () => (
  <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
    <div className="flex items-center justify-between px-3.5 py-2 border-b border-zinc-200 bg-zinc-50 text-[11px] text-zinc-500">
      <span className="font-medium text-zinc-700">Gia phả mẫu · 3 chi · 5 đời</span>
      <span className="tabular-nums">Âm lịch · Xưng hô</span>
    </div>
    <div
      className="p-5 sm:p-6 bg-[#fafafa]"
      style={{ backgroundImage: 'radial-gradient(#d4d4d8 1px, transparent 1px)', backgroundSize: '18px 18px' }}
    >
      {/* Generation 1 */}
      <div className="flex justify-center items-center gap-3">
        <div className="w-36 rounded-lg border border-zinc-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="h-0.5 w-full bg-zinc-300 mb-2 rounded" />
          <p className="text-xs font-semibold text-zinc-900 truncate">Cụ Tổ Chung</p>
          <p className="text-[11px] font-serif italic text-zinc-500">Thủy tổ · Đời 1</p>
          <p className="mt-1 text-[10px] text-stone-600 tabular-nums">~1850 – 1920 · Giỗ 12/3 ÂL</p>
        </div>
        <div className="w-4 border-t border-dashed border-rose-400" aria-hidden="true" />
        <div className="w-36 rounded-lg border border-zinc-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="h-0.5 w-full bg-zinc-300 mb-2 rounded" />
          <p className="text-xs font-semibold text-zinc-900 truncate">Cụ Bà Tổ</p>
          <p className="text-[11px] font-serif italic text-zinc-500">Vợ cả</p>
          <p className="mt-1 text-[10px] text-stone-600 tabular-nums">~1855 – 1925 · Giỗ 8/10 ÂL</p>
        </div>
      </div>

      {/* Connector lines */}
      <div className="flex justify-center" aria-hidden="true">
        <div className="w-px h-5 bg-zinc-300" />
      </div>
      <div className="mx-auto w-[62%] border-t border-zinc-300" aria-hidden="true" />
      <div className="mx-auto w-[62%] flex justify-between" aria-hidden="true">
        <div className="w-px h-4 bg-zinc-300" />
        <div className="w-px h-4 bg-zinc-300" />
      </div>

      {/* Generation 2 */}
      <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
        <div className="rounded-lg border border-zinc-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700">Chi 1</span>
            <span className="text-[10px] text-zinc-500">Ông nội</span>
          </div>
          <p className="text-xs font-semibold text-zinc-900 truncate">Ông Trưởng Chi 1</p>
          <p className="mt-0.5 text-[10px] text-zinc-500 tabular-nums">1880 – 1950</p>
        </div>
        <div className="rounded-lg border border-teal-700 bg-white p-2.5 ring-2 ring-teal-700/15 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700">Chi 2</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-700 text-white">Bạn</span>
          </div>
          <p className="text-xs font-semibold text-zinc-900 truncate">Nguyễn Văn An</p>
          <p className="mt-0.5 text-[10px] text-zinc-500 tabular-nums">1992 – nay</p>
        </div>
      </div>
    </div>
  </div>
);

/** Shown while the tree is empty: open-source landing page on first visit, or compact starter on an empty server family. */
const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onCreate, onRestore, onImportGedcom, onLoadSample, onServer, onSignIn }) => {
  const [copied, setCopied] = useState(false);

  const copyDocker = () => {
    navigator.clipboard?.writeText('docker compose up -d --build').then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  // Compact workspace starter when inside an already-created empty family on the server.
  if (onServer) {
    return (
      <div className="max-w-2xl mx-auto py-8 md:py-16">
        <h2 className="text-2xl font-semibold tracking-tight text-zinc-900">Bắt đầu gia phả trên máy chủ</h2>
        <p className="mt-2 text-sm text-zinc-500 leading-relaxed">
          Gia phả này chưa có thành viên nào. Thêm người đầu tiên hoặc khôi phục từ bản sao lưu để cả họ cùng xem và cập nhật.
        </p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onCreate}
            className="text-left rounded-xl border border-zinc-900 bg-zinc-900 text-white p-4 hover:bg-zinc-800 transition-colors"
          >
            <span className="block font-semibold text-sm">Thêm người đầu tiên</span>
            <span className="block text-[13px] text-zinc-300 mt-1">Bắt đầu từ thủy tổ hoặc bất kỳ thành viên nào.</span>
          </button>
          {onRestore && (
            <button
              type="button"
              onClick={onRestore}
              className="text-left rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 hover:bg-zinc-50 transition-colors"
            >
              <span className="block font-semibold text-sm text-zinc-900">Khôi phục bản sao lưu (.json)</span>
              <span className="block text-[13px] text-zinc-500 mt-1">Đưa dữ liệu đã tải về lên gia phả này.</span>
            </button>
          )}
          {onImportGedcom && (
            <button
              type="button"
              onClick={onImportGedcom}
              className="text-left rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 hover:bg-zinc-50 transition-colors"
            >
              <span className="block font-semibold text-sm text-zinc-900">Nhập tệp GEDCOM (.ged)</span>
              <span className="block text-[13px] text-zinc-500 mt-1">Chuyển gia phả từ phần mềm khác.</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-6 md:py-12 space-y-12 md:space-y-16">
      {/* Hero */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6 space-y-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-zinc-900 hover:underline underline-offset-4"
            >
              Mã nguồn mở · AGPLv3
            </a>
            <span aria-hidden="true">·</span>
            <span>Chạy ngay trên trình duyệt hoặc tự host</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-950 leading-[1.15]">
            Gia phả dòng họ cho gia đình Việt.
          </h1>

          <p className="text-[15px] text-zinc-600 leading-relaxed max-w-lg">
            Dựng cây theo chi phái, tự tính xưng hô nội ngoại hai chiều, nhắc ngày giỗ âm lịch và lưu mộ phần trên bản đồ. Miễn phí, không quảng cáo, dữ liệu nằm trong tay gia đình bạn.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCreate}
              className="px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors"
            >
              Tạo gia phả mới
            </button>
            {onLoadSample && (
              <button
                type="button"
                onClick={onLoadSample}
                className="px-4 py-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 text-sm font-medium transition-colors"
              >
                Xem gia phả mẫu
              </button>
            )}
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3.5 py-2.5 rounded-lg text-sm font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
              >
                Đăng nhập gia phả chung →
              </button>
            )}
          </div>

          {(onRestore || onImportGedcom) && (
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-zinc-500 border-t border-zinc-200/80">
              <span>Đã có dữ liệu?</span>
              {onRestore && (
                <button type="button" onClick={onRestore} className="text-zinc-800 font-medium hover:underline underline-offset-4">
                  Khôi phục bản sao lưu (.json)
                </button>
              )}
              {onImportGedcom && (
                <button type="button" onClick={onImportGedcom} className="text-zinc-800 font-medium hover:underline underline-offset-4">
                  Nhập GEDCOM (.ged)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <TreePreview />
        </div>
      </section>

      {/* Capabilities */}
      <section className="pt-10 border-t border-zinc-200">
        <div className="mb-6 max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900">Thiết kế riêng cho gia phả Việt Nam</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Xử lý những chi tiết mà phần mềm gia phả nước ngoài thường bỏ sót: lịch âm, vai vế xưng hô, ngày sinh ước tính và mộ phần.
          </p>
        </div>

        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((item) => (
            <div key={item.title} className="space-y-1.5">
              <h3 className="text-sm font-semibold text-zinc-900">{item.title}</h3>
              <p className="text-[13px] text-zinc-500 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Open Source & Self-hosting */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-xl">
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">Mã nguồn mở & Tự triển khai cho dòng họ</h2>
          <p className="text-[13px] text-zinc-500 leading-relaxed">
            Phát hành theo giấy phép GNU AGPLv3. Bạn có thể dùng ngay trên trình duyệt không cần cài đặt, hoặc tự chạy máy chủ SQLite riêng bằng Docker Compose hay Cloudflare Workers.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="font-medium text-zinc-900 hover:underline underline-offset-4">
              GitHub Repository
            </a>
            <a href={`${REPO_URL}/blob/main/docs/tinh-nang.md`} target="_blank" rel="noreferrer" className="text-zinc-600 hover:text-zinc-900">
              Tài liệu tính năng
            </a>
            <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noreferrer" className="text-zinc-600 hover:text-zinc-900">
              Đóng góp mã nguồn
            </a>
            <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className="text-zinc-600 hover:text-zinc-900">
              Giấy phép AGPLv3
            </a>
          </div>
        </div>

        <div className="shrink-0">
          <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800">
            <span className="select-all">docker compose up -d --build</span>
            <button
              type="button"
              onClick={copyDocker}
              className="px-2 py-0.5 rounded border border-zinc-200 bg-white hover:bg-zinc-100 font-sans text-[11px] font-medium text-zinc-700 transition-colors"
            >
              {copied ? 'Đã chép' : 'Chép'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default WelcomeScreen;

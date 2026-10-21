import React from 'react';

interface WelcomeScreenProps {
  onCreate: () => void;
  /** The choices below are left out where the member may not replace the tree. */
  onRestore?: () => void;
  onImportGedcom?: () => void;
  onLoadSample?: () => void;
  /** An empty family on the server rather than in this browser. */
  onServer?: boolean;
}

const Choice: React.FC<{ icon: string; title: string; text: string; onClick: () => void; primary?: boolean }> = ({ icon, title, text, onClick, primary }) => (
  <button
    type="button"
    onClick={onClick}
    className={`group text-left rounded-2xl border p-4 md:p-5 transition flex gap-3 ${primary ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700 shadow-md' : 'bg-white border-gray-200 hover:border-blue-300 hover:shadow-sm'}`}
  >
    <span aria-hidden="true" className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-lg ${primary ? 'bg-white/20' : 'bg-gray-100 group-hover:bg-blue-50'}`}>{icon}</span>
    <span className="min-w-0">
      <span className={`block font-bold ${primary ? 'text-white' : 'text-gray-900'}`}>{title}</span>
      <span className={`block text-sm mt-0.5 ${primary ? 'text-blue-100' : 'text-gray-500'}`}>{text}</span>
    </span>
  </button>
);

/** Shown while the tree is empty: the first visit, or after leaving the sample family. */
const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onCreate, onRestore, onImportGedcom, onLoadSample, onServer }) => (
  <div className="max-w-3xl mx-auto py-6 md:py-12">
    <div className="text-center mb-6 md:mb-8">
      <span className="inline-flex w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500 to-red-600 text-white font-bold items-center justify-center shadow font-serif text-xl">Gia</span>
      <h2 className="mt-4 text-2xl md:text-3xl font-bold text-gray-900">Bắt đầu gia phả của dòng họ</h2>
      <p className="mt-2 text-gray-600 max-w-xl mx-auto">
        {onServer
          ? 'Gia phả này lưu trên máy chủ: mọi thành viên được mời cùng xem, và mọi thay đổi được ghi vào nhật ký.'
          : 'Gia phả được lưu ngay trong trình duyệt này, không gửi lên máy chủ nào. Nhớ tải bản sao lưu định kỳ để không mất dữ liệu và để mở trên máy khác.'}
      </p>
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      <Choice
        primary
        icon="＋"
        title="Tạo gia phả mới"
        text="Thêm người đầu tiên: thủy tổ (người xa nhất còn biết) hoặc chính bạn — cha mẹ, ông bà thêm sau vẫn được."
        onClick={onCreate}
      />
      {onRestore && <Choice icon="⟲" title="Khôi phục bản sao lưu" text="Mở tệp .json đã tải về từ ứng dụng này, trên máy này hay máy khác." onClick={onRestore} />}
      {onImportGedcom && <Choice icon="⇄" title="Nhập tệp GEDCOM" text="Chuyển gia phả từ phần mềm khác (tệp .ged)." onClick={onImportGedcom} />}
      {onLoadSample && <Choice icon="◎" title="Xem gia phả mẫu" text="Một dòng họ ba chi dựng sẵn để thử các tính năng; xoá đi bất cứ lúc nào." onClick={onLoadSample} />}
    </div>
  </div>
);

export default WelcomeScreen;

# Gia Phả Dòng Họ

Ứng dụng web quản lý gia phả: nhập thành viên, xem cây theo chi/phái, tra quan hệ họ hàng,
theo dõi ngày giỗ (âm lịch), sinh nhật, kỷ niệm cưới.

Ứng dụng chạy hoàn toàn trên trình duyệt; dữ liệu lưu trong `localStorage` của trình duyệt
đang dùng. **Hãy sao lưu định kỳ** (nút tải xuống trên thanh công cụ → *Tải bản sao lưu*),
vì xoá dữ liệu trình duyệt sẽ mất toàn bộ gia phả.

## Tính năng

- **Cây gia phả** (React Flow + dagre): vợ chồng đứng cạnh nhau cùng đời, con nuôi nối bằng nét
  đứt xanh, hôn nhân giữa hai chi được nối; xem toàn bộ, theo chi hoặc cây con của bất kỳ ai.
- **Thành viên**: cha mẹ ruột và nuôi, nhiều vợ/chồng với ngày cưới riêng từng cuộc hôn nhân;
  ảnh đại diện dán URL hoặc tải từ máy (tự thu nhỏ còn 256px để vừa bộ nhớ trình duyệt);
  kiểm tra dữ liệu (ngày mất trước ngày sinh, cha mẹ sinh sau con, quan hệ vòng).
- **Tìm quan hệ**: xưng hô tiếng Việt — nội/ngoại, Chú/Bác/Cô/Cậu/Dì theo thứ bậc, anh/chị/em họ
  theo vai vế, quan hệ thông gia (con dâu, con rể, bố vợ, thím, mợ, dượng, cột chèo…).
- **Sự kiện sắp tới**: giỗ theo **âm lịch** (giỗ đầu, giỗ hết), lễ 100 ngày, sinh nhật, mừng thọ,
  đầy tháng, kỷ niệm ngày cưới.
- **Dòng thời gian** toàn tộc / theo chi / cá nhân và **bảng tin** thống kê.
- **Dữ liệu**: sao lưu/khôi phục JSON; xuất và nhập GEDCOM 5.5.1 (giữ con nuôi, ngày cưới, chi/phái,
  ảnh) để trao đổi với các phần mềm gia phả khác.

### Lịch âm

Chuyển đổi theo thuật toán của Hồ Ngọc Đức, múi giờ UTC+7 từ năm 1968 và UTC+8 cho các năm trước
đó (lịch Việt Nam trước 1968 tính theo múi giờ Bắc Kinh). Giỗ của người mất vào tháng nhuận được
tính vào tháng thường cùng số; ngày 30 rơi vào tháng thiếu thì lùi về ngày 29.

## Chạy trên máy

Yêu cầu Node.js 20 trở lên.

```bash
npm install
npm run dev        # http://127.0.0.1:3000 (chỉ máy này; thêm `-- --host` để mở cho mạng LAN)
npm run typecheck  # kiểm tra kiểu TypeScript
npm run build      # typecheck + build ra dist/
npm run preview    # xem bản build
```

Thư mục `dist/` sau khi build là trang tĩnh, triển khai được lên bất kỳ static host nào
(GitHub Pages, Netlify, Vercel, Cloudflare Pages…).

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `hooks/useFamilyTree.ts` | Trạng thái gia phả, thêm/sửa/xoá, lưu `localStorage` |
| `components/` | Giao diện: cây, danh sách, sự kiện, dòng thời gian, bảng tin, các hộp thoại |
| `utils/layout.ts` | Dựng đồ thị cây (đơn vị vợ chồng) và xếp vị trí bằng dagre |
| `utils/relationship.ts` | Tính quan hệ và cách xưng hô |
| `utils/lunarCalendar.ts` | Chuyển đổi âm – dương lịch, can chi |
| `utils/marriage.ts` | Ngày cưới theo từng cuộc hôn nhân |
| `utils/gedcom.ts`, `utils/backup.ts` | Nhập/xuất GEDCOM, sao lưu/khôi phục JSON |

# Gia Phả Dòng Họ

Ứng dụng web quản lý gia phả: dựng cây theo chi/phái, tra cách xưng hô họ hàng, nhắc ngày giỗ theo
âm lịch, lưu mộ phần và nơi thờ tự trên bản đồ. Chạy ngay trên trình duyệt — dữ liệu nằm trên máy,
cài được như một ứng dụng dùng không cần mạng — hoặc kèm máy chủ trong repo để **cả họ cùng giữ một
gia phả**, có phân quyền theo chi, đề xuất – duyệt và nhật ký thay đổi.

![Cây gia phả mẫu](docs/images/cay-gia-pha-mau.jpg)

## Điểm chính

- **Cây gia phả** vợ chồng cùng đời, con nuôi, nhiều đời vợ; thu gọn nhánh; tải ảnh hoặc in cả cây.
- **Xưng hô tiếng Việt** hai chiều: nội/ngoại, chú/bác/cô/cậu/dì, thím/mợ/dượng, anh/em họ theo vai vế.
- **Họ hàng của tôi**: chọn "Đây là tôi" để biết bạn gọi từng người là gì, họ ở bên nội hay ngoại, cách mấy bậc.
- **Ngày giỗ âm lịch** (giỗ đầu, giỗ hết, tháng nhuận), sinh nhật, mừng thọ; tải lịch `.ics`.
- **Ngày thiếu và ước tính** (`1850`, `3/1950`, *khoảng*), người đã mất không rõ ngày, chỉ biết ngày giỗ.
- **Mộ phần & nơi thờ tự** trên bản đồ, chỉ đường, lộ trình tảo mộ; liên hệ và nhà ở của họ hàng.
- **Sổ gia phả để in** theo từng đời (lưu PDF được), ảnh toàn cây.
- **Dữ liệu an toàn**: sao lưu/khôi phục, GEDCOM, hoàn tác mọi thay đổi, không bao giờ ghi đè dữ liệu hỏng.
- **Nhanh với gia phả lớn**: mở cây 3.000 người trong ~0,1 giây.
- **Cả họ dùng chung** (khi chạy kèm máy chủ): đăng nhập bằng mã qua email, mật khẩu hoặc Google; vai
  trò quản trị / biên tập (cả cây hoặc theo chi) / chỉ xem; người không có quyền sửa gửi đề xuất để
  duyệt; nhật ký và hoàn tác từng thay đổi; link mời; link chia sẻ chỉ xem ẩn số điện thoại, địa chỉ,
  ngày sinh của người còn sống.

Chi tiết từng tính năng: [docs/tinh-nang.md](docs/tinh-nang.md).

> **Hãy tải bản sao lưu định kỳ** (nút tải xuống trên thanh trên cùng → *Tải bản sao lưu*): gia phả
> trên máy chỉ nằm trong trình duyệt đang dùng, xoá dữ liệu duyệt web hay hỏng máy là mất.

## Chạy và phát triển

Cần Node.js 22.5 trở lên.

```bash
npm install
npm run dev          # http://127.0.0.1:3000
npm run server:dev   # (tuỳ chọn) máy chủ dùng chung; mã đăng nhập in ra console
npm test             # kiểm thử
npm run build        # bản tĩnh trong dist/
npm run build:all && npm start   # ứng dụng + máy chủ trên một cổng
```

Cấu trúc mã, định dạng dữ liệu, GEDCOM, kiểm thử và triển khai (GitHub Pages):
[docs/phat-trien.md](docs/phat-trien.md). Máy chủ, cấu hình, Docker và API:
[docs/may-chu.md](docs/may-chu.md). Triển khai cả ứng dụng và máy chủ lên Cloudflare (Workers +
Durable Objects, `npm run cf:deploy`): [docs/cloudflare.md](docs/cloudflare.md). Lịch sử thay đổi: [CHANGELOG.md](CHANGELOG.md).

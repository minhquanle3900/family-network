# Lịch sử thay đổi

## 1.0.0 — 2026-10-20

Bản phát hành đầu tiên, hoàn thiện qua năm giai đoạn.

### An toàn dữ liệu

- Màn hình bắt đầu khi gia phả trống: tạo mới, khôi phục bản sao lưu, nhập GEDCOM, xem gia phả mẫu;
  dữ liệu mẫu được đánh dấu riêng và không còn tự ghi như dữ liệu thật.
- Dữ liệu và bản sao lưu mang số phiên bản định dạng, tự nâng cấp khi mở; dữ liệu do bản app mới hơn
  ghi thì không bị ghi đè.
- Dữ liệu hỏng được cất riêng và tải về được, không bao giờ bị xoá rồi thay bằng dữ liệu mẫu.
- Hoàn tác khi xoá thành viên; nhắc sao lưu; xin trình duyệt giữ bộ nhớ lâu dài.

### Đúng đắn

- Ngày thiếu (`1950`, `3/1950`) và ước tính; "đã mất, không rõ ngày"; ngày giỗ âm lịch khi không rõ
  ngày mất; người sinh quá 110 năm được coi là đã mất.
- Lịch âm: sửa 4 ngày trong 1900–2099 bị tính thành "mùng 0".
- Xưng hô: cháu gọi vợ chú là thím, vợ cậu là mợ, chồng cô/dì là dượng.
- Id mới không trùng khi thêm nhiều người cùng lúc; thủy tổ tự lùi lên khi thêm cha mẹ cho gốc cây.

### Kiểm thử

- Vitest cho lịch âm, xưng hô, ngày tháng, GEDCOM, lưu trữ, thao tác trên cây; TypeScript strict;
  GitHub Actions chạy typecheck, test, build.

### Dữ liệu và trải nghiệm

- GEDCOM giữ đủ dữ liệu của app: vai vế, nhà ở, liên hệ, thờ tự, ảnh tải lên, khu mộ và nơi thờ có
  tọa độ.
- Lưu trong IndexedDB (hết giới hạn ~5 MB khi có nhiều ảnh), tự chuyển dữ liệu từ localStorage.
- Tải ảnh PNG toàn cây, in cây / lưu PDF; thêm cha/mẹ từ hồ sơ để dựng cây từ dưới lên.
- Sửa giao diện tràn ngang ở màn hình 768–1280 px và trên điện thoại.

### Phát hành

- Ứng dụng cài được (PWA), dùng offline, báo khi có bản mới.
- Build đường dẫn tương đối, triển khai GitHub Pages bằng GitHub Actions.
- Tài liệu tách thành README, `docs/tinh-nang.md`, `docs/phat-trien.md`.

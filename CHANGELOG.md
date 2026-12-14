# Lịch sử thay đổi

## Chưa phát hành

### Phát hành mã nguồn mở

- Phát hành theo giấy phép **GNU AGPLv3** (`LICENSE`), bổ sung `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, mẫu Issue/PR song ngữ Việt – Anh, `README.md` song ngữ và `docker-compose.yml`.

### Giao diện gọn hơn, nhất là trên điện thoại

- Mỗi lúc chỉ hiện một lời nhắc (sao lưu, gia phả mẫu, "Bạn là ai") và các thông báo gọn lại, nên
  trên điện thoại cây gia phả hiện ngay màn hình đầu thay vì bị đẩy xuống dưới.
- Khung cây tự cao vừa phần màn hình còn lại, dù phía trên có bao nhiêu thông báo.
- Tuỳ chọn hiển thị (vợ/chồng, ảnh, số đời, xưng hô) gom vào một nút "Hiển thị".
- Điện thoại: thanh dưới còn 4 trang chính và mục "Khác" (Dòng thời gian, Bản đồ, Thống kê), chữ to
  hơn; nút tìm kiếm mở ô tìm rộng hết thanh trên.
- Màn hình chào không còn hiện các trang trống; có lời mời đăng nhập để mở gia phả chung.
- Ảnh đại diện không tải được (mất mạng, link hỏng) thì hiện chữ viết tắt thay vì ảnh vỡ.

### Xin tham gia gia phả có sẵn

- Mỗi người tạo gia phả riêng hoặc **xin tham gia** gia phả có sẵn mà không cần lời mời: bằng **mã tham
  gia** 8 ký tự (link `?join=`) quản trị viên tạo, hoặc **tìm theo tên** những gia phả quản trị viên cho
  hiện trong tìm kiếm (tìm không dấu). Mọi yêu cầu đều qua quản trị viên duyệt, kèm vai trò và chi.
- Quản trị viên: yêu cầu chờ duyệt ở đầu mục *Thành viên* (có số đếm trong menu tài khoản), email báo khi
  có yêu cầu mới; mã tham gia đổi hoặc tắt được, mô tả ngắn cho người tìm.
- Người xin: email khi được nhận, xem và rút yêu cầu của mình.
- Máy chủ: migration 4 (cột `join_code`, `listed`, `description` của `families`, bảng `join_requests`),
  `server/joining.ts`.

### Sửa lỗi

- Gia phả lớn không còn làm hỏng emoji và chữ Hán/Nôm hiếm (như 𡨸) nằm đúng chỗ văn bản được tách thành
  nhiều phần. Ký tự đã hỏng thành `�` trước bản sửa này không tự khôi phục được; cần nhập lại hoặc khôi
  phục từ file sao lưu.

### Triển khai lên Cloudflare

- Cả ứng dụng và máy chủ chạy trên Cloudflare: ứng dụng là static assets của Worker, máy chủ chạy
  trong một Durable Object có SQLite, cùng mã và schema với máy chủ Node (`npm run cf:dev`,
  `npm run cf:deploy`, xem [docs/cloudflare.md](docs/cloudflare.md)).
- Email trên Cloudflare gửi qua Resend (`RESEND_API_KEY`); chưa cấu hình thì ghi vào log.
- Văn bản lớn (cây nhiều ảnh, khôi phục toàn bộ) được lưu thành nhiều phần (bảng `blobs`); danh sách
  gia phả đọc số người từ cột `people` thay vì đọc cả cây.
- Máy chủ Node: `server/db.ts` thành giao diện chung, `node:sqlite` chuyển sang `server/nodeDb.ts`,
  SMTP sang `server/smtpMailer.ts`, phục vụ bản build sang `server/static.ts`.

## 2.0.0 — 2026-10-21

### Gia phả dùng chung, tài khoản và phân quyền

- Máy chủ trong repo (`server/`, Hono + SQLite có sẵn của Node, không cần dịch vụ ngoài): `npm run
  server:dev`, `npm run build:all && npm start`, hoặc Docker.
- Đăng nhập bằng mã/link qua email (tự tạo tài khoản), email + mật khẩu (đăng ký xác nhận bằng mã,
  quên mật khẩu), Google. Phiên trong cookie httpOnly, mật khẩu băm scrypt, chống CSRF, giới hạn tần suất.
- Đưa gia phả trên máy lên máy chủ; chuyển qua lại giữa gia phả trên máy và các gia phả trên máy chủ.
- Vai trò: Quản trị, Biên tập (cả cây), **Biên tập theo chi**, Chỉ xem — máy chủ kiểm từng người trong
  mỗi thay đổi.
- **Đề xuất và duyệt**: thay đổi ngoài quyền được gom thành đề xuất, gửi kèm lời nhắn; quản trị viên nhận
  email, xem so sánh từng trường, duyệt hoặc từ chối kèm lý do; cảnh báo khi đề xuất đã cũ.
- **Nhật ký** mọi thay đổi (ai, lúc nào, ai duyệt), xem chi tiết và hoàn tác từng thay đổi.
- Nhiều người sửa cùng lúc: sửa người khác nhau thì gộp, sửa cùng người thì báo xung đột và tải bản
  mới; thay đổi của người khác hiện lên trong vòng 20 giây.
- Lời mời qua email hoặc link (một lần, 14 ngày), chọn vai trò và chi.
- **Link chia sẻ chỉ xem** không cần tài khoản, ẩn số điện thoại, email, địa chỉ nhà và ngày sinh chi
  tiết của người còn sống; có thời hạn, thu hồi được.
- Không có máy chủ (GitHub Pages) hay mất mạng: ứng dụng vẫn chạy với gia phả trên máy như trước.

### Khác

- Cần Node.js 22.5 trở lên để phát triển (máy chủ và kiểm thử dùng `node:sqlite`).
- Service worker không bao giờ trả API từ cache.
- Lưu một người chưa có vợ/chồng không còn ghi thêm danh sách ngày cưới rỗng.

## 1.2.0 — 2026-10-20

### Họ hàng của tôi (định vị quan hệ theo người dùng)

- Chọn "Đây là tôi" (lưu trên máy): app xếp mọi người theo quan hệ với bạn — nhóm (gia đình, bên
  nội, bên ngoại, con cháu, bên vợ/chồng, họ hàng xa), số bậc, bạn gọi họ là gì, họ gọi bạn là gì.
- Trang mới *Họ hàng*, ô tra "Tôi gọi người này là gì?", nhãn xưng hô trên thẻ cây và nút *Tôi ở
  đâu?*, ô *Quan hệ với bạn* trong hồ sơ, sắp xếp/nhóm theo quan hệ trong danh sách, lọc *Họ hàng gần
  tôi* trong sự kiện, xưng hô trong kết quả tìm kiếm.
- Xưng hô chuẩn hơn với họ hàng xa và dâu, rể: Cụ ông/Cụ bà (anh em của cụ), Cụ họ, Chắt họ, Thím
  họ, Chị dâu họ, Bà họ (thay "Vợ của ông họ"), người vợ gọi cháu của chồng là Cháu.
- Tính cho 3.000 người trong ~60 ms (tổ tiên và chỉ mục con được nhớ theo từng phiên bản dữ liệu).

## 1.1.0 — 2026-10-20

### Hiệu năng (đo với gia phả 3.000 người)

- Mở trang Cây 3,4 s → 0,09 s; bật/tắt vợ chồng 2–3 s → 0,02 s; dòng thời gian 1,3 s → 0,18 s;
  lưu một thay đổi ~1 s → 0,05 s.
- Bố cục cây tự viết (tuyến tính) thay cho dagre; các phép tính trên cây không còn O(n²).
- Chỉ dựng thẻ trong khung nhìn; thu nhỏ nhiều thì thẻ chỉ còn tên; đường nối vẽ trong một lớp SVG
  nên luôn hiện đủ.
- Danh sách và dòng thời gian hiện theo trang khi cuộn.

### Tính năng

- In sổ gia phả theo từng đời (mã đời.số, ngày giỗ, vợ chồng, con cái, mộ phần, nơi thờ).
- Hoàn tác mọi thay đổi (nút ↶, Ctrl+Z), giữ 30 bước.
- Hồ sơ > Gia đình: thêm vợ/chồng, thêm con, thêm cha/mẹ ngay tại chỗ.
- Ô chọn người tìm theo tên (không dấu) thay cho danh sách thả xuống dài.
- Cảnh báo khi tên vừa nhập đã có trong gia phả; tự điền chi/phái theo cha hoặc vợ/chồng.
- Mở hồ sơ bằng bàn phím (Tab, Enter) trên cây và danh sách.

### Sửa lỗi

- Bản in dùng phông có đủ dấu tiếng Việt (Georgia làm vỡ dấu chữ "nhất", "mất" trên Windows).
- Gợi ý trong ô chọn người không còn nằm dưới mép màn hình điện thoại.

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

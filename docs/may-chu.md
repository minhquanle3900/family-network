# Máy chủ: tài khoản và gia phả dùng chung

Ứng dụng chạy được một mình trong trình duyệt (dữ liệu trên máy). Máy chủ trong `server/` thêm phần
dùng chung: tài khoản, một gia phả nhiều người cùng xem và sửa, phân quyền, đề xuất – duyệt, nhật ký
thay đổi và link chia sẻ chỉ xem.

## Chạy khi phát triển

```bash
npm run server:dev   # API tại http://127.0.0.1:8787, tự khởi động lại khi sửa mã
npm run dev          # ứng dụng tại http://127.0.0.1:3000, chuyển /api sang máy chủ
```

Chế độ `--dev` (trong `server:dev`) không gửi email thật: mã đăng nhập, link mời được in ra console
và đọc lại được ở `GET /api/dev/outbox`. Dữ liệu nằm trong `data/gia-pha.db` (đã bỏ qua trong git).

## Chạy thật

```bash
npm ci
npm run build:all    # ứng dụng vào dist/, máy chủ vào dist-server/
cp .env.example .env # sửa APP_URL, SMTP_URL, GOOGLE_CLIENT_ID…
npm start            # phục vụ cả ứng dụng (dist/) và API trên một cổng
```

Cần Node.js 22.5 trở lên (dùng `node:sqlite` có sẵn, không phải build module native). Đặt sau một
reverse proxy có HTTPS (Caddy, nginx) và đặt `TRUST_PROXY=1` để giới hạn tần suất theo đúng địa chỉ
người dùng. Khi `APP_URL` là `https://`, cookie phiên chỉ gửi qua HTTPS.

### Cloudflare

Không muốn tự giữ máy chủ: xem [cloudflare.md](cloudflare.md) (Workers + Durable Objects).

### Docker

```bash
docker build -t gia-pha:local .
docker run -d --name gia-pha -p 127.0.0.1:8787:8787 -v gia-pha-data:/data \
  -e APP_URL=https://gia-pha.example.com -e SMTP_URL=... -e TRUST_PROXY=1 gia-pha:local
```

Ảnh dựng ứng dụng và máy chủ trong một bước build, chạy bằng người dùng `node`, dữ liệu ở volume
`/data` (`DB_PATH=/data/gia-pha.db`).

**Sao lưu**: chỉ cần chép tệp `DB_PATH` (và các tệp `-wal`, `-shm` cạnh nó nếu máy chủ đang chạy), hoặc
dùng `sqlite3 data/gia-pha.db ".backup sao-luu.db"`.

## Biến môi trường

Xem [.env.example](../.env.example). Máy chủ tự đọc `.env` ở thư mục chạy.

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `APP_URL` | `http://127.0.0.1:3000` | Địa chỉ công khai của ứng dụng, dùng trong link gửi qua email |
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Nơi máy chủ lắng nghe |
| `DB_PATH` | `data/gia-pha.db` | Tệp SQLite |
| `SMTP_URL`, `MAIL_FROM` | — | Gửi email; thiếu `SMTP_URL` thì email được in ra console |
| `GOOGLE_CLIENT_ID` | — | Bật đăng nhập Google (OAuth client loại Web, origin là `APP_URL`) |
| `STATIC_DIR` | `dist` | Bản build ứng dụng để phục vụ; để trống thì chỉ chạy API |
| `TRUST_PROXY` | `0` | `1` khi đứng sau reverse proxy |
| `COOKIE_SECURE` | theo `APP_URL` | Ép cookie chỉ qua HTTPS (`1`) hoặc không (`0`) |

## Tài khoản và đăng nhập

- **Mã qua email**: nhập email, nhận mã 6 số và link (15 phút). Tài khoản được tạo lần đầu dùng mã.
  Sai 5 lần thì mã bị khoá.
- **Mật khẩu**: đăng ký bằng email + mật khẩu, tài khoản chỉ được tạo khi nhập mã xác nhận gửi về
  email — nên mọi tài khoản đều đã chứng minh sở hữu email. Quên mật khẩu: mã/link đặt lại, mọi phiên
  khác bị đăng xuất.
- **Google**: kiểm chữ ký ID token của Google (`jose`), gộp với tài khoản cùng email.
- **Phiên**: token ngẫu nhiên trong cookie `gp_session` (httpOnly, SameSite=Lax), lưu dạng băm, 30
  ngày, tự gia hạn khi dùng. Mật khẩu băm bằng scrypt.
- **Chống giả mạo yêu cầu**: mọi yêu cầu thay đổi phải có header `X-Gia-Pha: 1` (trang khác không gửi
  được nếu không qua CORS, mà máy chủ không bật CORS) và `Origin` đúng địa chỉ ứng dụng.
- **Giới hạn tần suất** theo địa chỉ và theo email cho đăng nhập, gửi mã, xem link chia sẻ.

## Quyền

Logic dùng chung với ứng dụng nằm trong `utils/permissions.ts` (máy chủ kiểm, ứng dụng chỉ hiện những
gì sẽ được chấp nhận):

| Vai trò | Được làm |
| --- | --- |
| Quản trị | Mọi thứ, cộng quản lý thành viên, lời mời, link chia sẻ, khôi phục toàn bộ |
| Biên tập (cả cây) | Sửa mọi người, mọi địa điểm; duyệt đề xuất |
| Biên tập theo chi | Chỉ thêm/sửa/xoá người thuộc các chi được giao, thêm địa điểm mới; các liên kết hệ quả (vợ/chồng ở chi khác mất liên kết khi xoá một người) vẫn được phép |
| Chỉ xem | Xem toàn bộ, gửi đề xuất thay đổi |

**Link chia sẻ** cho người không có tài khoản xem gia phả, nhưng người còn sống bị ẩn số điện thoại,
email, địa chỉ nhà và ngày sinh chi tiết (chỉ còn năm) — `redactForPublic`.

## Thay đổi, xung đột và nhật ký

Một gia phả là một tài liệu JSON có `version`. Ứng dụng gửi thay đổi dạng `TreeChanges`
(`utils/changes.ts`): giá trị mới của từng người / địa điểm bị đụng tới, `null` khi xoá, kèm
`baseVersion` mà nó đã sửa trên đó.

- Hai người sửa **hai người khác nhau** cùng lúc: cả hai được nhận, lần lượt.
- Sửa **cùng một người** đã bị người khác sửa sau `baseVersion`: trả về `409 conflict` kèm giá trị hiện
  tại; ứng dụng tải bản mới và người dùng sửa lại.
- Thay đổi để lại tham chiếu tới người đã bị xoá (thêm con cho người vừa bị xoá): `409 integrity`.
- Mỗi thay đổi được ghi vào bảng `changes` (ai, lúc nào, giá trị mới và cũ): xem nhật ký, hoàn tác
  một thay đổi, và cho ứng dụng đang mở chỉ tải phần thay đổi (`GET …/changes?since=`).

Đề xuất (từ người chỉ xem, hoặc biên tập viên sửa ngoài chi của mình) chờ người có quyền duyệt; quản
trị viên nhận email. Duyệt một đề xuất mà người khác đã sửa cùng người trong lúc chờ cần xác nhận ghi
đè (`force`).

## API

Mọi đường dẫn bắt đầu bằng `/api`; lỗi trả về `{ error, code }` với thông báo tiếng Việt.

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/config` | Máy chủ có gì: Google client id, hộp thư thử nghiệm |
| GET, PATCH | `/auth/me` | Người đang đăng nhập; đổi tên |
| POST | `/auth/email/start`, `/auth/email/verify` | Gửi mã / đăng nhập bằng mã hoặc link |
| POST | `/auth/register`, `/auth/login` | Đăng ký (xác nhận bằng mã), đăng nhập mật khẩu |
| POST | `/auth/password/forgot`, `/auth/password/reset`, `/auth/password` | Quên, đặt lại, đổi mật khẩu |
| POST | `/auth/google`, `/auth/logout` | Google, đăng xuất |
| GET, POST | `/families` | Gia phả của tôi; tạo từ dữ liệu đang có |
| GET, PATCH, DELETE | `/families/:id` | Dữ liệu; đổi tên; xoá (quản trị) |
| GET, POST | `/families/:id/changes` | Thay đổi từ một phiên bản; gửi thay đổi |
| PUT | `/families/:id/data` | Thay toàn bộ (khôi phục sao lưu, quản trị) |
| GET, POST | `/families/:id/history[/:version[/revert]]` | Nhật ký, chi tiết, hoàn tác |
| GET, PATCH, DELETE | `/families/:id/members[/:userId]` | Thành viên, vai trò và chi, rời / mời ra |
| GET, POST, DELETE | `/families/:id/invites[/:id]` | Lời mời (link dùng một lần, 14 ngày) |
| GET, POST | `/invites/:token[/accept]` | Xem và nhận lời mời |
| GET, PATCH | `/families/:id/joining` | Quản trị: mã tham gia, hiện trong tìm kiếm, mô tả; yêu cầu chờ duyệt |
| POST | `/families/:id/join-requests/:id/approve\|reject` | Quản trị duyệt (chọn vai trò, chi) hoặc từ chối |
| GET | `/join/:code` | Gia phả theo mã tham gia (tên, mô tả, số người) |
| GET | `/directory?q=` | Tìm gia phả đã bật hiện trong tìm kiếm (không dấu) |
| GET, POST, DELETE | `/join-requests[/:id]` | Yêu cầu tham gia của mình: xem, gửi, rút |
| GET, POST, DELETE | `/families/:id/shares[/:id]` | Link chia sẻ chỉ xem |
| GET | `/share/:token` | Gia phả qua link chia sẻ (đã ẩn thông tin riêng tư) |
| GET, POST | `/families/:id/proposals` | Đề xuất; gửi đề xuất |
| POST, DELETE | `/families/:id/proposals/:id/approve\|reject`, `…/:id` | Duyệt, từ chối, rút |

## Phía ứng dụng

- `utils/api.ts` gọi API; không có máy chủ (trả về không phải JSON, như trên GitHub Pages) thì app ẩn
  nút đăng nhập và dùng gia phả trên máy.
- `utils/remoteTree.ts` giữ ba lớp: bản máy chủ đã xác nhận (`confirmed`, ở `version`), cộng các thay đổi
  đang gửi (`base`), cộng đề xuất đang viết (`local`, bản hiển thị). Thay đổi được phép thì gửi ngay,
  từng cái một trên phiên bản mà cái trước tạo ra; thay đổi ngoài quyền (kiểm bằng
  `utils/permissions.ts`, giống máy chủ) chỉ vào `local`, và đề xuất chính là `diffTrees(base, local)`.
  Máy chủ từ chối (xung đột, đổi quyền) thì bỏ các thay đổi chưa gửi, tải lại, giữ đề xuất.
- Nhận thay đổi của người khác: `GET …/changes?since=` mỗi 20 giây khi trang đang mở và khi quay lại
  trang; thay đổi của người khác được đặt dưới thay đổi của mình.
- Hoàn tác (↶) trong gia phả chung chỉ đặt lại những người mà thay đổi đó đụng tới, và từ chối nếu người
  khác đã sửa lại họ.

Mã nguồn: `server/app.ts` (đường dẫn, kiểm tra đầu vào), `server/users.ts` (tài khoản, phiên, mã),
`server/families.ts` (gia phả, quyền, xung đột, đề xuất, lời mời), `server/db.ts` (SQLite và các bước
nâng cấp bảng). Kiểm thử: `tests/server.test.ts` chạy trên SQLite trong bộ nhớ.

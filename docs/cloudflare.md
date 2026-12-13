# Triển khai lên Cloudflare (Workers + Durable Objects)

Ngoài cách chạy bằng Node (`npm start`, Docker — xem [may-chu.md](may-chu.md)), cả ứng dụng và máy chủ
chạy được trên Cloudflare, không cần tự giữ máy chủ:

- **Ứng dụng** (bản build trong `dist/`) được phục vụ dạng *static assets* của Worker, có fallback
  về `index.html` cho mọi đường dẫn.
- **API** (`/api/*`) đi vào Worker (`server/worker/index.ts`), Worker chuyển hết cho **một Durable
  Object** có SQLite bên trong. Đối tượng này chạy đúng app Hono của máy chủ Node (`server/app.ts`)
  trên cùng schema, xử lý lần lượt từng yêu cầu — nên transaction, kiểm tra xung đột, giới hạn tần
  suất hoạt động y như một máy chủ Node.

Vì sao không dùng D1: máy chủ đọc gia phả, kiểm quyền và xung đột rồi mới ghi, tất cả trong một
transaction đồng bộ. D1 chỉ có truy vấn bất đồng bộ và batch, không giữ transaction qua nhiều bước
như vậy; SQLite trong Durable Object thì có (`transactionSync`).

Văn bản lớn (cây có nhiều ảnh, khôi phục toàn bộ) được tách thành nhiều phần trong bảng `blobs`, vì
mỗi giá trị trong Durable Object tối đa 2 MB. Máy chủ Node dùng cùng cách lưu.

## Cần gì

- Tài khoản Cloudflare (**gói Free** chạy được đầy đủ Worker + SQLite Durable Object; trên Cloudflare
  Workers ứng dụng tự dùng Web Crypto `PBKDF2-SHA256` để vừa giới hạn 10 ms CPU mỗi yêu cầu của gói
  Free. Với gia phả rất lớn vài nghìn người hoặc lưu lượng cao, nên dùng gói **Workers Paid** 5 USD/tháng).
- Node.js 22.5 trở lên, `npm install` (cài cả `wrangler`).

## Tự động triển khai (CI/CD với GitHub Actions)

Repo có sẵn workflow [.github/workflows/deploy-cloudflare.yml](../.github/workflows/deploy-cloudflare.yml)
tự động chạy `typecheck`, `test`, `build` và deploy lên Cloudflare mỗi khi push vào `main`.

Trong GitHub repo → **Settings → Secrets and variables → Actions**, thêm 2 secret:

| Secret | Giá trị |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API Token tạo tại Cloudflare Dashboard (template **Edit Cloudflare Workers**) |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID (xem bằng `npx wrangler whoami` hoặc trên Cloudflare Dashboard) |

Nếu fork repo mà chưa đặt `CLOUDFLARE_API_TOKEN`, workflow chỉ chạy kiểm thử & build rồi bỏ qua bước deploy.

## Chạy thử trên máy

```bash
npm run cf:dev     # build rồi chạy Worker + Durable Object tại http://localhost:8787
```

Dữ liệu thử nằm trong `.wrangler/` (bỏ qua trong git). Chưa cấu hình gửi email thì mã đăng nhập, link
mời được in ra console.

## Triển khai

```bash
npx wrangler login       # một lần, mở trình duyệt để đăng nhập Cloudflare
npm run cf:deploy        # typecheck, test, build, rồi wrangler deploy
```

Lần đầu Wrangler tạo Worker `family-network` và Durable Object `GiaPhaServer` (migration `v1` trong
`wrangler.jsonc`), in ra địa chỉ `https://family-network.<tên-tài-khoản>.workers.dev`. Gắn tên miền riêng:
Cloudflare dashboard → Workers & Pages → family-network → Settings → Domains & Routes.

## Cấu hình

Biến thường đặt trong `wrangler.jsonc` → `vars`; bí mật đặt bằng `npx wrangler secret put <TÊN>`.

| Biến | Loại | Ý nghĩa |
| --- | --- | --- |
| `APP_URL` | var | Địa chỉ công khai, dùng trong link gửi qua email. Để trống: lấy theo địa chỉ yêu cầu gửi tới |
| `MAIL_FROM` | var | Người gửi email, ví dụ `Gia Phả <no-reply@ten-mien-cua-ban.vn>` |
| `GOOGLE_CLIENT_ID` | var | Bật đăng nhập Google (OAuth client loại Web, origin là địa chỉ ứng dụng) |
| `RESEND_API_KEY` | secret | Gửi email qua [Resend](https://resend.com) (Workers không gửi được SMTP). Thiếu thì email chỉ được ghi vào log |

**Email**: tạo tài khoản Resend, xác minh tên miền gửi, tạo API key rồi
`npx wrangler secret put RESEND_API_KEY` và đặt `MAIL_FROM` bằng địa chỉ trên tên miền đó. Chưa có
email thì người quản trị xem mã đăng nhập trong log: `npx wrangler tail` hoặc dashboard → gia-pha →
Logs.

## Dữ liệu và sao lưu

- Toàn bộ dữ liệu nằm trong Durable Object `GiaPhaServer` (tên `main`). Cloudflare giữ được bản
  của mọi thời điểm trong 30 ngày qua (Point-in-time recovery).
- Mỗi gia phả nên được quản trị viên **tải bản sao lưu** định kỳ từ ứng dụng như trước.
- Chuyển gia phả từ máy chủ Node sang: mở gia phả cũ, tải bản sao lưu, rồi trên bản Cloudflare tạo
  gia phả mới từ bản sao lưu đó (tài khoản, thành viên và nhật ký không được chuyển theo).
- Mỗi giờ (cron `17 * * * *`) Worker xoá phiên và mã đăng nhập đã hết hạn.

## Mã nguồn

| Tệp | Việc |
| --- | --- |
| `wrangler.jsonc` | Worker, assets, Durable Object, cron, biến |
| `server/worker/index.ts` | Worker và Durable Object: `Db` trên `ctx.storage.sql`, gửi email qua Resend |
| `server/db.ts` | Giao diện `Db` chung, migration, tách văn bản lớn |
| `server/nodeDb.ts` | `Db` trên `node:sqlite` cho `npm start` và kiểm thử |

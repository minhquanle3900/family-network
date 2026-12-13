# Gia Phả Dòng Họ / Vietnamese Family Tree

[![CI](https://github.com/phuongfullstack/family-network/actions/workflows/ci.yml/badge.svg)](https://github.com/phuongfullstack/family-network/actions/workflows/ci.yml)
[![Deploy Cloudflare](https://github.com/phuongfullstack/family-network/actions/workflows/deploy-cloudflare.yml/badge.svg)](https://github.com/phuongfullstack/family-network/actions/workflows/deploy-cloudflare.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.5-339933.svg)](package.json)

[Tiếng Việt](#tiếng-việt) | [English](#english) | [Bản dùng thử trực tuyến (Live Demo)](https://family-network.phuongfullstack.workers.dev)

![Cây gia phả mẫu](docs/images/cay-gia-pha-mau.jpg)

---

## Tiếng Việt

Ứng dụng web mã nguồn mở quản lý gia phả dòng họ: dựng cây theo chi/phái, tra cách xưng hô họ hàng tiếng Việt, nhắc ngày giỗ theo âm lịch, lưu mộ phần và nơi thờ tự trên bản đồ.

Chạy ngay trên trình duyệt — dữ liệu nằm trên máy, cài được như một ứng dụng PWA dùng không cần mạng — hoặc tự triển khai kèm máy chủ trong repo (Node.js, Docker hoặc Cloudflare Workers) để **cả họ cùng giữ một gia phả**, có phân quyền theo chi, đề xuất – duyệt và nhật ký thay đổi.

### Điểm chính

- **Cây gia phả**: vợ chồng cùng đời, con nuôi, nhiều đời vợ; thu gọn nhánh; tải ảnh PNG hoặc in toàn cây.
- **Xưng hô tiếng Việt hai chiều**: nội/ngoại, chú/bác/cô/cậu/dì, thím/mợ/dượng, anh/em họ theo vai vế.
- **Họ hàng của tôi**: chọn *"Đây là tôi"* để biết bạn gọi từng người là gì, họ ở bên nội hay ngoại, cách mấy bậc.
- **Ngày giỗ âm lịch**: giỗ đầu, giỗ hết, tháng nhuận, sinh nhật, mừng thọ; xuất lịch `.ics`.
- **Ngày thiếu và ước tính**: hỗ trợ `1850`, `3/1950`, *khoảng*, người đã mất không rõ ngày dương, chỉ biết ngày giỗ âm.
- **Mộ phần & nơi thờ tự**: hiển thị trên bản đồ, chỉ đường, lộ trình tảo mộ; lưu liên hệ và nhà ở của họ hàng.
- **Sổ gia phả để in**: trình bày theo từng đời (lưu PDF được), kèm ảnh toàn cây.
- **Dữ liệu an toàn**: sao lưu/khôi phục JSON, nhập/xuất GEDCOM 5.5.1, hoàn tác mọi thay đổi, không bao giờ ghi đè dữ liệu hỏng.
- **Nhanh với gia phả lớn**: mở cây 3.000 người trong ~0,1 giây.
- **Cả họ dùng chung** (khi chạy kèm máy chủ): đăng nhập bằng mã qua email, mật khẩu hoặc Google; vai trò quản trị / biên tập (cả cây hoặc theo chi) / chỉ xem; người không có quyền sửa gửi đề xuất để duyệt; nhật ký và hoàn tác từng thay đổi; link mời; link chia sẻ chỉ xem tự động ẩn số điện thoại, địa chỉ và ngày sinh của người còn sống.

> **Lưu ý sao lưu**: Khi dùng chế độ trên máy (không có máy chủ), dữ liệu chỉ nằm trong trình duyệt đang dùng. Hãy định kỳ nhấn nút tải xuống trên thanh trên cùng → *Tải bản sao lưu*.

### Chạy và phát triển

Yêu cầu **Node.js 22.5** trở lên.

```bash
npm install
npm run dev          # Ứng dụng web tại http://127.0.0.1:3000
npm run server:dev   # (Tuỳ chọn) Máy chủ dùng chung cổng 8787; mã đăng nhập in ra console
npm test             # Chạy bộ kiểm thử Vitest
npm run typecheck    # Kiểm tra kiểu TypeScript strict
npm run build        # Build bản tĩnh ra dist/
npm run build:all && npm start   # Chạy cả ứng dụng + máy chủ trên một cổng
```

### Chạy nhanh với Docker

Cách nhanh nhất để tự chạy cả ứng dụng web và máy chủ dùng chung (dữ liệu SQLite lưu bền vững trong volume `/data`):

**Dùng Docker Compose (khuyên dùng):**

```bash
cp .env.example .env   # tuỳ chọn: chỉnh APP_URL, SMTP_URL, GOOGLE_CLIENT_ID...
docker compose up -d --build
```

Mở trình duyệt tại `http://localhost:8787`. Khi chưa cấu hình `SMTP_URL`, mã đăng nhập và link mời sẽ in ra log:

```bash
docker compose logs -f
```

**Hoặc dùng Docker CLI trực tiếp:**

```bash
docker build -t family-network:local .
docker run -d --name family-network \
  -p 8787:8787 \
  -v family-network-data:/data \
  -e APP_URL=http://localhost:8787 \
  family-network:local
```

> Khi chạy sau reverse proxy có HTTPS (Nginx, Caddy), đổi `-p 127.0.0.1:8787:8787`, đặt `APP_URL=https://ten-mien-cua-ban` và `TRUST_PROXY=1`. Xem chi tiết cấu hình và sao lưu tại [docs/may-chu.md](docs/may-chu.md).

### Tự triển khai (Self-hosting)

| Hình thức | Phù hợp cho | Tài liệu |
| --- | --- | --- |
| **Trình duyệt / GitHub Pages** | Dùng cá nhân hoặc gia đình nhỏ, lưu trên máy | [docs/phat-trien.md](docs/phat-trien.md) |
| **Node.js / Docker Compose** | Tự vận hành máy chủ riêng (SQLite + SMTP) | [docs/may-chu.md](docs/may-chu.md) |
| **Cloudflare Workers + Durable Objects** | Triển khai miễn phí hoặc Paid, hỗ trợ CI/CD GitHub Actions (`npm run cf:deploy`) | [docs/cloudflare.md](docs/cloudflare.md) |

### Tài liệu

- Tính năng chi tiết cho người dùng: [docs/tinh-nang.md](docs/tinh-nang.md)
- Cấu trúc mã, định dạng dữ liệu, GEDCOM, hiệu năng: [docs/phat-trien.md](docs/phat-trien.md)
- Máy chủ Node.js, cấu hình `.env`, Docker và API: [docs/may-chu.md](docs/may-chu.md)
- Triển khai lên Cloudflare: [docs/cloudflare.md](docs/cloudflare.md)
- Lịch sử thay đổi: [CHANGELOG.md](CHANGELOG.md)

### Đóng góp & Bảo mật

- Hướng dẫn đóng góp: [CONTRIBUTING.md](CONTRIBUTING.md)
- Quy tắc ứng xử cộng đồng: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- Báo cáo lỗ hổng bảo mật: [SECURITY.md](SECURITY.md)

### Giấy phép

Phát hành theo giấy phép **GNU Affero General Public License v3.0 (AGPL-3.0-or-later)**. Xem chi tiết tại [LICENSE](LICENSE).

---

## English

An open-source web application for managing Vietnamese family trees (*Gia Phả*): build branch-based family trees, calculate two-way Vietnamese kinship terms, track lunar death anniversaries (*ngày giỗ*), and map burial sites and ancestral halls.

Works immediately in the browser — local-first with offline PWA support — or self-hosted with the built-in server (Node.js, Docker, or Cloudflare Workers) so **an entire clan can collaboratively maintain one family tree** with branch-scoped roles, edit proposals, approval workflows, and change history.

### Key Features

- **Family Tree Canvas**: same-generation spouses, adopted children, multiple marriages, collapsible branches, full-tree PNG export, and printing.
- **Two-Way Vietnamese Kinship Calculator**: paternal/maternal side (*nội/ngoại*), uncles/aunts (*chú/bác/cô/cậu/dì*, *thím/mợ/dượng*), and seniority-aware cousin titles.
- **"My Relatives" Perspective**: mark *"This is me"* to see how you address everyone, which side they belong to, and how many degrees away they are.
- **Lunar Death Anniversaries & Events**: supports Vietnamese lunar calendar (including leap months, *giỗ đầu* / *giỗ hết*), birthdays, longevity milestones, and `.ics` calendar export.
- **Partial & Approximate Dates**: supports `1850`, `3/1950`, *approx.*, and deceased ancestors with unknown solar dates or lunar-only death anniversaries.
- **Graves, Ancestral Halls & Homes Map**: interactive Leaflet map, turn-by-turn directions, grave-visiting routes, and living relatives' contact/home records.
- **Printable Family Book**: generation-by-generation genealogy book ready for PDF printing.
- **Safe Local Data**: JSON backup/restore, lossless GEDCOM 5.5.1 import/export, full undo support, and strict corruption protection.
- **Fast at Scale**: opens a 3,000-person tree in ~0.1s.
- **Multi-User Collaboration** (optional server): email login codes, password, or Google sign-in; admin / editor (full tree or specific branch) / viewer roles; proposal submission & review; per-change audit log and undo; invite links; and read-only share links that automatically redact living people's phone numbers, addresses, and birth dates.

### Quick Start

Requires **Node.js 22.5** or newer.

```bash
npm install
npm run dev          # Web app at http://127.0.0.1:3000
npm run server:dev   # (Optional) Shared server on port 8787 (emails printed to console)
npm test             # Run Vitest suite
npm run typecheck    # Strict TypeScript check (frontend + server + worker)
npm run build        # Static build into dist/
npm run build:all && npm start   # Serve both app and API from one port
```

### Quick Start with Docker

The fastest way to run both the web app and the multi-user server together (SQLite data is persisted in the `/data` volume):

**Using Docker Compose (recommended):**

```bash
cp .env.example .env   # optional: configure APP_URL, SMTP_URL, GOOGLE_CLIENT_ID...
docker compose up -d --build
```

Open `http://localhost:8787` in your browser. Without `SMTP_URL`, login codes and invitation links are printed to the container logs:

```bash
docker compose logs -f
```

**Or using Docker CLI directly:**

```bash
docker build -t family-network:local .
docker run -d --name family-network \
  -p 8787:8787 \
  -v family-network-data:/data \
  -e APP_URL=http://localhost:8787 \
  family-network:local
```

> Behind an HTTPS reverse proxy (Nginx, Caddy), bind `-p 127.0.0.1:8787:8787` and set `APP_URL=https://your-domain` and `TRUST_PROXY=1`. See [docs/may-chu.md](docs/may-chu.md) for full configuration and backup instructions.

### Self-Hosting Options

| Mode | Best For | Docs (Vietnamese) |
| --- | --- | --- |
| **Browser-only / GitHub Pages** | Personal or offline local-first usage | [docs/phat-trien.md](docs/phat-trien.md) |
| **Node.js / Docker Compose** | Self-hosted VPS with SQLite & SMTP | [docs/may-chu.md](docs/may-chu.md) |
| **Cloudflare Workers + Durable Objects** | Serverless hosting (Free & Paid tiers) with GitHub Actions CI/CD (`npm run cf:deploy`) | [docs/cloudflare.md](docs/cloudflare.md) |

### Contributing, Conduct & Security

- Contributing guide: [CONTRIBUTING.md](CONTRIBUTING.md)
- Code of Conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- Security policy & private vulnerability reporting: [SECURITY.md](SECURITY.md)

### License

Licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-or-later)**. See [LICENSE](LICENSE) for full details.

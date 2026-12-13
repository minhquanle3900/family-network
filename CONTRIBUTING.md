# Hướng dẫn đóng góp / Contributing Guide

[Tiếng Việt](#tiếng-việt) | [English](#english)

---

## Tiếng Việt

Cảm ơn bạn đã quan tâm và muốn đóng góp cho **Gia Phả Dòng Họ**! Mọi đóng góp — từ báo lỗi, góp ý tính năng, cải thiện tài liệu đến gửi Pull Request sửa mã — đều được hoan nghênh.

### Cách bắt đầu

1. **Fork** kho mã nguồn trên GitHub và clone về máy:
   ```bash
   git clone https://github.com/<tai-khoan-cua-ban>/family-network.git
   cd family-network
   ```
2. Đảm bảo đã cài **Node.js 22.5 trở lên** (máy chủ và bộ kiểm thử dùng `node:sqlite`).
3. Cài đặt phụ thuộc và chạy kiểm thử:
   ```bash
   npm install
   npm run typecheck
   npm test
   ```
4. Khởi chạy môi trường phát triển:
   ```bash
   npm run dev          # Ứng dụng web tại http://127.0.0.1:3000
   npm run server:dev   # (Tuỳ chọn) Máy chủ dùng chung tại cổng 8787
   ```

### Quy trình gửi Pull Request

1. Tạo nhánh mới từ `main` với tên rõ nghĩa (`fix/...`, `feat/...`, `docs/...`).
2. Giữ thay đổi gọn gàng, tập trung vào một vấn đề hoặc tính năng cụ thể.
3. Đọc kỹ [docs/phat-trien.md](docs/phat-trien.md) trước khi sửa mã lõi, đặc biệt các lưu ý về:
   - Định dạng ngày thiếu/ước tính (`utils/dates.ts`, không dùng `new Date(chuỗi)`).
   - Kiểm tra người đã mất qua `isDeceased(person)`.
   - Nâng `SCHEMA_VERSION` và viết migration khi thay đổi cấu trúc `FamilyTreeData`.
   - Bảo toàn hiệu năng cho cây gia phả lớn (1.500–3.000+ người).
4. Bổ sung kiểm thử đơn vị trong `tests/` cho mọi logic mới hoặc lỗi đã sửa.
5. Chạy đầy đủ kiểm tra trước khi tạo PR:
   ```bash
   npm run typecheck
   npm test
   npm run build
   npm run server:build
   ```
6. Điền đầy đủ thông tin theo mẫu Pull Request (mô tả thay đổi, lý do, ảnh chụp màn hình nếu có thay đổi giao diện).

### Báo lỗi & Đề xuất tính năng

- Mở **Issue** theo mẫu có sẵn (Bug Report / Feature Request).
- Với lỗi bảo mật, **không** mở Issue công khai — vui lòng xem [SECURITY.md](SECURITY.md).

### Giấy phép đóng góp

Khi gửi đóng góp cho dự án này, bạn đồng ý rằng mã nguồn đóng góp sẽ được phát hành theo giấy phép **GNU AGPLv3** giống như toàn bộ dự án (xem [LICENSE](LICENSE)).

---

## English

Thank you for your interest in contributing to **Gia Phả Dòng Họ (Vietnamese Family Tree)**! All contributions — bug reports, feature suggestions, documentation improvements, and code pull requests — are welcome.

### Getting Started

1. **Fork** the repository on GitHub and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/family-network.git
   cd family-network
   ```
2. Make sure you have **Node.js 22.5 or newer** (the server and test suite rely on `node:sqlite`).
3. Install dependencies and verify your setup:
   ```bash
   npm install
   npm run typecheck
   npm test
   ```
4. Start the local development environment:
   ```bash
   npm run dev          # Frontend app at http://127.0.0.1:3000
   npm run server:dev   # (Optional) Shared-family server on port 8787
   ```

### Pull Request Workflow

1. Create a focused branch from `main` using a descriptive name (`fix/...`, `feat/...`, `docs/...`).
2. Keep pull requests small and scoped to a single bug fix or feature.
3. Review [docs/phat-trien.md](docs/phat-trien.md) before modifying core logic, especially:
   - Partial/approximate date handling (`utils/dates.ts`; avoid `new Date(str)`).
   - Deceased checks via `isDeceased(person)`.
   - Incrementing `SCHEMA_VERSION` and adding migrations when changing `FamilyTreeData`.
   - Preserving rendering and layout performance on large trees (1,500–3,000+ people).
4. Add unit tests under `tests/` for new behavior or bug fixes.
5. Run all checks locally before opening a PR:
   ```bash
   npm run typecheck
   npm test
   npm run build
   npm run server:build
   ```
6. Complete the Pull Request template, including screenshots or recordings for UI changes.

### Reporting Bugs & Requesting Features

- Open an **Issue** using the repository templates (Bug Report / Feature Request).
- For security vulnerabilities, please **do not** open a public issue — see [SECURITY.md](SECURITY.md).

### Licensing of Contributions

By submitting a contribution, you agree that your work will be licensed under the **GNU AGPLv3** license covering this project (see [LICENSE](LICENSE)).

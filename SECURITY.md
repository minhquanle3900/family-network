# Chính sách bảo mật / Security Policy

[Tiếng Việt](#tiếng-việt) | [English](#english)

---

## Tiếng Việt

### Phiên bản được hỗ trợ

| Phiên bản | Hỗ trợ cập nhật bảo mật |
| --- | --- |
| `2.x` (`main`) | Có |
| `< 2.0` | Không |

### Báo cáo lỗ hổng bảo mật

**Gia Phả Dòng Họ** xử lý thông tin nhạy cảm của gia đình (tài khoản đăng nhập, phân quyền theo chi, số điện thoại, địa chỉ, link chia sẻ ẩn thông tin riêng tư). Nếu bạn phát hiện lỗ hổng bảo mật:

1. **Không tạo Issue công khai.**
2. Sử dụng tính năng **Report a vulnerability** (GitHub Security Advisories) trong tab **Security** của kho mã nguồn này.
3. Vui lòng cung cấp:
   - Mô tả lỗ hổng và tác động dự kiến.
   - Các bước tái hiện chi tiết (hoặc kịch bản kiểm thử).
   - Phiên bản / commit bị ảnh hưởng và môi trường triển khai (trình duyệt, Node.js, Docker, hay Cloudflare Workers).

Chúng tôi sẽ xác nhận tiếp nhận trong vòng **72 giờ** và phối hợp khắc phục trước khi công bố rộng rãi.

### Phạm vi bảo mật chính

- Xác thực tài khoản, phiên đăng nhập, mã OTP qua email, đăng nhập Google.
- Phân quyền theo vai trò (`admin` / `editor` / `viewer`) và phạm vi chi (`branch`).
- Cơ chế ẩn thông tin riêng tư của người còn sống trên link chia sẻ chỉ xem.
- Bảo vệ chống CSRF, XSS (đặc biệt khi xuất/in sổ gia phả HTML hoặc nhập tệp JSON/GEDCOM) và giới hạn tần suất (rate limiting).

---

## English

### Supported Versions

| Version | Security Updates |
| --- | --- |
| `2.x` (`main`) | Supported |
| `< 2.0` | Not supported |

### Reporting a Vulnerability

**Gia Phả Dòng Họ** handles sensitive family information (user accounts, branch-scoped permissions, phone numbers, home addresses, and privacy-redacted share links). If you discover a security vulnerability:

1. **Please do not open a public GitHub issue.**
2. Use **Report a vulnerability** (GitHub Security Advisories) under the **Security** tab of this repository.
3. Please include:
   - A clear description of the vulnerability and its potential impact.
   - Step-by-step reproduction instructions (or a minimal test case).
   - Affected version/commit and deployment target (browser-only, Node.js, Docker, or Cloudflare Workers).

We aim to acknowledge reports within **72 hours** and coordinate a fix before public disclosure.

### Key Security Areas

- Authentication, session handling, email login codes, and Google OAuth verification.
- Role-based (`admin` / `editor` / `viewer`) and branch-scoped access control.
- Privacy redaction for living individuals on read-only share links.
- CSRF/XSS protection (including printable family book HTML export and JSON/GEDCOM import) and rate limiting.

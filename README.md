# Gia Phả Dòng Họ

Ứng dụng web quản lý gia phả: nhập thành viên, xem cây theo chi/phái, tra quan hệ họ hàng,
theo dõi ngày giỗ (âm lịch), sinh nhật, kỷ niệm cưới.

Ứng dụng chạy hoàn toàn trên trình duyệt; dữ liệu lưu trong IndexedDB của trình duyệt đang dùng
(không giới hạn 5 MB như `localStorage`, nên chứa được nhiều ảnh). **Hãy sao lưu định kỳ** (nút tải xuống trên thanh công cụ → *Tải bản sao lưu*),
vì xoá dữ liệu trình duyệt sẽ mất toàn bộ gia phả.

## Tính năng

- **Cây gia phả** (React Flow + dagre): vợ chồng đứng cạnh nhau cùng đời, con nuôi nối bằng nét
  đứt xanh, hôn nhân giữa hai chi được nối; xem toàn bộ, theo chi hoặc cây con của bất kỳ ai.
- **Thành viên**: cha mẹ ruột và nuôi, nhiều vợ/chồng với ngày cưới riêng từng cuộc hôn nhân;
  ảnh đại diện dán URL hoặc tải từ máy (tự thu nhỏ còn 256px để vừa bộ nhớ trình duyệt);
  kiểm tra dữ liệu (ngày mất trước ngày sinh, cha mẹ sinh sau con, quan hệ vòng).
  Ngày gõ kiểu Việt Nam và được phép thiếu: `15/3/1950`, `3/1950` hoặc chỉ `1950`, đánh dấu
  *khoảng* khi chỉ ước tính. Người đã mất không rõ ngày đánh dấu *Đã mất*, và nếu chỉ biết ngày giỗ
  thì ghi *ngày giỗ âm lịch* để vẫn được nhắc giỗ. Ai sinh quá 110 năm mà không có ngày mất được coi
  là đã mất ("Chưa rõ ngày mất").
- **Thủy tổ (gốc cây)** tự lùi lên khi thêm cha mẹ cho người đang là gốc, nên bắt đầu từ chính mình
  rồi thêm dần tổ tiên vẫn ra cây đúng.
- **Hồ sơ thành viên** (bấm vào một người): các tab *Tổng quan* (ngày sinh/mất kèm âm lịch, giỗ
  sắp tới, tiểu sử, cột mốc cuộc đời), *Gia đình* (cha mẹ, vợ/chồng, anh chị em, con, cháu — bấm để
  chuyển sang hồ sơ người đó, có nút quay lại), *Mộ phần & thờ tự*, *Xác định quan hệ*.
- **Liên hệ & nhà ở**: nhiều số điện thoại, email, Zalo, Facebook, Messenger, TikTok, Instagram,
  YouTube, Telegram, Viber; nhiều địa chỉ nhà (nhà riêng, quê quán, nơi làm việc) có vị trí bản đồ,
  nút Gọi / Zalo / Chỉ đường. Nhà hiện trên bản đồ (lớp *Nhà ở*) và đưa được vào lộ trình thăm họ hàng.
- **Cây trực hệ** trong hồ sơ: tổ tiên (ông bà nội/ngoại, cụ, kỵ) và con cháu của một người, có nút
  tô sáng dòng trực hệ trên cây lớn.
- **Xác định quan hệ giữa 2 người**: tab *Quan hệ* trong hồ sơ (chọn người thứ hai), hoặc nút *Xác định
  quan hệ* trên thanh công cụ của trang Cây rồi bấm lần lượt 2 người trên cây. Hiện cách xưng hô hai chiều, đường liên hệ từng bước
  và *tô sáng đường liên hệ trên cây*.
- **Tìm quan hệ**: xưng hô tiếng Việt — nội/ngoại, Chú/Bác/Cô/Cậu/Dì theo thứ bậc, anh/chị/em họ
  theo vai vế, quan hệ thông gia (con dâu, con rể, bố vợ, thím, mợ, dượng, cột chèo…).
- **Sự kiện sắp tới**: giỗ theo **âm lịch** (giỗ đầu, giỗ hết), lễ 100 ngày, sinh nhật, mừng thọ,
  đầy tháng, kỷ niệm ngày cưới; hôm nay kèm ngày âm, 3 sự kiện gần nhất, lịch theo tháng có ngày âm,
  nơi tổ chức và người liên hệ; tải tệp **.ics** để đưa vào lịch điện thoại (nhắc trước 2 ngày).
- **Dòng thời gian**: toàn tộc, theo chi hoặc một người và gia đình gần; nhóm theo thập niên (biểu đồ
  điều hướng), lọc sinh/cưới/mất/cải táng, tùy chọn hiện mốc lịch sử đất nước. **Thống kê**: số thành viên, số đời, chi, tuổi thọ trung bình,
  độ đầy đủ dữ liệu; biểu đồ theo đời (còn sống / đã mất), giới tính, số người sinh theo thập niên, tuổi
  thọ, theo chi; người nổi bật; mỗi biểu đồ có bảng số liệu.
- **Danh sách**: bảng hoặc thẻ; tìm theo tên/vai vế/tiểu sử; lọc còn sống/đã mất, giới tính, chi; sắp
  xếp và nhóm theo đời hoặc chi; xuất Excel (CSV).
- **Cây gia phả**: tên lớn, vai vế chữ nghiêng nhỏ (tự tính: Thủy tổ, Trưởng nam, Út nữ, Vợ cả của…;
  hoặc tự ghi ở ô *Vai vế*), nhãn *Đời N* bên trái, thu gọn/mở từng nhánh, tìm và nhảy tới một người,
  toàn màn hình; mở ở mức phóng đọc được, *Xem toàn cây* để thấy hết. Nút tải xuống / máy in ở
  góc phải dưới cây xuất **ảnh PNG toàn cây** hoặc **in / lưu PDF** (khổ ngang).
- **Dựng cây từ dưới lên**: trong hồ sơ, tab *Gia đình* có *＋ Thêm cha* / *＋ Thêm mẹ*; khi người
  đang là gốc có thêm cha mẹ thì gốc tự lùi lên người mới.
- **Mộ phần & nơi thờ tự** (tab *Bản đồ*): với mỗi người đã mất, lưu nghĩa trang/khu mộ, vị trí
  trong khu mộ, loại mộ, ngày cải táng, tọa độ ngôi mộ; nơi thờ (nhà thờ họ, từ đường, chùa, nhà
  riêng) và người giữ hương hỏa. Địa điểm dùng chung cho nhiều người, có tọa độ, địa chỉ, người
  trông nom. Bản đồ hiển thị mộ, khu mộ, nơi thờ (bản đồ đường hoặc ảnh vệ tinh), lọc theo chi,
  danh sách người chưa có vị trí mộ, nút *Chỉ đường* mở Google Maps, *Vị trí của tôi* khi đang
  ở nghĩa trang. Nhập tọa độ bằng cách bấm lên bản đồ, dùng GPS của điện thoại, hoặc dán tọa độ /
  link Google Maps. Mộ chưa có tọa độ riêng hiển thị tại vị trí khu mộ (ghim viền đứt).
  Bản đồ giới hạn trong khu vực Việt Nam (kể cả Hoàng Sa, Trường Sa), mặc định *Vệ tinh + đường phố*,
  tự thu phóng tới các khu mộ của dòng họ và luôn hiện tên khu mộ. Chỉ dùng nền bản đồ Esri (đã
  kiểm tra không vẽ "đường lưỡi bò"); app tự ghi nhãn "Quần đảo Hoàng Sa (Việt Nam)", "Quần đảo
  Trường Sa (Việt Nam)", "Biển Đông". Cần Internet để tải nền bản đồ.
  - Mỗi ngôi mộ có ghim riêng kèm tên người mất và năm mất (tên tự xếp để không chồng lên nhau;
    phóng to hoặc bấm *Xem từng ngôi mộ* trong popup khu mộ để thấy hết). Nhiều mộ chỉ biết khu mộ
    được xếp tỏa quanh vị trí khu mộ. Trong hồ sơ, *Đánh dấu mộ trên bản đồ* mở bản đồ để bấm
    chọn vị trí mộ của người đó.
  - Gắn vị trí ngay trên bản đồ: *Đặt trên bản đồ* (bấm vào chỗ ngôi mộ), *Dùng GPS hiện tại* /
    *Lấy GPS tại đây* (đứng cạnh mộ và bấm), *Kéo chỉnh vị trí* (kéo ghim); *Sao chép tọa độ* và
    *Chia sẻ link* Google Maps cho người thân.
  - *Lộ trình tảo mộ*: tích chọn nhiều ngôi mộ, *Sắp xếp gần nhất*, mở một chỉ đường Google Maps qua
    lần lượt các mộ (tối đa 10 điểm). Lọc *mộ có giỗ trong 90 ngày tới*; ảnh ngôi mộ/bia mộ trong popup.
  - *Thêm vị trí mộ & nơi thờ mẫu*: thêm khu mộ/nhà thờ họ mẫu và xếp mộ mẫu theo đời cho những
    người đã mất chưa có vị trí (không đổi vị trí đã nhập) — để thử tính năng với dữ liệu sẵn có.
  - Trên cây gia phả, người đã mất hiện ngày giỗ âm lịch; thông tin mộ phần và thờ tự nằm trong
    hồ sơ chi tiết của từng người.
- **Dữ liệu**: sao lưu/khôi phục JSON; xuất và nhập GEDCOM 5.5.1 để trao đổi với phần mềm gia phả
  khác. Tệp GEDCOM do app xuất mang đủ dữ liệu của app: thẻ chuẩn cho tên, ngày (cả ngày thiếu,
  `ABT`), con nuôi, ngày cưới, vai vế (`TITL`), mộ (`BURI/PLAC/MAP`), nhà ở (`RESI` có địa chỉ, điện
  thoại, tọa độ); thẻ riêng (phần mềm khác bỏ qua) cho ngày giỗ âm lịch, chi, ảnh tải lên, thờ tự,
  liên hệ và bản ghi khu mộ / nơi thờ có tọa độ.

### An toàn dữ liệu

- Lần đầu mở (hoặc khi gia phả trống) app hỏi cách bắt đầu: tạo mới, khôi phục bản sao lưu, nhập
  GEDCOM hay xem **gia phả mẫu**. Gia phả mẫu được đánh dấu riêng và có nút *Bắt đầu gia phả của tôi*.
- Dữ liệu lưu kèm số phiên bản định dạng (`schemaVersion`); dữ liệu và bản sao lưu cũ được tự nâng
  cấp khi mở (`utils/schema.ts`). Dữ liệu do bản app mới hơn ghi thì để nguyên, không ghi đè.
- Nếu dữ liệu trong trình duyệt bị hỏng, bản gốc được cất sang khóa `familyTreeData.unreadable-…` và
  có nút *Tải bản gốc*; không còn chỗ để cất thì app ngừng lưu thay vì ghi đè.
- Gia phả lưu bởi các bản cũ (trong `localStorage`) được tự chuyển sang IndexedDB lần đầu mở; bản
  cũ chỉ bị xoá sau khi bản mới đọc lại khớp. Trình duyệt không cho dùng IndexedDB thì app quay về
  `localStorage`. Đóng trang lúc đang ghi dở thì trình duyệt hỏi lại.
- Xoá thành viên có nút *Hoàn tác* trong vài giây sau khi xoá.
- Nhắc tải bản sao lưu khi gia phả có từ 5 người mà chưa sao lưu hoặc đã hơn 30 ngày; app xin trình
  duyệt giữ bộ nhớ lâu dài (`navigator.storage.persist`).

### Lịch âm

Chuyển đổi theo thuật toán của Hồ Ngọc Đức, múi giờ UTC+7 từ năm 1968 và UTC+8 cho các năm trước
đó (lịch Việt Nam trước 1968 tính theo múi giờ Bắc Kinh). Giỗ của người mất vào tháng nhuận được
tính vào tháng thường cùng số; ngày 30 rơi vào tháng thiếu thì lùi về ngày 29.
Vì dùng UTC+7, lịch Việt Nam đôi khi lệch lịch Trung Quốc: Tết Ất Sửu là 21/1/1985 (Trung Quốc
20/2/1985), Tết Đinh Hợi là 17/2/2007 (Trung Quốc 18/2/2007).

## Giao diện

Thanh trên cùng gồm tên gia phả, các trang, ô tìm người, menu dữ liệu và nút thêm thành viên; trên
điện thoại các trang chuyển xuống thanh điều hướng dưới cùng. Mọi hộp thoại dùng chung một khung (giữa
màn hình trên máy tính, trượt từ dưới lên trên điện thoại; Esc hoặc bấm nền để đóng), xác nhận xoá và
thông báo hiển thị trong app thay cho hộp thoại của trình duyệt.

## Chạy trên máy

Yêu cầu Node.js 20 trở lên.

```bash
npm install
npm run dev        # http://127.0.0.1:3000 (chỉ máy này; thêm `-- --host` để mở cho mạng LAN)
npm run typecheck  # kiểm tra kiểu TypeScript (strict)
npm test           # kiểm thử (Vitest) cho lịch âm, xưng hô, ngày tháng, GEDCOM, lưu trữ…
npm run build      # typecheck + build ra dist/
npm run preview    # xem bản build
```

GitHub Actions (`.github/workflows/ci.yml`) chạy typecheck, test và build cho mỗi push/PR.

Thư mục `dist/` sau khi build là trang tĩnh, triển khai được lên bất kỳ static host nào
(GitHub Pages, Netlify, Vercel, Cloudflare Pages…).

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `hooks/useFamilyTree.ts` | Trạng thái gia phả, hoàn tác xoá, nhắc sao lưu |
| `utils/treeOps.ts` | Thêm/sửa/xoá người và địa điểm (hàm thuần) |
| `utils/storage.ts`, `utils/schema.ts` | Đọc/ghi IndexedDB (dự phòng `localStorage`), cất bản hỏng, phiên bản và nâng cấp dữ liệu |
| `utils/treeImage.ts` | Xuất ảnh PNG toàn cây, in cây |
| `utils/sampleData.ts` | Gia phả mẫu |
| `components/` | Giao diện: cây, danh sách, sự kiện, dòng thời gian, bảng tin, các hộp thoại |
| `utils/layout.ts` | Dựng đồ thị cây (đơn vị vợ chồng) và xếp vị trí bằng dagre |
| `utils/relationship.ts` | Tính quan hệ và cách xưng hô |
| `utils/lunarCalendar.ts` | Chuyển đổi âm – dương lịch, can chi |
| `utils/marriage.ts` | Ngày cưới theo từng cuộc hôn nhân |
| `utils/dates.ts` | Ngày đầy đủ/thiếu, tuổi, còn sống hay đã mất, ngày giỗ của một người |
| `utils/gedcom.ts`, `utils/backup.ts` | Nhập/xuất GEDCOM, sao lưu/khôi phục JSON |
| `utils/geo.ts` | Đọc tọa độ (số, độ-phút-giây, link Google Maps), vị trí mộ, link chỉ đường |
| `tests/` | Kiểm thử Vitest cho các hàm trong `utils/` |
| `components/map/` | Bản đồ (Leaflet, tải khi mở tab), chọn tọa độ, form địa điểm, phần mộ phần/thờ tự trong form |

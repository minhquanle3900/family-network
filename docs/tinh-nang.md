# Tính năng

Hướng dẫn chi tiết các trang và thao tác của ứng dụng. Cách cài đặt, cấu trúc mã và triển khai xem
[phat-trien.md](phat-trien.md).

## Bắt đầu

Lần đầu mở (hoặc khi gia phả trống) app hỏi cách bắt đầu:

- **Tạo gia phả mới**: thêm người đầu tiên — thủy tổ (người xa nhất còn biết) hoặc chính bạn.
  Thêm dần cha mẹ, ông bà bằng *＋ Thêm cha* / *＋ Thêm mẹ* trong hồ sơ; khi người đang là gốc có
  thêm cha mẹ thì gốc cây tự lùi lên người mới.
- **Khôi phục bản sao lưu** (.json) hoặc **nhập tệp GEDCOM** từ phần mềm gia phả khác.
- **Xem gia phả mẫu**: một dòng họ ba chi dựng sẵn để thử. Dữ liệu mẫu được đánh dấu riêng, có thanh
  báo và nút *Bắt đầu gia phả của tôi* để xoá mẫu.

## Thành viên

- Cha mẹ ruột và nuôi, nhiều vợ/chồng với ngày cưới riêng từng cuộc hôn nhân; ảnh đại diện dán URL
  hoặc tải từ máy (tự thu nhỏ còn 256 px).
- **Ngày tháng gõ kiểu Việt Nam và được phép thiếu**: `15/3/1950`, `3/1950` hoặc chỉ `1950`; đánh
  dấu *khoảng* khi chỉ ước tính. Ngày sai (31/2) bị báo ngay.
- Người đã mất không rõ ngày: đánh dấu *Đã mất, không rõ ngày*; nếu chỉ biết ngày giỗ thì ghi
  **ngày giỗ âm lịch** để vẫn được nhắc giỗ. Ai sinh quá 110 năm mà không có ngày mất được coi là đã
  mất ("Chưa rõ ngày mất").
- Kiểm tra dữ liệu: ngày mất trước ngày sinh, cha mẹ sinh sau con, quan hệ vòng (con cháu làm cha mẹ).
- Gõ tên đã có trong gia phả (không phân biệt dấu, cùng năm sinh hoặc chưa rõ năm) thì form cảnh báo để
  tránh nhập trùng. Thêm con hay thêm vợ/chồng thì chi/phái được điền sẵn theo cha hoặc vợ/chồng.
- Chọn cha mẹ, vợ/chồng, người giữ hương hỏa bằng ô tìm theo tên (gõ không dấu cũng được), dùng được
  cả với gia phả hàng nghìn người.
- Vai vế tự tính (Thủy tổ, Trưởng nam, Thứ nam, Út nữ, Vợ cả của…) hoặc tự ghi ở ô *Vai vế*.
- **Liên hệ & nhà ở**: nhiều số điện thoại, email, Zalo, Facebook, Messenger, TikTok, Instagram,
  YouTube, Telegram, Viber; nhiều địa chỉ nhà (nhà riêng, quê quán, nơi làm việc) có vị trí bản đồ,
  nút Gọi / Zalo / Chỉ đường.

## Cây gia phả

- React Flow: vợ chồng đứng cạnh nhau cùng đời (chồng bên trái), con nuôi nối bằng nét đứt
  xanh, hôn nhân giữa hai chi được nối; xem toàn bộ, theo chi hoặc cây con của bất kỳ ai.
- Thẻ người: tên lớn, vai vế chữ nghiêng, năm sinh – mất, tuổi / hưởng thọ, ngày giỗ âm lịch; nhãn
  *Đời N* bên trái; thu gọn/mở từng nhánh; tìm và nhảy tới một người; toàn màn hình.
- Mở ở mức phóng đọc được; *Xem toàn cây* để thấy hết.
- Nút ở góc phải dưới: **tải ảnh PNG toàn cây** (cả phần ngoài màn hình) và **in / lưu PDF** khổ ngang.
- **Xác định quan hệ**: bấm nút trên thanh công cụ rồi bấm lần lượt 2 người trên cây.

## Hồ sơ thành viên

<img src="images/ho-so-dien-thoai.jpg" alt="Hồ sơ thành viên trên điện thoại" width="300" align="right">

Bấm vào một người để mở hồ sơ, gồm các tab:

- *Tổng quan*: ngày sinh/mất kèm âm lịch, tuổi, giỗ sắp tới, tiểu sử, cột mốc cuộc đời.
- *Gia đình*: cha mẹ, vợ/chồng, anh chị em, con, cháu — bấm để chuyển sang hồ sơ người đó, có nút
  quay lại. Nút *＋ Thêm cha*, *＋ Thêm mẹ*, *＋ Thêm vợ/chồng*, *＋ Thêm con* tạo người mới đã nối sẵn.
- *Mộ & thờ tự*, *Trực hệ* (tổ tiên nội/ngoại tới đời kỵ và con cháu, tô sáng dòng trực hệ trên cây),
  *Liên hệ*, *Quan hệ* (chọn người thứ hai).

## Họ hàng của tôi — định vị quan hệ theo bạn

Chọn *Đây là tôi* trong hồ sơ của mình (hoặc trang **Họ hàng**). Lựa chọn chỉ lưu trên máy đang dùng,
nên mỗi người trong họ dùng chung một tệp sao lưu vẫn tự chọn chính mình. Từ đó:

- Trang **Họ hàng của tôi**: mọi người được xếp theo nhóm *Gia đình*, *Bên nội*, *Bên ngoại*, *Con
  cháu*, *Bên vợ/chồng*, *Họ hàng xa*; mỗi người ghi bạn gọi họ là gì, họ gọi bạn là gì và cách bạn
  bao nhiêu bậc (số mối nối cha mẹ – con – vợ chồng), gần nhất trước. Nút bên cạnh tô sáng đường liên
  hệ trên cây.
- Ô **Tôi gọi người này là gì?**: gõ tên một người để xem hai chiều xưng hô và đường liên hệ từng bước.
- **Cây**: mỗi thẻ có nhãn bạn gọi người đó (Ông nội, Bác, Anh họ…), thẻ của bạn ghi *Bạn*; nút *Tôi ở
  đâu?* đưa cây về chỗ bạn; tắt/bật bằng nút *Xưng hô*.
- **Hồ sơ**: nhãn *Bạn gọi: …* trên đầu, ô *Quan hệ với bạn* (nhóm, số bậc, hai chiều xưng hô, đường liên
  hệ trên cây); tab *Quan hệ* mở sẵn với bạn là người thứ hai.
- **Danh sách**: dòng *Bạn gọi: …* dưới tên, sắp xếp *Gần tôi nhất*, nhóm *Theo quan hệ với tôi*.
- **Sự kiện**: ghi "(ông nội của bạn)" cạnh tên, lọc *Họ hàng gần tôi* (trong 4 bậc).
- Ô tìm người trên thanh trên cùng cũng ghi bạn gọi người đó là gì.

## Xưng hô và quan hệ

- Xưng hô tiếng Việt hai chiều: nội/ngoại, Chú/Bác/Cô/Cậu/Dì theo thứ bậc so với cha mẹ, anh/chị/em
  họ theo vai vế của nhánh (không theo tuổi), cụ, kỵ, chắt, chút.
- Quan hệ thông gia: con dâu, con rể, bố/mẹ chồng/vợ, anh rể, em vợ, thím, mợ, dượng, bác gái, cột
  chèo, chị em bạn dâu, thông gia; cháu gọi vợ của chú là "thím", vợ của cậu là "mợ"…
- Họ hàng xa gọi theo cách biệt thế hệ: anh em của cụ là *Cụ ông/Cụ bà*, cách 3 đời trong họ là *Cụ họ*,
  *Chắt họ*; vợ chồng của họ hàng theo đúng vai: vợ của chú họ là *Thím họ*, vợ của anh họ là *Chị dâu
  họ*, vợ của ông họ là *Bà họ*; người vợ gọi cháu của chồng là *Cháu* (không thêm "bên chồng").
- Đường liên hệ từng bước giữa hai người và nút *tô sáng đường liên hệ trên cây*.

## Sự kiện, dòng thời gian, thống kê

- **Sự kiện sắp tới**: giỗ theo âm lịch (giỗ đầu, giỗ hết), lễ 100 ngày, sinh nhật, mừng thọ, đầy
  tháng, kỷ niệm ngày cưới; hôm nay kèm ngày âm; nơi tổ chức và người liên hệ; tải tệp **.ics** để
  đưa vào lịch điện thoại (nhắc trước 2 ngày).
- **Dòng thời gian**: toàn tộc, theo chi hoặc một người và gia đình gần; nhóm theo thập niên; lọc
  sinh/cưới/mất/cải táng; tuỳ chọn mốc lịch sử đất nước. Ngày thiếu vẫn hiện theo năm.
- **Thống kê**: số thành viên, số đời, chi, tuổi thọ trung bình, độ đầy đủ dữ liệu; biểu đồ theo đời,
  giới tính, thập niên sinh, tuổi thọ, theo chi; người nổi bật; mỗi biểu đồ có bảng số liệu.
- **Danh sách**: bảng hoặc thẻ; tìm theo tên/vai vế/tiểu sử; lọc còn sống/đã mất, giới tính, chi; sắp
  xếp và nhóm theo đời hoặc chi; xuất Excel (CSV).

## Mộ phần và nơi thờ tự (tab Bản đồ)

- Với mỗi người đã mất: nghĩa trang/khu mộ, vị trí trong khu mộ, loại mộ, ngày cải táng, tọa độ ngôi
  mộ, ảnh mộ/bia mộ; nơi thờ (nhà thờ họ, từ đường, chùa, nhà riêng) và người giữ hương hỏa.
- Địa điểm dùng chung cho nhiều người, có tọa độ, địa chỉ, người trông nom.
- Bản đồ hiển thị mộ, khu mộ, nơi thờ, nhà ở (đường phố hoặc vệ tinh), lọc theo chi; danh sách người
  chưa có vị trí mộ; *Chỉ đường* mở Google Maps; *Vị trí của tôi* khi đang ở nghĩa trang.
- Nhập tọa độ: bấm lên bản đồ, dùng GPS điện thoại, kéo ghim, hoặc dán tọa độ / link Google Maps
  (số thập phân, độ-phút-giây, link có `@lat,lng`, `?q=`, `!3d…!4d…`).
- *Lộ trình tảo mộ*: chọn nhiều mộ, *Sắp xếp gần nhất*, mở một chỉ đường Google Maps qua lần lượt
  các mộ (tối đa 10 điểm). Lọc *mộ có giỗ trong 90 ngày tới*.
- Bản đồ giới hạn trong khu vực Việt Nam (kể cả Hoàng Sa, Trường Sa), chỉ dùng nền bản đồ Esri (đã
  kiểm tra không vẽ "đường lưỡi bò"); app tự ghi nhãn "Quần đảo Hoàng Sa (Việt Nam)", "Quần đảo
  Trường Sa (Việt Nam)", "Biển Đông". Cần Internet để tải nền bản đồ.
- *Thêm vị trí mộ & nơi thờ mẫu*: thêm khu mộ/nhà thờ họ mẫu và xếp mộ mẫu theo đời cho những người
  đã mất chưa có vị trí — để thử tính năng.

## Lịch âm

Chuyển đổi theo thuật toán của Hồ Ngọc Đức, múi giờ UTC+7 từ năm 1968 và UTC+8 cho các năm trước
đó (lịch Việt Nam trước 1968 tính theo múi giờ Bắc Kinh). Giỗ của người mất vào tháng nhuận được tính
vào tháng thường cùng số; ngày 30 rơi vào tháng thiếu thì lùi về ngày 29.

Vì dùng UTC+7, lịch Việt Nam đôi khi lệch lịch Trung Quốc: Tết Ất Sửu là 21/1/1985 (Trung Quốc
20/2/1985), Tết Đinh Hợi là 17/2/2007 (Trung Quốc 18/2/2007).

## In sổ gia phả

Menu dữ liệu (nút tải xuống) → *In sổ gia phả…* tạo bản in khổ A4 (lưu PDF được từ hộp thoại in):
trang bìa và mỗi đời một chương. Mỗi người thuộc dòng họ có mã *đời.số* (ví dụ 3.5) và một mục gồm
cha mẹ, ngày sinh/mất kèm âm lịch, ngày giỗ, tuổi thọ, chi, vợ/chồng (năm sinh mất, ngày cưới, ngày
giỗ), con cái (kèm mã), mộ phần, nơi thờ và tiểu sử. Dâu, rể được ghi trong mục của người chồng/vợ.

## Dữ liệu và sao lưu

- Gia phả trên máy này nằm trong trình duyệt đang dùng (IndexedDB), không gửi lên máy chủ nào. **Hãy
  tải bản sao lưu định kỳ** (nút tải xuống trên thanh trên cùng → *Tải bản sao lưu*); app nhắc khi gia
  phả có từ 5 người mà chưa sao lưu hoặc đã hơn 30 ngày. Gia phả trên máy chủ do máy chủ giữ (xem
  [Gia phả dùng chung](#gia-phả-dùng-chung--cả-họ-cùng-giữ)); vẫn tải được bản sao lưu bất cứ lúc nào.
- Mở trên máy khác: tải bản sao lưu ở máy cũ, *Khôi phục từ bản sao lưu* ở máy mới.
- **Hoàn tác**: nút ↶ trên thanh trên cùng (hoặc Ctrl+Z / ⌘Z khi không gõ chữ) hoàn tác lần lượt tới 30
  thay đổi gần nhất — sửa, thêm, xoá, nhập dữ liệu… Thêm cha/mẹ từ hồ sơ là một thay đổi. Xoá thành
  viên còn có nút *Hoàn tác* ngay trong thông báo.
- Dữ liệu hỏng không bao giờ bị xoá: bản gốc được cất riêng và có nút *Tải bản gốc*.
- **GEDCOM 5.5.1**: xuất/nhập để trao đổi với phần mềm gia phả khác. Tệp do app xuất mang đủ dữ liệu
  của app (danh sách thẻ ở [phat-trien.md](phat-trien.md#gedcom)).

## Gia phả dùng chung — cả họ cùng giữ

Khi ứng dụng chạy kèm máy chủ ([may-chu.md](may-chu.md)), thanh trên cùng có nút **Đăng nhập** (hoặc
chữ cái đầu tên bạn khi đã đăng nhập). Không đăng nhập vẫn dùng gia phả trên máy này như trước.

- **Đăng nhập**: nhập email để nhận **mã 6 số và link** (lần đầu là tạo tài khoản luôn, không cần nhớ
  mật khẩu); hoặc **email + mật khẩu** (đăng ký xác nhận bằng mã gửi về email, có *Quên mật khẩu*); hoặc
  **Google** nếu máy chủ bật. Menu tài khoản có *Tài khoản và mật khẩu…* để đổi tên, đặt/đổi mật khẩu.
- **Đưa lên máy chủ**: menu tài khoản → *Đưa gia phả trên máy này lên máy chủ…* (hoặc *Tạo gia phả mới
  trên máy chủ…*). Bạn thành quản trị viên. Bản trên máy vẫn giữ nguyên; menu tài khoản chuyển qua lại
  giữa *Gia phả trên máy này* và các gia phả trên máy chủ bạn tham gia.
- **Vai trò** (mục *Thành viên*, quản trị viên đổi được):

  | Vai trò | Được làm |
  | --- | --- |
  | Quản trị | Mọi việc; mời, đổi quyền, mời ra; link chia sẻ; khôi phục/nhập thay cả gia phả; xoá gia phả |
  | Biên tập | Sửa trực tiếp mọi người, mọi địa điểm; duyệt đề xuất |
  | Biên tập theo chi | Chỉ sửa trực tiếp người thuộc các chi được giao (thêm con, sửa, xoá trong chi); thêm khu mộ, nơi thờ mới |
  | Chỉ xem | Xem toàn bộ; mọi thay đổi thành đề xuất |

- **Đề xuất và duyệt**: người chỉ xem (hoặc biên tập viên sửa người ngoài chi của mình) vẫn sửa như
  thường, nhưng thay đổi chỉ hiện trên máy họ và được gom thành **đề xuất chưa gửi** (thanh vàng). Bấm
  *Xem và gửi đề xuất* để xem lại từng thay đổi, ghi lời nhắn rồi gửi; quản trị viên nhận email. Ở mục
  *Đề xuất*, người duyệt xem so sánh từng trường (cũ → mới), *Duyệt* hoặc *Từ chối* kèm lý do; người gửi
  thấy kết quả và có thể rút đề xuất đang chờ. Nếu ai đó đã sửa cùng người sau khi đề xuất được gửi, app
  cảnh báo và hỏi trước khi ghi đè.
- **Nhật ký**: mọi thay đổi đã lưu — ai sửa, lúc nào, bản thứ mấy, ai duyệt — xem chi tiết từng trường và
  **hoàn tác** một thay đổi cũ (nếu chưa ai sửa tiếp những người đó).
- **Sửa cùng lúc**: thay đổi được lưu lên máy chủ ngay; thay đổi của người khác hiện lên sau tối đa 20
  giây (hoặc khi quay lại trang). Hai người sửa hai người khác nhau thì cả hai được giữ; sửa đúng người
  vừa được người khác sửa thì app báo *Người khác vừa sửa…*, tải bản mới nhất để bạn sửa lại. Nút ↶
  chỉ hoàn tác thay đổi của chính bạn.
- **Mời người tham gia**: mục *Thành viên* → nhập email (app gửi thư mời) hoặc để trống để lấy **link
  mời** gửi qua Zalo, Messenger…; chọn vai trò và chi. Link dùng một lần trong 14 ngày; người nhận mở
  link, đăng nhập (hoặc tạo tài khoản) rồi bấm *Nhận lời mời*.
- **Xin tham gia gia phả có sẵn** (không cần được mời trước): menu tài khoản → *Xin tham gia gia phả có
  sẵn…*. Nhập **mã tham gia** 8 ký tự (hoặc mở link `?join=…`) mà người trong họ gửi, hoặc **tìm theo
  tên** (gõ không dấu cũng được: "nguyen dong ngac" tìm thấy "Họ Nguyễn Đông Ngạc"). Viết lời nhắn mình
  là ai trong họ rồi gửi; quản trị viên nhận email, vào mục *Thành viên* chọn vai trò, chi rồi *Duyệt*
  hoặc *Từ chối*. Người xin nhận email khi được duyệt và theo dõi yêu cầu (rút lại được) trong cùng hộp
  thoại. Quản trị viên bật/đổi/tắt mã và chọn **Hiện trong tìm kiếm** (kèm mô tả ngắn: quê quán, nhà thờ
  họ…) ở cuối mục *Thành viên*. Mặc định cả hai đều tắt; người ngoài chỉ thấy tên, mô tả, số người và số
  thành viên, không thấy cây.
- **Link chia sẻ chỉ xem** (quản trị viên, mục *Link chia sẻ*): ai có link đều xem được gia phả mà
  không cần tài khoản, không có nút sửa. Với người còn sống, link **ẩn số điện thoại, email, địa chỉ nhà
  và ngày sinh chi tiết** (chỉ còn năm sinh). Đặt thời hạn 7/30/365 ngày hoặc không hết hạn; thu hồi bất
  cứ lúc nào.
- **Rời hoặc xoá**: mục *Cài đặt*. Gia phả luôn cần ít nhất một quản trị viên.

## Dùng như ứng dụng, không cần mạng

Bản đã triển khai cài được lên màn hình chính (Chrome/Edge: *Cài đặt ứng dụng*; iPhone: *Chia sẻ →
Thêm vào MH chính*) và mở được khi không có mạng, trừ nền bản đồ và ảnh dán bằng link. Khi có bản mới,
app báo *Đã có phiên bản mới* với nút *Tải lại*.

## Giao diện

Thanh trên cùng gồm các trang, ô tìm người, nút hoàn tác, menu dữ liệu, tài khoản và nút thêm thành viên; trên điện thoại các
trang chuyển xuống thanh điều hướng dưới cùng. Mọi hộp thoại dùng chung một khung (giữa màn hình trên
máy tính, trượt từ dưới lên trên điện thoại; Esc hoặc bấm nền để đóng); xác nhận xoá và thông báo hiển
thị trong app thay cho hộp thoại của trình duyệt. Dùng được bằng bàn phím: Tab tới thẻ trên cây hoặc dòng
trong danh sách, Enter để mở hồ sơ.

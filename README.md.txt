# hệ thống tự động hóa báo cáo marketing (meta ads & zalo zbs)

dự án tự động hóa quy trình tổng hợp chi phí quảng cáo hàng tuần và hàng tháng bằng google apps script, gemini api và cloudflare workers.

## 1. kiến trúc và tính năng chính

### luồng 1: trích xuất hóa đơn meta ads pdf tự động
- **công nghệ:** google drive + google apps script + gemini flash api.
- **chức năng:**
  - tự động quét file pdf hóa đơn mới trong thư mục drive (có cơ chế lọc trùng tên file).
  - bóc tách mã giao dịch, ngày xuất hóa đơn, chu kỳ thanh toán (range payment) và chi phí từng chiến dịch.
  - tự động phân nhóm chi phí theo từng phòng ban (hos, obg, obgn...).
  - phát hiện và tô màu cảnh báo các chiến dịch bị tính phí vị trí ngoài việt nam (location fees).

### luồng 2: theo dõi chi phí tin nhắn zalo zbs thời gian thực
- **công nghệ:** zalo openapi (oauth v4 & webhook) + cloudflare workers + google apps script.
- **chức năng:**
  - tự động làm mới access token và refresh token định kỳ mỗi 12 giờ, lưu trữ bảo mật trong script properties.
  - sử dụng cloudflare workers làm trạm trung chuyển để xác thực tên miền và nhận tín hiệu webhook `user_received_message` từ zalo.
  - tự động đối chiếu mã template với bảng danh mục để ghi nhận team, project và đơn giá từng tin nhắn gửi thành công theo thời gian thực.

---

## 2. hướng dẫn cài đặt từng bước

### bước 1: chuẩn bị google sheets
tạo một file google sheets gồm 3 trang tính (tab) với tiêu đề cột chính xác như sau:

1. **tab `Meta invoices` (11 cột):**
   - `A1`: Ngày chạy | `B1`: Tên file PDF | `C1`: Mã hóa đơn | `D1`: Invoice/Payment Date | `E1`: Range payment | `F1`: Tên chiến dịch | `G1`: Phòng ban | `H1`: Số tiền (VND) | `I1`: Có Location Fees? | `J1`: Phí Location Fees | `K1`: Check trùng lặp
   - dán công thức kiểm tra trùng chu kỳ vào ô `K2`:
     `=ARRAYFORMULA(IF(E2:E=""; ""; COUNTIF(E2:E & "|" & F2:F; E2:E & "|" & F2:F)))`

2. **tab `zalo_temp` (5 cột - danh mục bảng giá):**
   - `A1`: ID mẫu ZNS | `B1`: Tên mẫu ZNS | `C1`: Project | `D1`: Team | `E1`: Đơn giá

3. **tab `zalo_log` (8 cột - nhật ký gửi tin):**
   - `A1`: Thời gian nhận | `B1`: Mã tin nhắn (Msg ID) | `C1`: Template ID | `D1`: Tên Template | `E1`: Team | `F1`: Status | `G1`: Project | `H1`: Đơn giá

---

### bước 2: cấu hình biến bảo mật (script properties)
mở **tiện ích mở rộng -> apps script -> cài đặt dự án -> thuộc tính tập lệnh (script properties)** và thêm các khóa sau:
- `GEMINI_API_KEY`: khóa api lấy từ google ai studio.
- `META_INVOICE_FOLDER_ID`: id thư mục google drive chứa file pdf hóa đơn meta.
- `ZALO_APP_ID`: id ứng dụng trên zalo for developers.
- `ZALO_SECRET_KEY`: khóa bí mật của ứng dụng zalo.
- `ZALO_AUTH_CODE`: mã code lấy từ đường dẫn cấp quyền oa (dùng để chạy hàm `getNewZaloTokens` lần đầu).

---

### bước 3: triển khai webhook qua cloudflare workers
1. tạo một worker mới trên cloudflare và dán mã từ file `cloudflare-worker/worker.js`.
2. xuất bản dự án google apps script dưới dạng **ứng dụng web (web app)** với quyền truy cập **bất kỳ ai (anyone)** để lấy đường link kết thúc bằng `/exec` và dán vào biến `GOOGLE_SCRIPT_URL` trong worker.
3. lấy tên file và mã html xác thực tên miền từ zalo developers điền vào worker -> bấm **deploy**.
4. quay lại zalo developers hoàn tất xác thực tên miền, gắn đường link worker vào mục **webhook url** và bật sự kiện `user_received_message`.

---

### bước 4: cài đặt lịch chạy tự động (triggers)
trong mục **trình kích hoạt (triggers)** của google apps script, thiết lập 2 lịch chạy:
- hàm `refreshZaloToken`: chạy tự động **mỗi 12 giờ** để duy trì kết nối zalo api liên tục.
- hàm `processMetaInvoices`: chạy tự động **mỗi ngày** (hoặc chạy thủ công vào cuối tháng khi tải hóa đơn lên drive).
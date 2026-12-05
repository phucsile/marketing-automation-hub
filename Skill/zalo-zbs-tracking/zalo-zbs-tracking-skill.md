---
name: zalo-zbs-tracking
description: quản lý, bảo trì và gỡ lỗi hệ thống theo dõi chi phí tin nhắn zalo zbs/zns thời gian thực bằng zalo openapi v4, cloudflare workers và google apps script. sử dụng skill này khi cần sửa webhook nhận tin, cập nhật logic gia hạn token hoặc điều chỉnh bảng giá template.
---

# kỹ năng theo dõi chi phí tin nhắn zalo zbs thời gian thực

## 1. mục tiêu và kiến trúc hệ thống
- **luồng 1 (quản lý token & danh mục):** google apps script (`Zalo_Token_And_Templates.gs`) tự động làm mới token mỗi 12 giờ qua zalo oauth v4 và đồng bộ danh sách template từ zalo về tab `zalo_temp`.
- **luồng 2 (nhận log thời gian thực):** máy chủ zalo bắn sự kiện `user_received_message` -> cloudflare workers (`worker.js` đóng vai trò xác thực domain và forward request) -> google apps script web app (`Zalo_Webhook_Receiver.gs`) -> tra cứu bảng giá và ghi nhận vào tab `zalo_log`.
- **bảo mật:** lưu trữ `ZALO_APP_ID`, `ZALO_SECRET_KEY`, `ZALO_AUTH_CODE`, `ZALO_ACCESS_TOKEN`, `ZALO_REFRESH_TOKEN` trong `PropertiesService.getScriptProperties()`.

## 2. cấu trúc bảng tính (2 tab)
1. **tab `zalo_temp` (bảng danh mục & đơn giá):**
   - **cột A (`ID mẫu ZNS`):** mã template id (khóa tra cứu).
   - **cột B (`Tên mẫu ZNS`):** tên template trên hệ thống zalo.
   - **cột C (`Project`):** dự án/chiến dịch cụ thể (ví dụ: `OBGNW-Cancer`, `Skin Test`, `OBGN-Event`).
   - **cột D (`Team`):** phòng ban chịu chi phí (tách tự động từ cột C qua dấu gạch ngang `-` bằng `ARRAYFORMULA`).
   - **cột E (`Đơn giá`):** chi phí trên mỗi tin nhắn gửi thành công (số nguyên vnd).

2. **tab `zalo_log` (nhật ký gửi tin webhook):**
   - **cột A (`Thời gian nhận`):** timestamp thời điểm nhận webhook.
   - **cột B (`Mã tin nhắn (Msg ID)`):** khóa chính để lọc trùng tin nhắn nếu zalo bắn lặp webhook.
   - **cột C (`Template ID`):** mã template trích xuất từ payload (`message.template_id`, `template_id` hoặc `message.tracking_id`).
   - **cột D (`Tên Template`):** tra cứu từ cột B của `zalo_temp`.
   - **cột E (`Team`):** tra cứu từ cột D của `zalo_temp`.
   - **cột F (`Status`):** trạng thái nhận sự kiện (`Đã nhận (Thành công)`).
   - **cột G (`Project`):** tra cứu từ cột C của `zalo_temp`.
   - **cột H (`Đơn giá`):** tra cứu từ cột E của `zalo_temp` (dùng để tổng hợp chi phí bằng hàm `SUMIFS`).

## 3. quy tắc kỹ thuật bắt buộc khi chỉnh sửa code
1. **xử lý oauth v4 & url:**
   - mỗi `refresh_token` chỉ có hiệu lực sử dụng 1 lần duy nhất và `access_token` hết hạn sau 25 giờ; luôn duy trì trigger chạy hàm `refreshZaloToken` mỗi 12 giờ.
   - mã hóa tham số form body bằng `encodeURIComponent()` và tách chuỗi tên miền (`'oauth' + '.' + 'zaloapp' + '.' + 'com'` và `'business' + '.' + 'openapi' + '.' + 'zalo' + '.' + 'me'`) để chống lỗi định dạng url.
2. **quy tắc cloudflare worker (`worker.js`):**
   - phục vụ file xác thực html tại đường dẫn gốc của worker để vượt qua bước verify domain của zalo developers.
   - sử dụng `ctx.waitUntil(fetch(...))` để chuyển tiếp dữ liệu sang google apps script bất đồng bộ, đảm bảo worker phản hồi mã `200 OK` về cho zalo dưới 1 giây nhằm tránh bị zalo đánh dấu timeout hoặc khóa webhook.
3. **quy tắc triển khai google web app:**
   - hàm `doPost(e)` phải luôn trả về `200 OK` kể cả khi gặp lỗi xử lý nội bộ.
   - mọi thay đổi trong file `Zalo_Webhook_Receiver.gs` bắt buộc phải xuất bản lại qua **triển khai -> quản lý các bản triển khai -> chỉnh sửa -> chọn "phiên bản mới"** thì mới có hiệu lực.

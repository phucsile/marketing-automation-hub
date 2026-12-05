---
name: meta-invoices-automation
description: xây dựng, bảo trì và gỡ lỗi hệ thống tự động trích xuất dữ liệu hóa đơn meta ads (pdf) từ google drive ra google sheets bằng google apps script và gemini api. sử dụng skill này khi cần cập nhật quy tắc phân loại phòng ban, xử lý location fees hoặc sửa lỗi đọc pdf hóa đơn meta.
---

# kỹ năng tự động hóa báo cáo hóa đơn meta ads (pdf -> google sheets)

## 1. mục tiêu và kiến trúc hệ thống
- **luồng dữ liệu:** thư mục google drive (`META_INVOICE_FOLDER_ID`) -> google apps script (`Meta_Invoices_Reader.gs`) -> gemini api (`gemini-flash-latest` đọc trực tiếp file pdf dạng base64) -> ghi dữ liệu vào tab `Meta invoices` trên google sheets.
- **bảo mật:** toàn bộ khóa bí mật (`GEMINI_API_KEY`, `META_INVOICE_FOLDER_ID`) phải được lưu trong `PropertiesService.getScriptProperties()`, tuyệt đối không gán cứng (hardcode) vào mã nguồn.

## 2. cấu trúc bảng tính đích (tab `Meta invoices`)
hệ thống ghi dữ liệu từ cột A đến cột J, cột K dùng công thức mảng:
- **cột A (`Ngày chạy`):** timestamp thời điểm script thực thi.
- **cột B (`Tên file PDF`):** khóa chính dùng để lọc trùng lặp file đã xử lý.
- **cột C (`Mã hóa đơn`):** transaction id hoặc reference number trên hóa đơn.
- **cột D (`Invoice/Payment Date`):** ngày giờ thanh toán/xuất hóa đơn (giữ nguyên định dạng gốc trên pdf).
- **cột E (`Range payment`):** chu kỳ tính phí của hóa đơn (ví dụ: `From Nov 23, 2026, 12:00 AM to Dec 1, 2026, 3:51 AM`).
- **cột F (`Tên chiến dịch`):** tên đầy đủ của campaign trên hóa đơn.
- **cột G (`Phòng ban`):** kết quả phân loại theo quy tắc phòng ban.
- **cột H (`Số tiền chiến dịch`):** chi phí gốc của chiến dịch (số nguyên vnd, chưa bao gồm location fees).
- **cột I (`Có Location Fees?`):** giá trị `Có` hoặc `Không`.
- **cột J (`Phí Location Fees`):** số tiền phí vị trí phát sinh khi chạy quảng cáo ngoài việt nam (số nguyên vnd).
- **cột K (`Check duplicate range payment`):** chứa công thức `=ARRAYFORMULA(IF(E2:E=""; ""; COUNTIF(E2:E & "|" & F2:F; E2:E & "|" & F2:F)))` ở ô `K2` để phát hiện chiến dịch bị tính trùng chu kỳ.

## 3. quy tắc nghiệp vụ bắt buộc khi chỉnh sửa code
1. **chống xung đột dòng trống với arrayformula:** không sử dụng `sheet.appendRow()` vì cột K đang chạy `ARRAYFORMULA` tới dòng 1000. luôn quét ngược cột B (`sheet.getRange('B:B').getValues()`) để tìm dòng cuối cùng thực sự có tên file, sau đó ghi dữ liệu bằng `sheet.getRange(targetRow, 1, 1, 10).setValues(rowData)`.
2. **cảnh báo trực quan:** nếu `has_location_fee` là true hoặc `location_fee_amount > 0`, tự động tô màu nền vàng nhạt (`#FFF2CC`) cho toàn bộ 10 cột của dòng đó.
3. **quy tắc mapping phòng ban (department):**
   - chứa `"HOS"` -> `"HOS (Ung thư)"`
   - chứa `"OBGN"` -> `"OBGN (Thai sản miền Bắc)"`
   - chứa `"OBG"` (không chứa OBGN) -> `"OBG (Thai sản miền Nam)"`
   - các tiền tố khác tự nhận diện theo đầu tên chiến dịch, không rõ thì điền `"Khác"`.
4. **bảo vệ url api:** khi viết mã có chứa tên miền google api, nên tách chuỗi nối (`'generativelanguage' + '.' + 'googleapis' + '.' + 'com'`) để tránh lỗi trình duyệt hoặc markdown tự động biến đổi đường dẫn.

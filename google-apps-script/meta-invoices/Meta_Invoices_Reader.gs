// cấu hình lấy từ script properties để đảm bảo bảo mật
function getMetaConfig() {
  const props = PropertiesService.getScriptProperties();
  return {
    apiKey: (props.getProperty('GEMINI_API_KEY') || '').trim(),
    folderId: (props.getProperty('META_INVOICE_FOLDER_ID') || '').trim(),
    sheetName: 'Meta invoices'
  };
}

function processMetaInvoices() {
  const config = getMetaConfig();
  if (!config.apiKey || !config.folderId) {
    Logger.log('lỗi: thiếu GEMINI_API_KEY hoặc META_INVOICE_FOLDER_ID trong script properties');
    return;
  }

  const folder = DriveApp.getFolderById(config.folderId);
  const files = folder.getFilesByType(MimeType.PDF);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(config.sheetName);
  
  // lấy danh sách file đã xử lý từ cột b để lọc trùng
  const existingData = sheet.getDataRange().getValues();
  const processedFiles = existingData.map(row => row[1]);

  while (files.hasNext()) {
    const file = files.next();
    const fileName = file.getName();
    
    if (processedFiles.includes(fileName)) {
      Logger.log('bỏ qua file đã xử lý: ' + fileName);
      continue;
    }

    Logger.log('đang xử lý file: ' + fileName);
    const extractedItems = callGeminiToReadPDF(file, config.apiKey);
    
    if (extractedItems && extractedItems.length > 0) {
      const today = new Date();
      extractedItems.forEach(item => {
        const hasLocationFee = item.has_location_fee ? 'Có' : 'Không';
        const locationFeeAmount = item.location_fee_amount || 0;

        // tìm dòng trống tiếp theo dựa vào cột b (tránh xung đột với arrayformula ở cột k)
        const colBValues = sheet.getRange('B:B').getValues();
        let lastRow = colBValues.length;
        while (lastRow > 0 && colBValues[lastRow - 1][0] === '') {
          lastRow--;
        }
        const targetRow = lastRow + 1;

        const rowData = [[
          today,
          fileName,
          item.transaction_id || '',
          item.invoice_date || '',
          item.payment_range || '',
          item.campaign_name || '',
          item.department || 'Khác',
          item.amount || 0,
          hasLocationFee,
          locationFeeAmount
        ]];
        
        sheet.getRange(targetRow, 1, 1, 10).setValues(rowData);

        // tô màu vàng nhạt cảnh báo dòng có phát sinh phí location fees
        if (item.has_location_fee || locationFeeAmount > 0) {
          sheet.getRange(targetRow, 1, 1, 10).setBackground('#FFF2CC');
        }
      });
    }
  }
}

function callGeminiToReadPDF(file, apiKey) {
  const domain = 'generativelanguage' + '.' + 'googleapis' + '.' + 'com';
  const url = 'https://' + domain + '/v1beta/models/gemini-flash-latest:generateContent';
  
  const pdfBytes = file.getBlob().getBytes();
  const base64Pdf = Utilities.base64Encode(pdfBytes);

  const prompt = `
  bạn là chuyên viên kế toán quảng cáo. hãy đọc kỹ file hóa đơn meta ads đính kèm và trích xuất thông tin chung của hóa đơn cùng danh sách toàn bộ các chiến dịch (campaign).
  
  1. thông tin chung trên đầu hóa đơn:
  - "transaction_id": mã giao dịch hoặc số hóa đơn.
  - "invoice_date": ngày giờ xuất hóa đơn / thanh toán (giữ nguyên định dạng trên file).
  - "payment_range": khoảng thời gian tính phí của hóa đơn (giữ nguyên định dạng trên file).

  2. quy tắc phân loại phòng ban (department) dựa vào tên chiến dịch:
  - chứa "HOS" -> điền "HOS (Ung thư)"
  - chứa "OBGN" -> điền "OBGN (Thai sản miền Bắc)"
  - chứa "OBG" (nhưng không phải OBGN) -> điền "OBG (Thai sản miền Nam)"
  - các mã khác tự nhận diện theo tiền tố đầu tên chiến dịch, nếu không rõ điền "Khác".

  3. quy tắc nhận diện "location fees" (phí quảng cáo ngoài việt nam):
  - kiểm tra xem chiến dịch có phát sinh khoản phí "location fees" hay không.
  - nếu có: đặt "has_location_fee": true và trích xuất số tiền phí vào "location_fee_amount".
  - nếu không có: đặt "has_location_fee": false và "location_fee_amount": 0.

  yêu cầu định dạng đầu ra: chỉ trả về một mảng json hợp lệ (không bọc trong markdown), mỗi phần tử gồm 8 trường:
  [
    {
      "transaction_id": "mã giao dịch",
      "invoice_date": "ngày xuất hóa đơn",
      "payment_range": "chu kỳ thanh toán",
      "campaign_name": "tên chiến dịch",
      "department": "tên phòng ban",
      "amount": 1500000,
      "has_location_fee": false,
      "location_fee_amount": 0
    }
  ]
  lưu ý: các trường số tiền chỉ lấy số nguyên.
  `;

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          { inline_data: { mime_type: "application/pdf", data: base64Pdf } }
        ]
      }
    ],
    generationConfig: { temperature: 0.1 }
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': apiKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    const response = UrlFetchApp.fetch(url, options);
    const jsonResponse = JSON.parse(response.getContentText());
    
    if (jsonResponse.candidates && jsonResponse.candidates.length > 0) {
      let rawText = jsonResponse.candidates[0].content.parts[0].text;
      rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      return JSON.parse(rawText);
    }
    return [];
  } catch (e) {
    Logger.log('lỗi xử lý gemini api: ' + e.toString());
    return [];
  }
}

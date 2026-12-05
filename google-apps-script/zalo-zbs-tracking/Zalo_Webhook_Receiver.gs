function doPost(e) {
  try {
    const rawData = e.postData.contents;
    const eventData = JSON.parse(rawData);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const logSheet = ss.getSheetByName('zalo_log');
    const tempSheet = ss.getSheetByName('zalo_temp');

    if (!logSheet) {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error' }))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    if (eventData.event_name === 'user_received_message') {
      const msgId = (eventData.message && eventData.message.msg_id) 
                    ? eventData.message.msg_id.toString() 
                    : 'TEST_' + new Date().getTime();

      // lọc trùng theo mã tin nhắn (msg id) ở cột b
      const existingLogs = logSheet.getDataRange().getValues();
      const isDuplicate = existingLogs.some(row => row[1].toString() === msgId && msgId !== '');
      if (isDuplicate) {
        return ContentService.createTextOutput(JSON.stringify({ status: 'ignored_duplicate' }))
                             .setMimeType(ContentService.MimeType.JSON);
      }

      let templateId = 'Không có ID';
      if (eventData.message && eventData.message.template_id) {
        templateId = eventData.message.template_id.toString().trim();
      } else if (eventData.template_id) {
        templateId = eventData.template_id.toString().trim();
      } else if (eventData.message && eventData.message.tracking_id) {
        templateId = eventData.message.tracking_id.toString().trim();
      }

      // tra cứu project, team và đơn giá từ tab zalo_temp
      let templateName = 'Chưa khai báo trong zalo_temp';
      let projectName = 'Khác';
      let teamName = 'Khác';
      let unitPrice = 0;

      if (tempSheet) {
        const tempData = tempSheet.getDataRange().getValues();
        for (let i = 1; i < tempData.length; i++) {
          if (tempData[i][0].toString().trim() === templateId) {
            templateName = tempData[i][1] || '';
            projectName  = tempData[i][2] || 'Khác';
            teamName     = tempData[i][3] || 'Khác';
            unitPrice    = Number(tempData[i][4]) || 0;
            break;
          }
        }
      }

      logSheet.appendRow([
        new Date(),
        msgId,
        templateId,
        templateName,
        teamName,
        'Đã nhận (Thành công)',
        projectName,
        unitPrice
      ]);
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'success' }))
                         .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.toString() }))
                         .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput('Zalo Webhook Active').setMimeType(ContentService.MimeType.TEXT);
}

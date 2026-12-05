// hàm 1: đổi authorization_code lấy cặp token đầu tiên (chỉ chạy 1 lần khi cấp quyền)
function getNewZaloTokens() {
  const scriptProps = PropertiesService.getScriptProperties();
  const appId = (scriptProps.getProperty('ZALO_APP_ID') || '').trim();
  const secretKey = (scriptProps.getProperty('ZALO_SECRET_KEY') || '').trim();
  const authCode = (scriptProps.getProperty('ZALO_AUTH_CODE') || '').trim();

  if (!appId || !secretKey || !authCode) {
    Logger.log('lỗi: thiếu ZALO_APP_ID, ZALO_SECRET_KEY hoặc ZALO_AUTH_CODE trong script properties');
    return;
  }

  const domainOauth = 'oauth' + '.' + 'zaloapp' + '.' + 'com';
  const url = 'https://' + domainOauth + '/v4/oa/access_token';
  const formBody = 'code=' + encodeURIComponent(authCode) +
                   '&app_id=' + encodeURIComponent(appId) +
                   '&grant_type=authorization_code';

  const options = {
    'method': 'post',
    'contentType': 'application/x-www-form-urlencoded',
    'headers': { 'secret_key': secretKey },
    'payload': formBody,
    'muteHttpExceptions': true
  };

  const response = UrlFetchApp.fetch(url, options);
  const json = JSON.parse(response.getContentText());

  if (json.access_token && json.refresh_token) {
    scriptProps.setProperties({
      'ZALO_ACCESS_TOKEN': json.access_token,
      'ZALO_REFRESH_TOKEN': json.refresh_token,
      'ZALO_LAST_UPDATED': new Date().toISOString()
    });
    Logger.log('thành công: đã lưu access token & refresh token mới');
  } else {
    Logger.log('lỗi từ zalo: ' + response.getContentText());
  }
}

// hàm 2: tự động gia hạn token (cài trigger chạy định kỳ mỗi 12 giờ)
function refreshZaloToken() {
  const scriptProps = PropertiesService.getScriptProperties();
  const appId = (scriptProps.getProperty('ZALO_APP_ID') || '').trim();
  const secretKey = (scriptProps.getProperty('ZALO_SECRET_KEY') || '').trim();
  const refreshToken = (scriptProps.getProperty('ZALO_REFRESH_TOKEN') || '').trim();

  if (!appId || !secretKey || !refreshToken) return;

  const domainOauth = 'oauth' + '.' + 'zaloapp' + '.' + 'com';
  const url = 'https://' + domainOauth + '/v4/oa/access_token';
  const formBody = 'refresh_token=' + encodeURIComponent(refreshToken) +
                   '&app_id=' + encodeURIComponent(appId) +
                   '&grant_type=refresh_token';

  const options = {
    'method': 'post',
    'contentType': 'application/x-www-form-urlencoded',
    'headers': { 'secret_key': secretKey },
    'payload': formBody,
    'muteHttpExceptions': true
  };

  const response = UrlFetchApp.fetch(url, options);
  const json = JSON.parse(response.getContentText());

  if (json.access_token && json.refresh_token) {
    scriptProps.setProperties({
      'ZALO_ACCESS_TOKEN': json.access_token,
      'ZALO_REFRESH_TOKEN': json.refresh_token,
      'ZALO_LAST_UPDATED': new Date().toISOString()
    });
    Logger.log('thành công: đã gia hạn zalo token');
  } else {
    Logger.log('lỗi gia hạn token: ' + response.getContentText());
  }
}

// hàm 3: kéo danh sách toàn bộ template zbs về tab zalo_temp
function fetchZaloTemplates() {
  const scriptProps = PropertiesService.getScriptProperties();
  const accessToken = (scriptProps.getProperty('ZALO_ACCESS_TOKEN') || '').trim();
  if (!accessToken) return;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tempSheet = ss.getSheetByName('zalo_temp');
  if (!tempSheet) return;

  const headers = { 'access_token': accessToken, 'Content-Type': 'application/json' };
  const domainApi = 'business' + '.' + 'openapi' + '.' + 'zalo' + '.' + 'me';
  const templateUrl = 'https://' + domainApi + '/template/all?offset=0&limit=100';

  const res = UrlFetchApp.fetch(templateUrl, { 'method': 'get', 'headers': headers, 'muteHttpExceptions': true });
  const data = JSON.parse(res.getContentText());

  if (data.error === 0 && data.data) {
    const existingIds = tempSheet.getDataRange().getValues().map(r => r[0].toString().trim());
    data.data.forEach(tpl => {
      const idStr = (tpl.templateId || '').toString().trim();
      if (idStr && !existingIds.includes(idStr)) {
        tempSheet.appendRow([idStr, tpl.templateName || '', '', '', 0]);
      }
    });
    Logger.log('đã đồng bộ danh sách template mới');
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. đường dẫn file xác thực tên miền do zalo developers cung cấp
    const ZALO_VERIFY_PATH = '/zalo_verifier_THAY_MA_CUA_BAN.html';
    
    // 2. nội dung bên trong file html xác thực của zalo
    const ZALO_VERIFY_CONTENT = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta property="zalo-platform-site-verification" content="THAY_MA_XAC_THUC_CUA_BAN" />
</head>
<body>
There Is No Limit To What You Can Accomplish Using Zalo!
</body>
</html>`;

    // 3. đường dẫn web app của google apps script (kết thúc bằng /exec)
    const GOOGLE_SCRIPT_URL = 'https://google.com';

    // trả về file html khi zalo quét kiểm tra quyền sở hữu tên miền
    if (url.pathname === ZALO_VERIFY_PATH) {
      return new Response(ZALO_VERIFY_CONTENT, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    // nhận dữ liệu post từ zalo webhook và chuyển tiếp ngầm sang google sheets
    if (request.method === 'POST') {
      const bodyText = await request.text();
      
      ctx.waitUntil(
        fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyText,
        })
      );

      return new Response(JSON.stringify({ status: 'forwarded' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('Zalo Webhook Relay Active', { status: 200 });
  },
};

export async function onRequest(context) {
  // 1. Grab the URL the React app is trying to reach (e.g., /api/v2/lat/...)
  const url = new URL(context.request.url);

  // 2. Strip out "/api" and stitch the rest onto the ADSB.lol domain
  const targetPath = url.pathname.replace(/^\/api/, '');
  const targetUrl = new URL(targetPath, 'https://api.adsb.lol');
  targetUrl.search = url.search;

  // 3. Create a disguised proxy request
  const proxyRequest = new Request(targetUrl, context.request);
  proxyRequest.headers.set(
    'User-Agent', 
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36'
  );

  // 4. Fetch the data and send it back to your app
  return fetch(proxyRequest);
}
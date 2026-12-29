export const config = { matcher: '/:path*' };
export default function middleware(req) {
  const auth = req.headers.get('authorization');
  if (auth) {
    const [scheme, encoded] = auth.split(' ');
    if (scheme === 'Basic' && encoded) {
      const decoded = atob(encoded);
      const idx = decoded.indexOf(':');
      const username = decoded.slice(0, idx);
      const password = decoded.slice(idx + 1);
      if (username === 'admin' && password === process.env.REVO_PASSWORD) return;
    }
  }
  return new Response('Password required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Revo Demo", charset="UTF-8"' },
  });
}

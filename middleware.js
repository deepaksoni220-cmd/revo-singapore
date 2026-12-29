export const config = { matcher: '/:path*' };
export default function middleware(req) {
  const auth = req.headers.get('authorization');
  if (auth) {
    const [scheme, encoded] = auth.split(' ');
    if (scheme === 'Basic' && encoded) {
      const decoded = atob(encoded);
      const password = decoded.slice(decoded.indexOf(':') + 1);
      if (password === 'digideepak') return;
    }
  }
  return new Response('Password required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Revo Demo", charset="UTF-8"' },
  });
}

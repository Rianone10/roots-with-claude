/* The door of the family's website (`tree.py web`): nothing is served without the password. Cloudflare runs this file and never shows it */
const HASH = {{hash}}, SALT = {{salt}}, PASS = {{pass}}, WORDS = {{words}};
const COOKIE = '__Host-family', YEAR = 31536000;
const HIDDEN = { 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff' };

const digest = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
/** Capitals, spaces and hyphens do not matter: relatives type it on a phone */
const tidy = typed => typed.toLowerCase().replace(/[\s\-‐-―]+/g, '');

function door(wrong) {
  const html = `<!doctype html><html lang="${WORDS.language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${WORDS.title}</title>
<style>body{margin:0;min-height:90vh;display:grid;place-items:center;background:#f7f8f5;color:#1c2622;font:18px/1.4 system-ui,sans-serif}form{width:min(320px,86vw);display:grid;gap:14px}h1{font:700 1.7rem/1.2 Georgia,serif;margin:0 0 6px;color:#17594a}input,button{font:inherit;padding:12px 14px;border-radius:10px;border:1px solid #a9b4ae;width:100%;box-sizing:border-box}button{background:#17594a;border-color:#17594a;color:#fff;font-weight:600}p{margin:0;color:#a02c12}</style>
<form method="post" action="/"><h1>${WORDS.title}</h1><label for="word">${WORDS.password}</label><input id="word" name="word" type="password" autocomplete="current-password" autocapitalize="none" required autofocus>${wrong ? `<p role="alert">${WORDS.wrong}</p>` : ''}<button>${WORDS.enter}</button></form></html>`;
  return new Response(html, { status: 401, headers: { ...HIDDEN, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    if (request.method === 'POST') {
      const form = await request.formData().catch(() => null), typed = tidy(String(form?.get('word') ?? ''));
      if (await digest(SALT + typed) !== HASH) return door(true);
      return new Response(null, { status: 303, headers: { ...HIDDEN, Location: '/', 'Cache-Control': 'no-store', 'Set-Cookie': `${COOKIE}=${PASS}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax` } });
    }
    const cookies = (request.headers.get('Cookie') ?? '').split(';').map(c => c.trim());
    if (!cookies.includes(`${COOKIE}=${PASS}`)) return door(false);
    const file = await env.ASSETS.fetch(request), answer = new Response(file.body, file);
    for (const [name, value] of Object.entries(HIDDEN)) answer.headers.set(name, value);
    answer.headers.set('Cache-Control', 'private, no-cache');
    return answer;
  },
};

// JonesyCo main site worker (Pages advanced mode).
// Routes are limited by _routes.json to /impact, /impact/*, and /api/*.
// Impact content lives on its own subdomain and Pages project. Any request
// for /impact on the main domain redirects there. Independent initiative
// mentions belong only under impact.jonesycoent.com.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/impact' || url.pathname.startsWith('/impact/')) {
      const rest = url.pathname.replace(/^\/impact\/?/, '');
      const base = url.hostname.endsWith('.pages.dev')
        ? 'https://jonesco-impact.pages.dev/'
        : 'https://impact.jonesycoent.com/';
      return Response.redirect(base + rest + url.search, 302);
    }
    if (url.pathname === '/api/contact') {
      return handleContact({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    return env.ASSETS.fetch(request);
  }
};

const allowedHosts = new Set(['jonesycoent.com','www.jonesycoent.com','jonescoenterprises.pages.dev']);
function hostAllowed(hostname){return allowedHosts.has(hostname)||hostname.endsWith('.jonescoenterprises.pages.dev');}
const types = new Set(['General','Partnership','Media','Collaboration','Brand question']);
const MAX_BODY = 65536;
function page(status, title, message, reference = '') {
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | JonesyCo Enterprises</title><link rel="stylesheet" href="/assets/css/overhaul.css"><link rel="icon" href="/assets/images/favicon.ico"></head><body><header class="site-header"><div class="wrap nav"><a class="brand-link" href="/"><span class="brand-plate"><img src="/assets/images/jonesyco-primary-logo.png" alt="JonesyCo Enterprises"></span></a></div></header><main><section class="page-hero"><div class="wrap"><div class="eyebrow">Contact</div><h1>'+title+'</h1><p>'+message+'</p>'+(reference?'<p>Reference: '+reference+'</p>':'')+'<p><a class="button gold" href="/contact/">Return to contact</a></p></div></section></main><footer class="footer"><div class="wrap"><a href="mailto:office@jonesycoent.com">office@jonesycoent.com</a></div></footer></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}});
}
function failure(status, message) { return page(status,'Message not sent',message); }
function clean(form, key, max) {
  const values = form.getAll(key);
  if (values.length !== 1 || values[0].length > max) throw new Error('Invalid field');
  return values[0].trim();
}
async function readBody(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) throw new Error('Too large');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const chunks = []; let size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel(); throw new Error('Too large'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  return new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
async function handleContact(context) {
  const {request,env} = context;
  if (request.method !== 'POST') return failure(405,'Please submit the contact form.');
  const url = new URL(request.url);
  if (!hostAllowed(url.hostname) || (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin)) return failure(403,'Invalid request origin.');
  if (!env.CONTACT_DB || !env.TURNSTILE_SECRET_KEY) return failure(503,'The form is temporarily unavailable. Please email us directly.');
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/x-www-form-urlencoded')) return failure(415,'Please use the contact form.');
  let firstName,lastName,email,type,brand,message,token;
  try {
    const form = await readBody(request);
    if (form.get('bot-field')) return failure(403,'Invalid request.');
    firstName=clean(form,'first-name',100); lastName=clean(form,'last-name',100);
    email=clean(form,'email',254); type=clean(form,'inquiry-type',60); brand=clean(form,'brand-or-division',120); message=clean(form,'message',5000); token=clean(form,'cf-turnstile-response',2048);
    if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !types.has(type) || !message || !token) throw new Error('Invalid fields');
  } catch { return failure(400,'Please check the required fields and complete the security check before trying again.'); }
  try {
    const body = new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token});
    const ip = request.headers.get('CF-Connecting-IP'); if (ip) body.set('remoteip',ip);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body,signal:AbortSignal.timeout(10000)});
    if (!response.ok) return failure(503,'Security verification is temporarily unavailable. Please try again.');
    const result = await response.json();
    if (result.success !== true || result.hostname !== url.hostname || result.action !== 'contact') return failure(403,'Security verification failed. Please return to the form and try again.');
  } catch { return failure(503,'Security verification is temporarily unavailable. Please try again.'); }
  const id = crypto.randomUUID();
  const configured = Boolean(env.CF_ACCOUNT_ID && env.CF_EMAIL_API_TOKEN && env.NOTIFY_EMAIL && env.EMAIL_FROM);
  try {
    const write = await env.CONTACT_DB.prepare('INSERT INTO contact_requests (id,created_at,first_name,last_name,email,inquiry_type,message,email_status) VALUES (?,?,?,?,?,?,?,?)').bind(id,new Date().toISOString(),firstName,lastName,email,type,'Brand or division: '+brand+'\n\n'+message,configured?'pending':'not_configured').run();
    if (!write.success) throw new Error('Write failed');
  } catch { return failure(503,'Your message could not be saved. Please try again or email us directly.'); }
  if (configured) context.waitUntil(sendNotification(env,{id,firstName,lastName,email,type,brand,message}));
  return page(201,'Thank you for contacting JonesyCo.','Your message has been received. Our team will review it and get back to you.',id);
}
async function sendNotification(env,s) {
  let status = 'failed';
  try {
    const text = ['A new JonesyCo contact request has been submitted.','Reference: '+s.id,'Name: '+s.firstName+' '+s.lastName,'Email: '+s.email,'Type: '+s.type,'Brand or division: '+s.brand,'Message: '+s.message,'This request is also saved in the private JonesyCo D1 database.'].join('\n');
    const response = await fetch('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(env.CF_ACCOUNT_ID)+'/email/sending/send',{method:'POST',headers:{'Authorization':'Bearer '+env.CF_EMAIL_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({from:env.EMAIL_FROM,to:[env.NOTIFY_EMAIL],subject:'JonesyCo: New contact request',text}),signal:AbortSignal.timeout(15000)});
    if (response.ok && (await response.json()).success === true) status='accepted';
  } catch { /* Preserve the submission and avoid logging customer data. */ }
  try { await env.CONTACT_DB.prepare('UPDATE contact_requests SET email_status=?,email_sent_at=? WHERE id=?').bind(status,status==='accepted'?new Date().toISOString():null,s.id).run(); } catch { /* Keep the original saved submission. */ }
}

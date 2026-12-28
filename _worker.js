// JonesyCo main site worker (Pages advanced mode).
// Routes are limited by _routes.json to /api/*. Everything else is static,
// including the Impact page at /impact/.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/contact') {
      return handleContact({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    if (url.pathname.startsWith('/api/staff/')) return handleStaff(request, env, url);
    return env.ASSETS.fetch(request);
  }
};

const allowedHosts = new Set(['jonesycoent.com','www.jonesycoent.com','jonescoenterprises.pages.dev']);
function hostAllowed(hostname){return allowedHosts.has(hostname)||hostname.endsWith('.jonescoenterprises.pages.dev');}
const types = new Set(['General','Partnership','Media','Collaboration','Brand question']);
const MAX_BODY = 65536;
function page(status, title, message, reference = '') {
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | JonesyCo Enterprises</title><link rel="stylesheet" href="/assets/css/site.css?v=20261226"><link rel="icon" href="/assets/images/favicon.ico?v=2026logo"></head><body><header class="site-header"><div class="wrap nav"><span></span><a class="logo" href="/"><img src="/assets/images/logos/jonesyco-logo.svg" alt="JonesyCo Enterprises home"></a></div></header><main class="section"><div class="wrap"><h1>'+title+'</h1><p class="lede" style="margin-top:20px">'+message+'</p>'+(reference?'<p>Reference: '+reference+'</p>':'')+'<div class="actions"><a class="button" href="/contact/">Return to contact</a></div></div></main><footer class="footer on-dark"><div class="wrap"><a href="mailto:office@jonesycoent.com">office@jonesycoent.com</a></div></footer></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}});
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

// ---------------------------------------------------------------------------
// Staff intranet API, used by /staff/. See "Staff intranet" in README.md.
// This repository is public: never put staff content, names, or keys in it.
// Staff content lives in D1 and is returned only to a signed-in person.
// ---------------------------------------------------------------------------
const STAFF_HOSTS = new Set(['jonesycoent.com','www.jonesycoent.com']);
const STAFF_COOKIE = '__Host-jc_staff';
const SESSION_HOURS = 12, INVITE_DAYS = 7;
const STAFF_TABLES = [
  `CREATE TABLE IF NOT EXISTS staff_people (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'staff', active INTEGER NOT NULL DEFAULT 1, salt TEXT, hash TEXT, invite_hash TEXT, invite_expires INTEGER, created_at INTEGER NOT NULL, last_seen INTEGER)`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (token_hash TEXT PRIMARY KEY, person_id TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS staff_attempts (key TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS staff_attempts_key ON staff_attempts (key, at)`,
  `CREATE TABLE IF NOT EXISTS staff_posts (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', author TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`
];
let staffReady = null;
class StaffError extends Error { constructor(status, message) { super(message); this.status = status; } }
const deny = (status, message) => { throw new StaffError(status, message); };
const staffJson = (status, data, cookie) => Response.json(data, {status, headers: {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',...(cookie ? {'Set-Cookie':cookie} : {})}});
const sessionCookie = (value, age) => `${STAFF_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2,'0')).join('');
const sha = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function staffBody(request) {
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) deny(415,'Expected JSON.');
  const reader = request.body?.getReader(); if (!reader) deny(400,'Missing request.');
  const chunks = []; let size = 0;
  while (true) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > MAX_BODY) { await reader.cancel(); deny(413,'That is too long to save.'); } chunks.push(value); }
  const bytes = new Uint8Array(size); let at = 0; for (const c of chunks) { bytes.set(c, at); at += c.byteLength; }
  let value; try { value = JSON.parse(new TextDecoder().decode(bytes)); } catch { deny(400,'Invalid request.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) deny(400,'Invalid request.');
  return value;
}
function field(v, key, max, label) {
  const value = String(v[key] ?? '').trim();
  if (label && !value) deny(400, `${label} is required.`);
  if (value.length > max) deny(400, `${label || key} is too long.`);
  return value;
}
function emailField(v) {
  const email = field(v,'email',254,'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) deny(400,'Enter a valid email address.');
  return email;
}
// The browser stretches the password (PBKDF2, 600,000 rounds) and sends only the result.
// The server salts and hashes that result again, so neither form is stored.
const proofField = (v, key = 'proof') => /^[0-9a-f]{64}$/.test(v[key] || '') ? v[key] : deny(400,'Enter your password.');
async function setPassword(db, id, proof) {
  const salt = randomToken();
  await db.batch([
    db.prepare('UPDATE staff_people SET salt=?, hash=?, invite_hash=NULL, invite_expires=NULL WHERE id=?').bind(salt, await sha(salt + proof), id),
    db.prepare('DELETE FROM staff_sessions WHERE person_id=?').bind(id)
  ]);
}
async function startSession(db, id) {
  const token = randomToken(), now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO staff_sessions (token_hash,person_id,expires) VALUES (?,?,?)').bind(await sha(token), id, now + SESSION_HOURS * 3600e3),
    db.prepare('UPDATE staff_people SET last_seen=? WHERE id=?').bind(now, id),
    db.prepare('DELETE FROM staff_sessions WHERE expires<?').bind(now)
  ]);
  return sessionCookie(token, SESSION_HOURS * 3600);
}
async function limit(db, request, name, email, perEmail, perAddress) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local', now = Date.now(), since = now - 15 * 60e3;
  const keys = [[await sha(`${name}|${ip}|${email}`), perEmail], [await sha(`${name}|${ip}`), perAddress], [await sha(`${name}|any|${email}`), perEmail * 8]];
  for (const [key, max] of keys) {
    const row = await db.prepare('SELECT COUNT(*) AS n FROM staff_attempts WHERE key=? AND at>?').bind(key, since).first();
    if (row.n >= max) deny(429,'Too many tries. Wait 15 minutes, then try again.');
  }
  await db.batch([...keys.map(([key]) => db.prepare('INSERT INTO staff_attempts (key,at) VALUES (?,?)').bind(key, now)), db.prepare('DELETE FROM staff_attempts WHERE at<?').bind(since)]);
  return () => db.batch([keys[0][0], keys[2][0]].map(key => db.prepare('DELETE FROM staff_attempts WHERE key=?').bind(key)));
}
async function newInvite(db, id) {
  const token = randomToken();
  await db.prepare('UPDATE staff_people SET invite_hash=?, invite_expires=? WHERE id=?').bind(await sha(token), Date.now() + INVITE_DAYS * 86400e3, id).run();
  return token;
}
const publicPerson = p => ({id:p.id,name:p.name,email:p.email,title:p.title,phone:p.phone,role:p.role});
async function handleStaff(request, env, url) {
  try {
    if (!STAFF_HOSTS.has(url.hostname)) deny(403,'The staff intranet only opens at jonesycoent.com/staff.');
    const db = env.STAFF_DB || env.CONTACT_DB;
    if (!db) deny(503,'The staff intranet is not connected to its database yet.');
    const path = url.pathname.slice('/api/staff/'.length), method = request.method;
    if (method !== 'GET' && method !== 'POST') deny(405,'Method not allowed.');
    if (method === 'POST' && request.headers.get('Origin') !== url.origin) deny(403,'Request blocked.');
    staffReady ||= db.batch(STAFF_TABLES.map(sql => db.prepare(sql)));
    try { await staffReady; } catch (e) { staffReady = null; throw e; }
    const owner = () => db.prepare("SELECT id FROM staff_people WHERE role='admin' AND hash IS NOT NULL LIMIT 1").first();
    const token = (request.headers.get('Cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(STAFF_COOKIE + '='))?.slice(STAFF_COOKIE.length + 1) || '';
    const me = /^[0-9a-f]{64}$/.test(token) ? await db.prepare('SELECT p.* FROM staff_sessions s JOIN staff_people p ON p.id=s.person_id WHERE s.token_hash=? AND s.expires>? AND p.active=1').bind(await sha(token), Date.now()).first() : null;

    // Open to anyone: checking status, signing in, first setup, and accepting an invitation.
    if (path === 'me' && method === 'GET') return staffJson(200, me ? {user:publicPerson(me)} : {user:null, setup:!(await owner()), setupKeySet:(env.STAFF_SETUP_KEY || '').length >= 20});
    if (method === 'POST' && path === 'logout') {
      if (token) await db.prepare('DELETE FROM staff_sessions WHERE token_hash=?').bind(await sha(token)).run();
      return staffJson(200, {ok:true}, sessionCookie('', 0));
    }
    if (method === 'POST' && path === 'login') {
      const v = await staffBody(request), email = emailField(v), proof = proofField(v);
      const clear = await limit(db, request, 'login', email, 6, 30);
      const p = await db.prepare('SELECT * FROM staff_people WHERE email=?').bind(email).first();
      const ok = sameText(await sha((p?.salt || 'none') + proof), p?.hash || '0'.repeat(64));
      if (!ok || !p.active) deny(401,'That email and password do not match.');
      await clear();
      return staffJson(200, {user:publicPerson(p)}, await startSession(db, p.id));
    }
    if (method === 'POST' && path === 'setup') {
      const v = await staffBody(request); await limit(db, request, 'setup', '', 6, 6);
      if ((env.STAFF_SETUP_KEY || '').length < 20) deny(503,'Add STAFF_SETUP_KEY in Cloudflare first. It must be at least 20 characters.');
      if (await owner()) deny(409,'The intranet is already set up. Sign in instead.');
      if (!sameText(await sha(String(v.key || '').trim()), await sha(env.STAFF_SETUP_KEY.trim()))) deny(403,'That setup key does not match.');
      const email = emailField(v), name = field(v,'name',100,'Name'), proof = proofField(v), id = crypto.randomUUID();
      await db.prepare("INSERT OR REPLACE INTO staff_people (id,email,name,title,role,created_at) VALUES (?,?,?,?,'admin',?)").bind(id, email, name, field(v,'title',100), Date.now()).run();
      await setPassword(db, id, proof);
      return staffJson(201, {ok:true}, await startSession(db, id));
    }
    if (method === 'POST' && (path === 'invite' || path === 'join')) {
      const v = await staffBody(request); await limit(db, request, 'join', '', 20, 20);
      const p = /^[0-9a-f]{64}$/.test(v.token || '') ? await db.prepare('SELECT * FROM staff_people WHERE invite_hash=? AND invite_expires>? AND active=1').bind(await sha(v.token), Date.now()).first() : null;
      if (!p) deny(410,'This link has expired or was already used. Ask your administrator for a new one.');
      if (path === 'invite') return staffJson(200, {name:p.name,email:p.email,reset:Boolean(p.hash)});
      await setPassword(db, p.id, proofField(v));
      return staffJson(200, {ok:true}, await startSession(db, p.id));
    }

    // Everything below needs a signed-in person.
    if (!me) deny(401,'Please sign in.');
    const admin = me.role === 'admin';
    if (method === 'GET' && path === 'content') {
      const posts = await db.prepare('SELECT id,kind,title,body,url,author,created_at,updated_at FROM staff_posts ORDER BY created_at DESC').all();
      const people = await db.prepare('SELECT * FROM staff_people ORDER BY name COLLATE NOCASE').all();
      return staffJson(200, {posts:posts.results, people:people.results.filter(p => admin || (p.active && p.hash)).map(p => ({...publicPerson(p), ...(admin ? {active:Boolean(p.active), joined:Boolean(p.hash), invited:Boolean(p.invite_hash && p.invite_expires > Date.now()), last_seen:p.last_seen} : {})}))});
    }
    if (method !== 'POST') deny(404,'Not found.');
    const v = await staffBody(request);
    if (path === 'account') {
      await db.prepare('UPDATE staff_people SET name=?, title=?, phone=? WHERE id=?').bind(field(v,'name',100,'Name'), field(v,'title',100), field(v,'phone',40), me.id).run();
      return staffJson(200, {ok:true});
    }
    if (path === 'password') {
      const clear = await limit(db, request, 'password', me.id, 6, 30), proof = proofField(v);
      if (!sameText(await sha(me.salt + proofField(v,'current')), me.hash)) deny(403,'Your current password is not right.');
      await clear(); await setPassword(db, me.id, proof);
      return staffJson(200, {ok:true}, await startSession(db, me.id));
    }
    if (!admin) deny(403,'Only an administrator can do that.');
    if (path === 'post') {
      const kind = ['news','guide','link'].includes(v.kind) ? v.kind : deny(400,'Unknown type.');
      const title = field(v,'title',160,'Title'), body = field(v,'body',30000, kind === 'link' ? '' : 'Text'), link = field(v,'url',1000, kind === 'link' ? 'Web address' : ''), now = Date.now();
      if (link) { let u; try { u = new URL(link); } catch { deny(400,'Enter a full web address that starts with https://'); } if (u.protocol !== 'https:') deny(400,'Enter a full web address that starts with https://'); }
      if (v.id) {
        const r = await db.prepare('UPDATE staff_posts SET title=?, body=?, url=?, updated_at=? WHERE id=? AND kind=?').bind(title, body, link, now, String(v.id), kind).run();
        if (!r.meta.changes) deny(404,'That item was already removed.');
        return staffJson(200, {id:v.id});
      }
      const id = crypto.randomUUID();
      await db.prepare('INSERT INTO staff_posts (id,kind,title,body,url,author,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(id, kind, title, body, link, me.name, now, now).run();
      return staffJson(201, {id});
    }
    if (path === 'post/delete') { await db.prepare('DELETE FROM staff_posts WHERE id=?').bind(String(v.id || '')).run(); return staffJson(200, {ok:true}); }
    if (path === 'person') {
      const email = emailField(v), id = crypto.randomUUID();
      if (await db.prepare('SELECT id FROM staff_people WHERE email=?').bind(email).first()) deny(409,'Someone with that email is already on the list.');
      await db.prepare('INSERT INTO staff_people (id,email,name,title,role,created_at) VALUES (?,?,?,?,?,?)').bind(id, email, field(v,'name',100,'Name'), field(v,'title',100), v.role === 'admin' ? 'admin' : 'staff', Date.now()).run();
      return staffJson(201, {id, token:await newInvite(db, id)});
    }
    const person = path.startsWith('person/') ? await db.prepare('SELECT * FROM staff_people WHERE id=?').bind(String(v.id || '')).first() || deny(404,'That person is not on the list.') : deny(404,'Not found.');
    if (path === 'person/invite') { if (!person.active) deny(409,'Turn access back on first.'); return staffJson(200, {token:await newInvite(db, person.id)}); }
    if (person.id === me.id) deny(409,'Another administrator has to change your own access.');
    if (path === 'person/access') {
      const on = v.active ? 1 : 0, role = v.role === 'admin' ? 'admin' : 'staff';
      await db.batch([
        db.prepare('UPDATE staff_people SET active=?, role=?, invite_hash=CASE WHEN ?=1 THEN invite_hash ELSE NULL END WHERE id=?').bind(on, role, on, person.id),
        ...(on ? [] : [db.prepare('DELETE FROM staff_sessions WHERE person_id=?').bind(person.id)])
      ]);
      return staffJson(200, {ok:true});
    }
    if (path === 'person/delete') { await db.batch([db.prepare('DELETE FROM staff_sessions WHERE person_id=?').bind(person.id), db.prepare('DELETE FROM staff_people WHERE id=?').bind(person.id)]); return staffJson(200, {ok:true}); }
    deny(404,'Not found.');
  } catch (e) {
    return staffJson(e instanceof StaffError ? e.status : 500, {error:e instanceof StaffError ? e.message : 'Something went wrong on our side. Try again in a minute.'});
  }
}

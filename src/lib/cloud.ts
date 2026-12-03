// Minimal Supabase client (plain fetch, no extra dependency).
// Anonymous sign-in: every install gets its own hidden account, no login screen.
const BASE = 'https://daibijmdwposphmqqgtw.supabase.co';
// Public (anon) key: safe to ship, all access is limited by row-level security.
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhaWJpam1kd3Bvc3BobXFxZ3R3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjA2NjIsImV4cCI6MjExMTgzNjY2Mn0.DYfTsx4UYv_m7RRa_PgpaucRCCJH4t6f8hJtjaelbxg';
const SESSION_KEY = 'fitness-recorder.cloud.v1';
const SYNCED_KEY = 'fitness-recorder.cloud-synced.v1';
// hCaptcha site key (public). Leave empty until CAPTCHA is switched on in Supabase (Auth > Attack Protection).
const CAPTCHA_SITE_KEY = 'db706990-6670-4994-9b16-0dac594ae282';
export const CONFIRM_URL = 'https://ghostyboy241.github.io/fitness-ios/confirmed.html';
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

declare global { interface Window { hcaptcha?: { render: (el: HTMLElement, o: object) => string; execute: (id: string, o: object) => Promise<{ response: string }> } } }
let captchaWidget: string | undefined;
async function captchaBody(): Promise<object> {
  if (!CAPTCHA_SITE_KEY) return {};
  try {
    if (!window.hcaptcha) await new Promise<void>((res, rej) => { const el = document.createElement('script'); el.src = 'https://js.hcaptcha.com/1/api.js?render=explicit'; el.async = true; el.onload = () => res(); el.onerror = () => rej(new Error('network')); document.head.appendChild(el); });
    if (captchaWidget === undefined) { const box = document.createElement('div'); document.body.appendChild(box); captchaWidget = window.hcaptcha!.render(box, { sitekey: CAPTCHA_SITE_KEY, size: 'invisible' }); }
    const { response } = await window.hcaptcha!.execute(captchaWidget, { async: true });
    return { gotrue_meta_security: { captcha_token: response } };
  } catch (e) { throw (e as Error).message === 'network' ? e : new Error('captcha'); }
}

type Session = { access_token: string; refresh_token: string; expires_at: number; uid: string };

const load = (): Session | null => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } };
const store = (s: Session) => { try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ } };
export const hasSession = () => load() !== null;

async function authCall(path: string, body: object): Promise<Session> {
  let r: Response;
  try { r = await fetch(`${BASE}/auth/v1/${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error('network'); }
  if (!r.ok) throw new Error('auth');
  const d = await r.json();
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at ?? Math.floor(Date.now() / 1000) + (d.expires_in ?? 3600), uid: d.user.id };
}

let pending: Promise<Session> | null = null;
export async function session(): Promise<Session> {
  const s = load();
  if (s && s.expires_at - 60 > Date.now() / 1000) return s;
  if (pending) return pending;
  pending = (async () => {
    try {
      if (s) {
        try { const n = await authCall('token?grant_type=refresh_token', { refresh_token: s.refresh_token }); store(n); return n; }
        catch (e) { if ((e as Error).message === 'network') throw e; }
      }
      const n = await authCall('signup', await captchaBody());
      store(n);
      return n;
    } finally { pending = null; }
  })();
  return pending;
}

async function call(path: string, init: RequestInit, extraHeaders: Record<string, string> = {}): Promise<Response> {
  const s = await session();
  let r: Response;
  try { r = await fetch(`${BASE}${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${s.access_token}`, ...extraHeaders } }); }
  catch { throw new Error('network'); }
  if (!r.ok) {
    let m = '';
    try { const j = await r.json(); m = j.message || j.msg || j.error_description || ''; } catch { /* ignore */ }
    throw new Error(m || 'request_failed');
  }
  return r;
}

export async function rpc<T = unknown>(name: string, args: object = {}): Promise<T> {
  const r = await call(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) }, { 'Content-Type': 'application/json' });
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function getMyProfile(): Promise<{ nickname: string | null; avatar_path: string | null } | null> {
  const s = await session();
  const r = await call(`/rest/v1/profiles?select=nickname,avatar_path&id=eq.${s.uid}`, { method: 'GET' });
  const rows = await r.json();
  return rows[0] ?? null;
}

export const avatarUrl = (path: string) => `${BASE}/storage/v1/object/public/avatars/${path}`;

async function toSquareJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('bad_image')); i.src = url; });
    const size = 512, side = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('bad_image'))), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}

export async function uploadAvatar(file: File): Promise<void> {
  if (!file.type.startsWith('image/')) throw new Error('bad_image');
  if (file.size > MAX_AVATAR_BYTES) throw new Error('too_big');
  const blob = await toSquareJpeg(file);
  const s = await session();
  const path = `${s.uid}/avatar.jpg`;
  await call(`/storage/v1/object/avatars/${path}`, { method: 'POST', body: blob }, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' });
  await rpc('set_avatar', { p_path: `${path}?v=${Date.now()}` });
}

const r2 = (v: number | null) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
/** Pushes the latest PSS / FFMI / fat % to the leaderboard; skips the call when nothing changed. */
export async function syncStats(pss: number | null, ffmi: number | null, fat: number | null): Promise<void> {
  const args = { p_pss: r2(pss), p_ffmi: r2(ffmi), p_fat: r2(fat) };
  const key = JSON.stringify(args);
  try { if (localStorage.getItem(SYNCED_KEY) === key) return; } catch { /* ignore */ }
  await rpc('sync_stats', args);
  try { localStorage.setItem(SYNCED_KEY, key); } catch { /* ignore */ }
}

export type Account = { email: string | null; pending: string | null; anonymous: boolean };
export async function getAccount(): Promise<Account> {
  const u = await (await call('/auth/v1/user', { method: 'GET' })).json();
  return { email: u.email || null, pending: u.new_email || null, anonymous: !!u.is_anonymous };
}
/** Links an email (anonymous account becomes permanent after the mail is confirmed) and/or sets a password. */
export async function updateAccount(body: { email?: string; password?: string }): Promise<void> {
  await call(`/auth/v1/user?redirect_to=${encodeURIComponent(CONFIRM_URL)}`, { method: 'PUT', body: JSON.stringify(body) }, { 'Content-Type': 'application/json' });
}
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const extra = await captchaBody();
  let r: Response;
  try { r = await fetch(`${BASE}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, ...extra }) }); }
  catch { throw new Error('network'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.msg || d.message || 'auth');
  store({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at ?? Math.floor(Date.now() / 1000) + (d.expires_in ?? 3600), uid: d.user.id });
  try { localStorage.removeItem(SYNCED_KEY); } catch { /* ignore */ }
}

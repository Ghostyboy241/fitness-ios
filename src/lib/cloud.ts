// Minimal Supabase client (plain fetch, no extra dependency).
// Anonymous sign-in: every install gets its own hidden account, no login screen.
const BASE = 'https://daibijmdwposphmqqgtw.supabase.co';
// Public (anon) key: safe to ship, all access is limited by row-level security.
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhaWJpam1kd3Bvc3BobXFxZ3R3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjA2NjIsImV4cCI6MjExMTgzNjY2Mn0.DYfTsx4UYv_m7RRa_PgpaucRCCJH4t6f8hJtjaelbxg';
const SESSION_KEY = 'fitness-recorder.cloud.v1';
const SYNCED_KEY = 'fitness-recorder.cloud-synced.v1';
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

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
      const n = await authCall('signup', {});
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
    try { m = (await r.json()).message || ''; } catch { /* ignore */ }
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
  const path = `${s.uid}/${Date.now()}.jpg`;
  await call(`/storage/v1/object/avatars/${path}`, { method: 'POST', body: blob }, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' });
  await rpc('set_avatar', { p_path: path });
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

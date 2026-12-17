// The pit wall: race control's cheats belong to whoever holds one private key, and only the public half is here.
// Reading this code tells you how the lock works, not how to open it. The host checks a signature made with
// the private key over the room and the player's own seat key, so a copied message only works for that seat.
// Its own tiny storage helper, so the host's room code can check signatures without loading any page art.
const keep = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } },
  drop: k => { try { localStorage.removeItem(k); } catch { /* nothing to drop */ } },
};

const PUBLIC = { kty: 'EC', crv: 'P-256', x: 'mgbf59uC9fqLrEOA3b1Pzo-3JY4hTl662XL34m3WgoI', y: '6al05KXqb6-K_RR6k3BYeKNA34i44wVNkaM4oiirJPo' };
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
const STORE = 'box-pitwall', PREFIX = 'BBB-PIT-';
const text = s => new TextEncoder().encode(s);
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

let pub = null;
const publicKey = () => (pub ||= crypto.subtle.importKey('jwk', PUBLIC, ALG, false, ['verify']));
const privateKey = d => crypto.subtle.importKey('jwk', { ...PUBLIC, d, ext: false }, ALG, false, ['sign']);

// True if the signature was made with the pit wall key. Anything malformed is simply a no.
export async function pitCheck(msg, sig) {
  try { return typeof sig === 'string' && sig.length < 200 && await crypto.subtle.verify(SIG, await publicKey(), unb64(sig), text(msg)); } catch { return false; }
}
async function signWith(d, msg) { return b64(await crypto.subtle.sign(SIG, await privateKey(d), text(msg))); }

export const hasPitKey = () => Boolean(keep.get(STORE));
// Sign for this device, or null when it has no key (everyone but you).
export async function pitSign(msg) {
  const d = keep.get(STORE);
  if (!d) return null;
  try { return await signWith(d, msg); } catch { return null; }
}
// Paste the key once on a device. Only a key that really matches the lock is kept.
export async function savePitKey(raw) {
  const d = String(raw).trim().replace(PREFIX, '');
  try {
    const probe = 'probe-' + Math.random();
    if (!await pitCheck(probe, await signWith(d, probe))) return false;
  } catch { return false; }
  keep.set(STORE, d);
  return true;
}
export const forgetPitKey = () => keep.drop(STORE);

// A fallback for friends who can't connect browser to browser (phones on mobile data, strict home
// or school routers): the same messages travel through a free public message relay over a secure
// web socket instead. Like the room itself, anyone who knows the room's link could read them.
// A Line behaves like the browser-to-browser connection the room already uses: open, send, close,
// and 'data' and 'close' events.
const LIB = ['https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js', 'https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js'];
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ROOT = 'box-box-box/v1/';
const text = new TextDecoder();

function load() {
  if (window.mqtt) return Promise.resolve();
  return LIB.reduce((chain, src) => chain.catch(() => new Promise((ok, no) => {
    const el = Object.assign(document.createElement('script'), { src, onload: ok, onerror: no });
    document.head.append(el);
  })), Promise.reject());
}

const read = buf => { try { return JSON.parse(text.decode(buf)); } catch { return null; } };

class Line {
  constructor(send, end) { this.open = true; this.fns = {}; this.out = send; this.end = end; }
  on(ev, fn) { (this.fns[ev] ||= []).push(fn); return this; }
  emit(ev, x) { for (const fn of this.fns[ev] || []) fn(x); }
  send(raw) { if (this.open) this.out(raw); }
  // We hang up: tell the other side, then report the close here.
  close() { if (!this.open) return; this.open = false; this.end(); this.emit('close'); }
  // The other side hung up, or the relay dropped.
  gone() { if (!this.open) return; this.open = false; this.emit('close'); }
}

// The host listens on every relay, so a friend can come in through whichever one they reach.
export function listen(room, accept) {
  const lines = new Map(), clients = [];
  let stopped = false;
  load().then(() => {
    if (stopped) return;
    for (const url of BROKERS) {
      const c = window.mqtt.connect(url, { reconnectPeriod: 4000, connectTimeout: 10000 });
      clients.push(c);
      c.on('error', () => {});
      c.on('connect', () => c.subscribe(ROOT + room + '/host'));
      c.on('message', (_, buf) => {
        const m = read(buf);
        if (!m || typeof m.g !== 'string' || m.g.length > 40) return;
        let line = lines.get(m.g);
        if (m.x) { line?.gone(); lines.delete(m.g); return; }
        if (typeof m.d !== 'string') return;
        if (!line?.open) {
          const to = ROOT + room + '/g/' + m.g;
          line = new Line(raw => c.publish(to, JSON.stringify({ d: raw })), () => c.publish(to, '{"x":1}'));
          lines.set(m.g, line);
          accept(line);
        }
        line.emit('data', m.d);
      });
    }
  }).catch(() => {});
  return {
    stop() {
      stopped = true;
      for (const l of lines.values()) l.close();
      setTimeout(() => { for (const c of clients) c.end(); }, 300);
    },
  };
}

// A friend tries every relay at once and keeps the first that answers. Resolves to a Line, or null.
export async function dial(room, ms = 9000) {
  try { await load(); } catch { return null; }
  const g = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const host = ROOT + room + '/host';
  return new Promise(done => {
    const clients = BROKERS.map(url => window.mqtt.connect(url, { reconnectPeriod: 0, connectTimeout: ms }));
    let won = null;
    const timer = setTimeout(() => { if (!won) { clients.forEach(c => c.end(true)); done(null); } }, ms);
    for (const c of clients) {
      c.on('error', () => {});
      c.on('connect', () => {
        if (won) { c.end(true); return; }
        won = c;
        for (const o of clients) if (o !== c) o.end(true);
        const line = new Line(raw => c.publish(host, JSON.stringify({ g, d: raw })), () => { c.publish(host, JSON.stringify({ g, x: 1 })); setTimeout(() => c.end(), 300); });
        c.on('message', (_, buf) => {
          const m = read(buf);
          if (!m) return;
          if (m.x) { line.gone(); c.end(true); } else if (typeof m.d === 'string') line.emit('data', m.d);
        });
        c.on('close', () => line.gone());
        c.subscribe(ROOT + room + '/g/' + g, () => { clearTimeout(timer); done(line); });
      });
    }
  });
}

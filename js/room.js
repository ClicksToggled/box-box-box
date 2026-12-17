// Connects everyone who opens the same link, browser to browser.
// One browser hosts: it runs the rules and sends the state to the others.
// If the host disappears, the next player takes over with the last state they saw.
import { newGame, addPlayer, act, endAuction, say, pl, cur, makeAdmin, isAdmin, rouletteTimeUp, voteTimeUp } from './engine.js';
import { autoMove } from './bot.js';
import { PACE } from './board.js';
import { listen, dial } from './relay.js';
import { pitCheck } from './pitwall.js';

const CDN = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js', 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'];
const PING = 3000, LOST = 12000, AWAY_GRACE = 15000;

export const BID_TIME = 9000;
// No time limit on a roulette bet; the spin's animation and result take about seven and a half seconds.
export const BET_TIME = 60000, SPIN_TIME = 8500, VOTE_TIME = 30000;
export const BJ_TIME = 30000, BJ_SHOW = 3200;

// Seats are public; the key that claims one is not. Only its hash is shared.
export function hash(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const ch of str) {
    const c = ch.codePointAt(0);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36) + (a >>> 0).toString(36);
}

const cleanName = n => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Rookie';

function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return CDN.reduce((chain, src) => chain.catch(() => new Promise((ok, no) => {
    const el = Object.assign(document.createElement('script'), { src, onload: ok, onerror: no });
    document.head.append(el);
  })), Promise.reject());
}

export class Room {
  // on: { state(s), me(id), status(kind), error(text) }
  constructor({ id, key, name, color, solo, saved, hostFirst, on, admin = false }) {
    Object.assign(this, { id, key, name: cleanName(name), color, solo, on, admin });
    this.state = saved || null;
    this.role = null;
    this.me = null;
    this.conns = new Map();
    this.memo = {};
    this.awaySince = {};
    this.closed = false;
    this.beat = setInterval(() => this.heartbeat(), PING);
    if (solo) this.becomeHost();
    else this.connect(hostFirst, 0);
  }

  async connect(hostFirst, hostDelay) {
    const hostAfter = Date.now() + hostDelay;
    this.on.status('connecting');
    try { await loadPeer(); } catch { this.on.status('blocked'); return; }
    let host = hostFirst;
    while (!this.closed && !this.role) {
      if (host && Date.now() >= hostAfter) await this.tryHost();
      else {
        // The host is there but we can't reach them directly: go through the relay instead.
        const why = await this.tryGuest();
        if (why !== 'nohost' && !this.role && !this.closed) await this.tryRelay();
      }
      host = !host;
      if (!this.role && !this.closed) await new Promise(r => setTimeout(r, 900));
    }
  }

  tryHost() {
    return new Promise(done => {
      const peer = new window.Peer(this.id);
      const fail = () => { if (this.role !== 'host' || this.peer !== peer) peer.destroy(); done(); };
      const timer = setTimeout(fail, 8000);
      peer.on('open', () => {
        clearTimeout(timer);
        if (this.role) return;
        if (this.closed) { peer.destroy(); return; }
        this.peer = peer;
        this.becomeHost();
        done();
      });
      peer.on('connection', c => this.accept(c));
      // Existing connections survive losing the matchmaking server, so just rejoin it.
      peer.on('disconnected', () => { if (!this.closed && this.peer === peer) setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000); });
      peer.on('error', () => { if (this.peer !== peer) { clearTimeout(timer); fail(); } });
    });
  }

  tryGuest() {
    return new Promise(done => {
      const peer = new window.Peer();
      let settled = false;
      const fail = why => { if (settled) return; settled = true; clearTimeout(timer); peer.destroy(); done(why); };
      const timer = setTimeout(() => fail('stuck'), 6500);
      peer.on('error', e => fail(e?.type === 'peer-unavailable' ? 'nohost' : 'error'));
      peer.on('open', () => {
        const c = peer.connect(this.id, { reliable: true });
        c.on('open', () => c.send(this.hello()));
        c.on('data', raw => {
          if (!settled) {
            settled = true; clearTimeout(timer);
            this.role = 'guest'; this.peer = peer; this.hostConn = c;
            this.on.status('online');
            done();
          }
          this.fromHost(raw);
        });
        c.on('close', () => { if (!settled) fail('stuck'); else if (this.hostConn === c) this.lostHost(); });
      });
    });
  }

  hello() {
    return JSON.stringify({ t: 'hello', key: this.key, name: this.name, color: this.color, ...(this.admin ? { rc: this.admin } : {}) });
  }

  fromHost(raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    this.heard = Date.now();
    if (m.t === 'state') { this.state = m.s; if (this.me !== m.you) { this.me = m.you; this.on.me(m.you); } this.on.state(m.s); }
    if (m.t === 'err') this.on.error(m.m);
    if (m.t === 'prank') this.on.prank?.(m.p ?? m.k, m.from);
    if (m.t === 'seen') this.on.seen?.(m);
    if (m.t === 'dm') this.on.dm?.(m);
    if (m.t === 'bye') this.lostHost();
  }

  async tryRelay() {
    const line = await dial(this.id);
    if (!line) return;
    if (this.closed || this.role) { line.close(); return; }
    await new Promise(done => {
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; line.close(); done(); } }, 8000);
      line.on('data', raw => {
        if (!settled) {
          settled = true; clearTimeout(timer);
          if (this.closed || this.role) { line.close(); done(); return; }
          this.role = 'guest'; this.hostConn = line;
          this.on.status('online');
          done();
        }
        if (this.hostConn === line) this.fromHost(raw);
      });
      line.on('close', () => { if (!settled) { settled = true; clearTimeout(timer); done(); } else if (this.hostConn === line) this.lostHost(); });
      line.send(this.hello());
    });
  }

  lostHost() {
    if (this.role !== 'guest' || this.closed) return;
    const hc = this.hostConn;
    this.role = null; this.hostConn = null;
    if (hc && !this.peer) hc.close();
    this.peer?.destroy(); this.peer = null;
    const s = this.state;
    const heirs = s.players.filter(p => !p.bot && !p.away && p.id !== s.hostId).map(p => p.id);
    const rank = heirs.indexOf(this.me);
    // Give a refreshing host a moment to come back before the next player steps in.
    this.connect(false, 7000 + (rank < 0 ? 60000 : rank * 8000));
  }

  heartbeat() {
    const now = Date.now();
    if (this.role === 'guest') {
      if (this.hostConn.open) this.hostConn.send('{"t":"ping"}');
      if (now - this.heard > LOST) this.lostHost();
    } else if (this.role === 'host') {
      for (const [c, info] of this.conns) {
        if (now - info.heard > LOST) { this.drop(c); c.close(); }
        else if (c.open) c.send('{"t":"ping"}');
      }
    }
  }

  // ---- Hosting ----

  becomeHost() {
    this.role = 'host';
    const s = (this.state ||= newGame());
    const seat = this.seat(s, hash(this.key), this.name, this.color);
    if (this.admin) makeAdmin(s, seat?.id);
    const former = s.hostId;
    if (seat) s.hostId = seat.id;
    for (const p of s.players) if (!p.bot && p !== seat) this.setAway(p, true);
    if (s.phase === 'lobby') s.players = s.players.filter(p => !p.away);
    if (former && seat && former !== seat.id) say(s, 'info', 'is now hosting the game.', seat.id);
    this.me = seat?.id ?? null;
    this.on.me(this.me);
    this.on.status(this.solo ? 'solo' : 'online');
    // Friends who can't reach us directly come in through the relay.
    if (!this.solo && !this.hub) this.hub = listen(this.id, c => this.accept(c));
    s.fx = [];
    this.publish();
  }

  seat(s, auth, name, color) {
    let p = s.players.find(q => q.auth === auth);
    if (!p) {
      // A friend back on a new device or tab reclaims their empty seat by name.
      p = s.players.find(q => q.away && q.name.toLowerCase() === name.toLowerCase());
      if (p) p.auth = auth;
    }
    if (p) { this.setAway(p, false); return p; }
    const base = name;
    for (let n = 2; s.players.some(q => q.name === name); n++) name = `${base.slice(0, 12)} ${n}`;
    return addPlayer(s, { name, color, auth });
  }

  setAway(p, away) {
    if (p.away === away) return;
    p.away = away;
    if (away) this.awaySince[p.id] = Date.now();
  }

  accept(c) {
    c.on('data', raw => {
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      const info = this.conns.get(c);
      if (info) info.heard = Date.now();
      if (m.t === 'hello' && !info && typeof m.key === 'string') {
        const s = this.state, before = s.players.length;
        const p = this.seat(s, hash(m.key), cleanName(m.name), m.color);
        // Race control only for a seat whose hello carries a pit wall signature for this room and this seat.
        if (p && typeof m.rc === 'string') pitCheck(`${this.id}|${m.key}`, m.rc).then(ok => {
          if (ok && this.state && pl(this.state, p.id) && !isAdmin(this.state, p.id)) { makeAdmin(this.state, p.id); this.state.fx = []; this.publish(); }
        });
        for (const [old, i] of this.conns) if (p && i.id === p.id) { this.conns.delete(old); old.close(); }
        this.conns.set(c, { id: p?.id ?? null, heard: Date.now() });
        s.fx = s.players.length > before ? [{ t: 'join' }] : [];
        if (p && s.phase !== 'lobby') say(s, 'info', 'is back in the race.', p.id);
        this.publish();
      } else if (info && m.t === 'act') this.handle(info.id, m.a, c);
      else if (info && m.t === 'prank') this.relay(info.id, m.to, m.p ?? m.k);
      else if (info && m.t === 'dm') this.deliver(info.id, m.to, m.m);
    });
    c.on('close', () => this.drop(c));
  }

  drop(c) {
    const info = this.conns.get(c);
    if (!info) return;
    this.conns.delete(c);
    const s = this.state, p = pl(s, info.id);
    if (!p) return;
    if (s.phase === 'lobby') s.players = s.players.filter(q => q !== p);
    else { this.setAway(p, true); say(s, 'info', 'lost connection. Their car drives itself until they return.', p.id); }
    s.fx = [];
    this.publish();
  }

  handle(id, a, conn) {
    const s = this.state;
    if (a?.t === 'chat') {
      const text = String(a.m ?? '').trim().slice(0, 200);
      if (!text || !pl(s, id)) return;
      // Saying "gamble" in chat calls the casino vote too, for phones with no keyboard shortcut.
      if (/^gamble[.!]*$/i.test(text) && s.phase === 'play') { this.handle(id, { t: 'gamble' }, conn); return; }
      if (/^black ?jack[.!]*$/i.test(text) && s.phase === 'play') { this.handle(id, { t: 'bjCash' }, conn); return; }
      s.fx = [{ t: 'chat' }];
      say(s, 'chat', text, id);
    } else {
      // The host's clock decides the five-minute wait, never the sender's.
      if (a?.t === 'gamble') a = { t: 'gamble', now: Date.now() };
      if (a?.t === 'bjCash') a = { t: 'bjCash', now: Date.now() };
      const e = act(s, id, a);
      if (e) { conn ? conn.send(JSON.stringify({ t: 'err', m: e })) : this.on.error(e); return; }
    }
    this.publish();
  }

  publish() {
    const s = this.state;
    this.tick();
    s.seq++;
    for (const [c, info] of this.conns) {
      if (info.id && !pl(s, info.id)) info.id = null;
      if (c.open) c.send(JSON.stringify({ t: 'state', s, you: info.id }));
    }
    this.on.state(structuredClone(s));
    this.schedule();
  }

  // The turn clock. It waits during auctions. When it runs out, the car drives itself for the rest of the turn.
  tick() {
    const s = this.state, now = Date.now(), total = (s.settings.timer || 0) * 1000;
    clearTimeout(this.bell);
    if (s.phase !== 'play' || !total) { s.clock = null; this.turnKey = null; return; }
    const key = `${s.round}:${s.turn}:${s.doubles}`;
    if (key !== this.turnKey) { this.turnKey = key; this.deadline = now + total; this.paused = 0; }
    if (s.auction || s.watching || s.roulette || s.vote || s.bj) this.paused ||= now;
    else if (this.paused) { this.deadline += now - this.paused; this.paused = 0; }
    const left = Math.max(0, this.deadline - (this.paused || now));
    s.clock = { left, total };
    if (left && !this.paused) this.bell = setTimeout(() => {
      const p = cur(s);
      s.fx = [];
      if (!p.bot && !p.away) say(s, 'info', 'runs out of time, so the car drives itself.', p.id);
      this.publish();
    }, left + 50);
  }

  drivesItself(p) {
    const s = this.state, late = s.clock?.left === 0 && !s.auction;
    return p.bot || p.away || (late && (p === cur(s) || s.debts[0]?.from === p.id));
  }

  schedule() {
    const s = this.state;
    clearTimeout(this.auto);
    const lot = s.auction ? `${s.round}:${s.turn}:${s.auction.tile}:${s.auction.n}` : null;
    if (lot !== this.lot) {
      this.lot = lot;
      clearTimeout(this.gavel);
      if (lot) this.gavel = setTimeout(() => { s.fx = []; endAuction(s); this.publish(); }, BID_TIME);
    }
    // The roulette: a minute to bet, then the host settles the spin once every screen has shown it.
    const wheel = s.roulette ? `${s.roulette.k}:${s.roulette.step}:${!!pl(s, s.roulette.by)?.away}` : null;
    if (wheel !== this.wheel) {
      this.wheel = wheel;
      clearTimeout(this.croupier);
      // No time limit on a bet; only a player who has left gives up their turn at the table.
      if (s.roulette?.step === 'bet') { if (pl(s, s.roulette.by)?.away) this.croupier = setTimeout(() => { rouletteTimeUp(s); this.publish(); }, 3000); }
      else if (s.roulette) this.croupier = setTimeout(() => { if (s.roulette?.step === 'spin') this.handle(s.roulette.by, { t: 'rlEnd' }); }, SPIN_TIME + (s.roulette.mode === 'casino' ? 3500 : 0));
    }
    // The casino vote: thirty seconds, then whoever hasn't voted counts as a no.
    const ballot = s.vote?.k ?? null;
    if (ballot !== this.ballot) {
      this.ballot = ballot;
      clearTimeout(this.teller);
      if (s.vote) this.teller = setTimeout(() => { voteTimeUp(s); this.publish(); }, VOTE_TIME);
    }
    // Blackjack: no time limit to decide; a player who has left stands after three seconds. A finished hand
    // stays on the table long enough for everyone to see the dealer's cards.
    const hand = s.bj ? `${s.bj.k}:${s.bj.hand ?? 1}:${s.bj.step}:${s.bj.me.length}:${!!pl(s, s.bj.id)?.away}` : null;
    if (hand !== this.hand) {
      this.hand = hand;
      clearTimeout(this.dealer);
      if (s.bj) {
        // A cash table closes by itself after a lost hand, or when a winner (or someone choosing a bet) sits idle.
        const b = s.bj, shown = BJ_SHOW + 400 * (b.me.length + b.dealer.length);
        const away = pl(s, b.id)?.away;
        const wait = b.step === 'done' && (b.mode !== 'cash' || b.result === 'lose') ? shown
          : away ? 3000 + (b.step === 'done' ? shown : 0) : null;
        const move = b.step === 'play' ? 'bjStand' : 'bjEnd';
        if (wait !== null) this.dealer = setTimeout(() => { if (s.bj?.k === b.k && s.bj.step === b.step) this.handle(b.id, { t: move }); }, wait);
      }
    }
    const next = autoMove(s, p => this.drivesItself(p), { ...this.memo });
    if (!next) return;
    // Wait for the animation of the last move, then pause like a person would.
    const walk = s.fx.reduce((ms, f) => ms + (f.t === 'roll' ? PACE.roll + PACE.result : f.t === 'move' ? PACE.walk(f.steps) + 150 : ['fly', 'card', 'start'].includes(f.t) ? PACE[f.t] : 0), 0);
    let wait = walk + (s.auction ? 700 + Math.random() * 1300 : 900);
    if (next.p.away && !s.auction) wait = Math.max(wait, (this.awaySince[next.p.id] ?? 0) + AWAY_GRACE - Date.now());
    this.auto = setTimeout(() => {
      const m = autoMove(s, p => this.drivesItself(p), this.memo);
      if (m) this.handle(m.p.id, m.a);
    }, wait);
  }

  // Pranks skip the game state: the host passes each one straight to its target.
  // p is the prank (or a report that one was closed); the target learns who sent it, so it can report back.
  relay(from, to, p) {
    const kind = typeof p === 'string' ? p : p?.k;
    if (typeof kind !== 'string' || JSON.stringify(p).length > 300) return;
    if (from !== this.me && (to === 'all' || to === this.me)) this.on.prank?.(p, from);
    const m = JSON.stringify({ t: 'prank', p, from });
    for (const [c, info] of this.conns) if (c.open && info.id !== from && (to === 'all' || info.id === to)) c.send(m);
    if (kind !== 'done') this.tell({ t: 'seen', from, to, k: kind });
  }

  // Race control activity goes to the full admins (six spaces), never back to whoever did it.
  tell(note) {
    const s = this.state;
    if (!s) return;
    const m = JSON.stringify(note);
    for (const [c, info] of this.conns) if (c.open && info.id !== note.from && isAdmin(s, info.id)) c.send(m);
    if (this.me !== note.from && isAdmin(s, this.me)) this.on.seen?.(note);
  }

  // A direct message skips the shared game state: only the sender and the recipient are sent it.
  deliver(from, to, text) {
    const s = this.state, body = String(text ?? '').trim().slice(0, 200);
    if (!s || !body || from === to || !pl(s, from) || !pl(s, to)) return;
    const dm = { t: 'dm', from, to, m: body, at: Date.now() };
    const m = JSON.stringify(dm);
    for (const [c, info] of this.conns) if (c.open && (info.id === from || info.id === to)) c.send(m);
    if (this.me === from || this.me === to) this.on.dm?.(dm);
  }

  dm(to, text) {
    if (this.role === 'host') this.deliver(this.me, to, text);
    else if (this.role === 'guest') this.hostConn.send(JSON.stringify({ t: 'dm', to, m: text }));
  }

  // ---- Shared ----

  prank(to, p) {
    if (this.role === 'host') this.relay(this.me, to, p);
    else if (this.role === 'guest') this.hostConn.send(JSON.stringify({ t: 'prank', to, p }));
  }

  send(a) {
    if (this.role === 'host') this.handle(this.me, a);
    else if (this.role === 'guest') this.hostConn.send(JSON.stringify({ t: 'act', a }));
    else this.on.error('Reconnecting. Try again in a moment.');
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.beat); clearTimeout(this.auto); clearTimeout(this.gavel); clearTimeout(this.bell); clearTimeout(this.croupier); clearTimeout(this.teller);
    for (const c of this.conns.keys()) if (c.open) c.send('{"t":"bye"}');
    this.peer?.destroy();
    this.hub?.stop();
  }
}

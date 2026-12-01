// Shared by the teacher screen (host.html) and the phones (index.html):
// encrypted messages over several public MQTT relays at once, so one relay going down doesn't stop a game.
const RELAYS = [
  { url: "wss://public.cloud.shiftr.io/mqtt", user: "public", pass: "public" }, // port 443; "public" is shiftr.io's open login
  { url: "wss://broker.emqx.io:8084/mqtt" },
  { url: "wss://broker.hivemq.com:8884/mqtt" },
  { url: "wss://test.mosquitto.org:8081/mqtt" },
];
const enc = new TextEncoder(), dec = new TextDecoder();
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const rid = (n = 10) => { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(""); };
export const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
export const AVATARS = ["🍉","🍋","🌶️","🥑","🍊","🫒","🍅","🍆","🥕","🧄","🥙","🧆","🍇","🍓","🥒","🌽","🥯","🍌","🍑","🍍"];
export function shuffle(list, rand = Math.random) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

// ---- minimal MQTT 3.1.1 client (QoS 0) ----
const mstr = s => { const b = typeof s === "string" ? enc.encode(s) : s; return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, body) { const out = [type]; let n = body.length; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; out.push(d); } while (n); const p = new Uint8Array(out.length + body.length); p.set(out); p.set(body, out.length); return p; }
class Relay {
  constructor(conf, topic, onMessage, onStatus) { Object.assign(this, { conf, topic, onMessage, onStatus, ready: false, tries: 0, closed: false }); this.open(); }
  open() {
    if (this.closed) return;
    clearTimeout(this.timer);
    let ws; try { ws = new WebSocket(this.conf.url, "mqtt"); } catch { return this.retry(); }
    this.ws = ws; ws.binaryType = "arraybuffer"; this.buf = new Uint8Array(0); this.heard = Date.now();
    const stuck = setTimeout(() => { if (!this.ready || this.ws !== ws) ws.close(); }, 10000);
    ws.onopen = () => {
      const { user, pass } = this.conf;
      ws.send(packet(0x10, [...mstr("MQTT"), 4, 2 | (user ? 0xC0 : 0), 0, 30, ...mstr("shuk" + rid(12)), ...(user ? [...mstr(user), ...mstr(pass)] : [])]));
    };
    ws.onmessage = e => {
      this.heard = Date.now();
      const add = new Uint8Array(e.data), all = new Uint8Array(this.buf.length + add.length); all.set(this.buf); all.set(add, this.buf.length); this.buf = all;
      for (;;) {
        const b = this.buf; if (b.length < 2) return;
        let len = 0, mul = 1, i = 1, d; do { if (i >= b.length) return; d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
        if (b.length < i + len) return;
        const type = b[0] >> 4, qos = (b[0] >> 1) & 3, body = b.slice(i, i + len); this.buf = b.slice(i + len);
        if (type === 2) { if (body[1] !== 0) return ws.close(); ws.send(packet(0x82, [0, 1, ...mstr(this.topic), 0])); }
        else if (type === 9) { this.ready = true; this.tries = 0; clearTimeout(stuck); this.onStatus(); }
        else if (type === 3) { const tl = (body[0] << 8) | body[1]; this.onMessage(body.slice(2 + tl + (qos ? 2 : 0))); }
      }
    };
    ws.onclose = () => { clearTimeout(stuck); if (this.ws !== ws) return; this.ready = false; this.onStatus(); this.retry(); };
    ws.onerror = () => {};
    clearInterval(this.ping);
    this.ping = setInterval(() => { if (!this.ready) return; if (Date.now() - this.heard > 45000) return ws.close(); if (ws.readyState === 1) ws.send(new Uint8Array([0xC0, 0])); }, 15000);
  }
  retry() { if (this.closed) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.open(), Math.min(8000, 800 * 2 ** this.tries++) + Math.random() * 500); }
  publish(topic, payload) { if (this.ready && this.ws.readyState === 1) { this.ws.send(packet(0x30, [...mstr(topic), ...payload])); return true; } return false; }
  wake() { if (!this.ready && (!this.ws || this.ws.readyState > 1)) { this.tries = 0; this.open(); } }
  close() {
    this.closed = true; this.onStatus = this.onMessage = () => {}; // a closed room must not change the status of a newer one
    clearInterval(this.ping); clearTimeout(this.timer);
    if (this.ready && this.ws.readyState === 1) this.ws.send(new Uint8Array([0xE0, 0]));
    this.ready = false; this.ws?.close();
  }
}

// ---- a game room: everything is encrypted with a key made from the 6-letter game code ----
export class Room {
  // role "h" = teacher, "p" = phone. Teachers hear phones and phones hear the teacher.
  static async open(code, role, onMessage, onStatus = () => {}) {
    const r = new Room(); r.role = role; r.other = role === "h" ? "p" : "h"; r.seen = new Set();
    const base = await crypto.subtle.importKey("raw", enc.encode("shuk:" + code), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("shuk-ivrit-v1"), iterations: 150000 }, base, 512));
    r.topic = "shukivrit/" + [...bits.slice(0, 16)].map(x => x.toString(16).padStart(2, "0")).join("") + "/";
    r.key = await crypto.subtle.importKey("raw", bits.slice(32), "AES-GCM", false, ["encrypt", "decrypt"]);
    r.relays = RELAYS.map(c => new Relay(c, r.topic + r.other, p => r.receive(p, onMessage), () => onStatus(r.online())));
    return r;
  }
  online() { return this.relays ? this.relays.filter(x => x.ready).length : 0; }
  async receive(payload, cb) {
    if (payload.length < 29 || payload.length > 60000) return;
    try {
      const txt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: payload.slice(0, 12), additionalData: enc.encode(this.other) }, this.key, payload.slice(12));
      const m = JSON.parse(dec.decode(txt));
      if (this.seen.has(m._)) return; this.seen.add(m._);
      if (this.seen.size > 3000) this.seen = new Set([...this.seen].slice(-1000));
      cb(m);
    } catch { /* not ours */ }
  }
  async send(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(this.role) }, this.key, enc.encode(JSON.stringify({ ...obj, _: rid(10) }))));
    const p = new Uint8Array(12 + ct.length); p.set(iv); p.set(ct, 12);
    return this.relays.map(x => x.publish(this.topic + this.role, p)).filter(Boolean).length;
  }
  wake() { this.relays.forEach(x => x.wake()); }
  close() { this.relays.forEach(x => x.close()); }
}

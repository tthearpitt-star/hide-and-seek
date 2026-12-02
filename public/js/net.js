// WebSocket client: auto-reconnect with the same session, server clock sync.

export class Net {
  constructor({ onMessage, onStatus }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.ws = null;
    this.status = 'idle';        // idle | connecting | open | reconnecting | dead
    this.sid = sessionStorage.getItem('hs_sid') || null;
    this.profile = null;
    this.retry = 0;
    this.retryTimer = null;
    this.pingTimer = null;
    this.samples = [];
    this.offset = 0;             // serverTime - localTime
    this.rtt = 0;
    this.stopped = false;
    this.lastMsgAt = 0;

    const wake = () => { if (!this.stopped && this.status !== 'open' && this.status !== 'connecting') this.connectNow(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); this.checkStale(); } });
    window.addEventListener('online', wake);
    window.addEventListener('pageshow', wake);
  }

  url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  start(profile) {
    this.profile = profile;
    this.stopped = false;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    this.connectNow();
  }

  setStatus(s, info) { this.status = s; this.onStatus?.(s, info); }

  connectNow() {
    clearTimeout(this.retryTimer);
    if (this.ws) { try { this.ws.onclose = null; this.ws.close(); } catch {} }
    this.setStatus(this.retry ? 'reconnecting' : 'connecting', { attempt: this.retry });
    let ws;
    try { ws = new WebSocket(this.url()); } catch { this.scheduleReconnect(); return; }
    this.ws = ws;
    const openTimeout = setTimeout(() => { if (ws.readyState !== 1) { try { ws.close(); } catch {} } }, 8000);
    ws.onopen = () => {
      clearTimeout(openTimeout);
      this.retry = 0;
      this.lastMsgAt = performance.now();
      this.send({ t: 'hello', sid: this.sid, name: this.profile?.name, avatar: this.profile?.avatar });
      this.samples = [];
      this.ping();
      clearInterval(this.pingTimer);
      let n = 0;
      this.pingTimer = setInterval(() => { this.ping(); this.checkStale(); if (++n === 6) { clearInterval(this.pingTimer); this.pingTimer = setInterval(() => { this.ping(); this.checkStale(); }, 2000); } }, 500);
    };
    ws.onmessage = ev => {
      this.lastMsgAt = performance.now();
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'pong') return this.onPong(m);
      if (m.t === 'welcome') {
        this.sid = m.sid;
        sessionStorage.setItem('hs_sid', m.sid);
        this.addSample(m.now, 9999);
        this.setStatus('open');
      }
      if (m.t === 'kicked') { this.stopped = true; }
      this.onMessage(m);
    };
    ws.onclose = () => {
      clearTimeout(openTimeout);
      clearInterval(this.pingTimer);
      if (this.ws !== ws) return;
      if (this.stopped) { this.setStatus('dead'); return; }
      this.scheduleReconnect();
    };
    ws.onerror = () => {};
  }

  // A socket can look open while the phone's network is gone: if we hear nothing for a while, reconnect.
  checkStale() {
    if (this.status === 'open' && performance.now() - this.lastMsgAt > 6000) {
      try { this.ws.close(); } catch {}
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    clearTimeout(this.retryTimer);
    this.retry++;
    const delay = Math.min(4000, 300 * Math.pow(1.7, this.retry - 1)) + Math.random() * 200;
    this.setStatus('reconnecting', { attempt: this.retry, delay });
    this.retryTimer = setTimeout(() => this.connectNow(), delay);
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(obj)); return true; }
    return false;
  }

  get open() { return this.ws && this.ws.readyState === 1 && this.status === 'open'; }

  ping() { this.send({ t: 'ping', c: performance.now() }); }

  onPong(m) {
    const t = performance.now();
    const rtt = t - m.c;
    this.rtt = rtt;
    this.addSample(m.s + rtt / 2, rtt);
  }

  addSample(serverTime, rtt) {
    const offset = serverTime - Date.now();
    this.samples.push({ offset, rtt });
    if (this.samples.length > 12) this.samples.shift();
    // trust the lowest-latency samples most
    const best = [...this.samples].sort((a, b) => a.rtt - b.rtt).slice(0, 3);
    this.offset = best.reduce((s, x) => s + x.offset, 0) / best.length;
  }

  serverNow() { return Date.now() + this.offset; }

  forget() { this.sid = null; sessionStorage.removeItem('hs_sid'); }
}

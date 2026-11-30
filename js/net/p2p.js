// OVERDRIVE — Online amistoso P2P (WebRTC DataChannel, sem servidor de jogo).
// Sinalização manual por código de convite: o anfitrião gera um código, o convidado cola e devolve um código de
// resposta, o anfitrião cola a resposta. Topologia em estrela: o anfitrião repassa as mensagens entre convidados.
// STUN público só para descobrir o endereço; sem TURN, algumas redes (NAT simétrico/4G) podem não conectar.
// Mensagens (JSON):
//   hello {name, car, cfg}            convidado → anfitrião ao abrir o canal
//   lobby {players, track, laps, variant}   anfitrião → todos
//   start {players, track, laps, variant}   anfitrião → todos (cada um inicia a corrida)
//   st    {pid, p, q, v, rpm, thr, gear, lap} estado do carro, ~15 Hz (repassado pelo anfitrião)
//   fin   {pid, time}                  chegada (repassada)
//   bye   {pid}                        saiu
// Rally Chaos online (js/chaos/net.js): cstart, cs, ctp (anfitrião → todos) e cst (convidado → anfitrião)
const PREFIX = 'ovrd-v1-';
let peerJsP = null;
function loadPeerJs() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  return (peerJsP ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = new URL('../vendor/peerjs/peerjs.min.js', import.meta.url).href;
    s.onload = () => res(globalThis.Peer); s.onerror = () => { peerJsP = null; rej(new Error('Falha ao carregar o módulo de rede')); };
    document.head.appendChild(s);
  }));
}
const netMsg = (e) => ({ network: 'Sem conexão com o servidor de salas (sem internet?)', 'server-error': 'Servidor de salas fora do ar, tente de novo ou use o código longo', 'socket-error': 'Sem conexão com o servidor de salas', 'browser-incompatible': 'Este aparelho não suporta conexão direta (atualize o Android System WebView)' }[e?.type] || e?.message || 'Erro de rede');
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ROOM_CHARS[b % ROOM_CHARS.length]).join('');
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

async function pack(obj) {
  const json = JSON.stringify(obj);
  const plain = () => 'J' + btoa(unescape(encodeURIComponent(json)));
  if (typeof CompressionStream === 'undefined') return plain();
  try {
  const cs = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(cs).arrayBuffer());
  let s = ''; for (const b of buf) s += String.fromCharCode(b);
  return 'Z' + btoa(s);
  } catch { return plain(); } // WebView antigo sem 'deflate-raw'
}
async function unpack(code) {
  code = (code || '').trim().replace(/\s+/g, '');
  if (code[0] === 'J') return JSON.parse(decodeURIComponent(escape(atob(code.slice(1)))));
  if (code[0] !== 'Z') throw new Error('Código inválido');
  if (typeof DecompressionStream === 'undefined') throw new Error('Atualize o Android System WebView/Chrome');
  const bin = atob(code.slice(1)), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(ds).text());
}
const iceDone = (pc, ms = 2500) => new Promise((res) => {
  if (pc.iceGatheringState === 'complete') return res();
  const t = setTimeout(res, ms);
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
});

export class NetSession {
  constructor(role, name) {
    this.role = role;                  // 'host' | 'guest'
    this.name = name || (role === 'host' ? 'ANFITRIÃO' : 'CONVIDADO');
    this.pid = role === 'host' ? 'h' : null; // o convidado recebe o pid no 'lobby'
    this.links = [];                   // anfitrião: um por convidado { pc, dc, pid, open }
    this.pending = null;               // anfitrião: convite aguardando resposta
    this.players = [];                 // [{pid, name, car, cfg}]
    this.handlers = new Set();
    this.lobbyInfo = null;
    this.nextPid = 1;
  }
  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  emit(msg, from) { for (const h of this.handlers) h(msg, from); }

  // ---------- anfitrião ----------
  async createInvite() {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const dc = pc.createDataChannel('ovr', { ordered: true });
    const link = { pc, dc, pid: 'g' + this.nextPid++, open: false };
    this.wire(link, dc);
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc);
    this.pending = link;
    return pack({ v: 1, sdp: pc.localDescription.sdp, pid: link.pid });
  }
  async acceptAnswer(code) {
    const link = this.pending; if (!link) throw new Error('Gere um convite primeiro');
    const a = await unpack(code);
    await link.pc.setRemoteDescription({ type: 'answer', sdp: a.sdp });
    this.links.push(link); this.pending = null;
    return link.pid;
  }
  // ---------- convidado ----------
  async joinWithInvite(code) {
    const o = await unpack(code);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const link = { pc, dc: null, pid: 'h', open: false };
    this.pid = o.pid; this.links = [link];
    pc.ondatachannel = (e) => { link.dc = e.channel; this.wire(link, e.channel); };
    await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await iceDone(pc);
    return pack({ v: 1, sdp: pc.localDescription.sdp });
  }

  // ---------- sala por código curto ----------
  // PeerJS (biblioteca oficial, MIT, em js/vendor/peerjs) só apresenta os aparelhos pelo servidor público gratuito
  // 0.peerjs.com; depois a corrida segue direto entre eles pelo mesmo canal WebRTC.
  async peer(id) {
    const Peer = await loadPeerJs();
    const opts = { debug: 0, config: { iceServers: ICE }, ...(globalThis.__peerOpts || {}) };
    const pr = new Peer(id, opts);
    this.pj = pr;
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Sem resposta do servidor de salas')), 12000);
      pr.on('open', () => { clearTimeout(t); res(); });
      pr.on('error', (e) => { clearTimeout(t); rej(e); });
    });
    // depois de aberto: só registra erros (perda do servidor não derruba quem já está conectado)
    pr.removeAllListeners?.('error');
    pr.on('error', (e) => this.emit({ t: '_err', type: e.type, msg: e.message }, null));
    return pr;
  }
  // canal PeerJS com a mesma cara do RTCDataChannel usado no resto do código
  adapt(conn) {
    const dc = { get readyState() { return conn.open ? 'open' : 'closed'; }, send: (s) => conn.send(s), close: () => conn.close(), onopen: null, onclose: null, onmessage: null };
    conn.on('open', () => dc.onopen?.());
    conn.on('data', (d) => dc.onmessage?.({ data: typeof d === 'string' ? d : JSON.stringify(d) }));
    conn.on('close', () => dc.onclose?.());
    conn.on('error', () => dc.onclose?.());
    return dc;
  }
  async hostRoom() {
    for (let i = 0; i < 4; i++) {
      const code = roomCode();
      try { await this.peer(PREFIX + code); this.room = code; break; }
      catch (e) { this.closeBroker(); if (e.type !== 'unavailable-id') throw new Error(netMsg(e)); }
    }
    if (!this.room) throw new Error('Não foi possível criar a sala, tente de novo');
    this.pj.on('connection', (conn) => {
      const dc = this.adapt(conn);
      const link = { pc: conn.peerConnection, dc, pid: 'g' + this.nextPid++, open: false };
      this.wire(link, dc); this.links.push(link);
      if (conn.open) dc.onopen();
    });
    return this.room;
  }
  async joinRoom(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) throw new Error('Digite o código da sala');
    try { await this.peer(PREFIX + 'g' + Math.random().toString(36).slice(2, 10)); } catch (e) { this.closeBroker(); throw new Error(netMsg(e)); }
    const conn = this.pj.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
    const dc = this.adapt(conn), link = { pc: null, dc, pid: 'h', open: false };
    this.links = [link]; this.wire(link, dc);
    return new Promise((res, rej) => {
      const t = setTimeout(() => { off(); rej(new Error('O anfitrião não respondeu (rede restrita?). Tente os dois no mesmo Wi-Fi ou use o código longo.')); }, 20000);
      const off = this.on((m) => {
        if (m.t === '_open') { clearTimeout(t); off(); res(); }
        if (m.t === '_err' && m.type === 'peer-unavailable') { clearTimeout(t); off(); rej(new Error('Sala ' + code + ' não encontrada. Confira o código.')); }
      });
    });
  }
  closeBroker() { try { this.pj?.disconnect(); } catch { /* */ } }
  destroyPeer() { try { this.pj?.destroy(); } catch { /* */ } this.pj = null; }

  wire(link, dc) {
    dc.onopen = () => { link.open = true; if (this.role === 'host') { try { dc.send(JSON.stringify({ t: 'welcome', pid: link.pid })); } catch { /* */ } } this.emit({ t: '_open', pid: link.pid }, link.pid); };
    dc.onclose = () => { link.open = false; this.emit({ t: '_close', pid: link.pid }, link.pid); if (this.role === 'host') { this.players = this.players.filter((p) => p.pid !== link.pid); this.broadcastLobby(); } };
    dc.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (this.role === 'host') {
        if (m.t === 'hello') { const p = { pid: link.pid, name: String(m.name || 'CONVIDADO').slice(0, 14).toUpperCase(), car: m.car, cfg: m.cfg, loadout: Array.isArray(m.loadout) ? m.loadout.slice(0, 2).map(String) : undefined }; this.players = this.players.filter((x) => x.pid !== p.pid).concat(p); this.broadcastLobby(); }
        // repassa estado/chegada aos outros convidados
        if (m.t === 'st' || m.t === 'fin' || m.t === 'bye') for (const l of this.links) if (l !== link && l.open) l.dc.send(e.data);
      }
      if (m.t === 'welcome' && this.role === 'guest') this.pid = m.pid;
      if (m.t === 'lobby' && this.role === 'guest') { this.lobbyInfo = m; this.players = m.players; }
      this.emit(m, link.pid);
    };
  }
  send(m) { const s = JSON.stringify(m); for (const l of this.links) if (l.open && l.dc?.readyState === 'open') { try { l.dc.send(s); } catch { /* canal fechado */ } } }
  connected() { return this.links.filter((l) => l.open).length; }

  // anfitrião: estado da sala
  setHostPlayer(car, cfg) { const me = { pid: 'h', name: this.name, car, cfg }; this.players = [me, ...this.players.filter((p) => p.pid !== 'h')]; }
  setLobby(info) { this.lobbyInfo = info; this.broadcastLobby(); }
  broadcastLobby() { if (this.role !== 'host') return; const m = { t: 'lobby', players: this.players, ...(this.lobbyInfo || {}) }; this.send(m); this.emit(m, 'h'); }
  start(extra) { const m = { t: 'start', players: this.players, ...(this.lobbyInfo || {}), ...extra }; this.send(m); this.emit(m, 'h'); }
  close() { this.send({ t: 'bye', pid: this.pid }); for (const l of this.links) { try { l.dc?.close(); l.pc.close(); } catch { /* */ } } this.links = []; this.handlers.clear(); this.destroyPeer(); }
}
export { pack, unpack };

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

  wire(link, dc) {
    dc.onopen = () => { link.open = true; this.emit({ t: '_open', pid: link.pid }, link.pid); };
    dc.onclose = () => { link.open = false; this.emit({ t: '_close', pid: link.pid }, link.pid); if (this.role === 'host') { this.players = this.players.filter((p) => p.pid !== link.pid); this.broadcastLobby(); } };
    dc.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (this.role === 'host') {
        if (m.t === 'hello') { const p = { pid: link.pid, name: String(m.name || 'CONVIDADO').slice(0, 14).toUpperCase(), car: m.car, cfg: m.cfg }; this.players = this.players.filter((x) => x.pid !== p.pid).concat(p); this.broadcastLobby(); }
        // repassa estado/chegada aos outros convidados
        if (m.t === 'st' || m.t === 'fin' || m.t === 'bye') for (const l of this.links) if (l !== link && l.open) l.dc.send(e.data);
      }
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
  close() { this.send({ t: 'bye', pid: this.pid }); for (const l of this.links) { try { l.dc?.close(); l.pc.close(); } catch { /* */ } } this.links = []; this.handlers.clear(); }
}
export { pack, unpack };

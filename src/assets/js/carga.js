// JATF2 — mini game "Empurra a Carga". Sem dependências e sem script ou estilo inline (a CSP bloqueia).
// Corrida de um botão: o mercenário empurra o carrinho, a velocidade sobe até o ponto final e os obstáculos pioram.
(() => {
  const raiz = document.getElementById('carga');
  if (!raiz) return;
  const $ = (id) => document.getElementById('cg-' + id);

  // ---------- medidas do jogo (coordenadas lógicas; o canvas só escala) ----------
  const W = 420, H = 250, GY = 186, PX = 96;   // largura, altura, chão, posição do mercenário
  const L = 16000;                              // comprimento da trilha (1 m = 10 unidades)
  const GRAV = 1500, JUMP = 560;                // pulo fixo: ~0,75 s no ar, ~104 de altura
  const CORES = { bg: '#121214', carvao: '#1C1C21', aco: '#2E2E36', giz: '#F5F3EA', nevoa: '#C9C5BB', am: '#FFE01B', dou: '#F7B500', cinza: '#8F8B83' };

  // cada mercenário tem um truque; o que não aparece usa o padrão (1 pulo, 3 vidas, aviso de 0,5 s, 1,3 s de invulnerável)
  const CHARS = [
    { id: 'bastao', nome: 'Scout', dica: 'Pulo duplo.', jumps: 2 },
    { id: 'foguete', nome: 'Soldier', dica: 'Pula mais alto.', jm: 1.18 },
    { id: 'chama', nome: 'Pyro', dica: 'Rebate foguetes com ar comprimido.', reflect: true },
    { id: 'bomba', nome: 'Demoman', dica: 'Explode as minas do caminho.', mines: true },
    { id: 'sanduiche', nome: 'Heavy', dica: 'Aguenta 4 batidas, mas pula menos.', lives: 4, jm: 0.92 },
    { id: 'chave', nome: 'Engineer', dica: 'Conserta a carga: +1 vida a cada ponto.', heal: true },
    { id: 'cruz-medica', nome: 'Medic', dica: 'Übercharge de 3 s a cada ponto.', uber: true },
    { id: 'mira', nome: 'Sniper', dica: 'Vê os foguetes chegando com o dobro de tempo.', warn: 1 },
    { id: 'faca', nome: 'Spy', dica: 'Fica invisível por 2,5 s depois de uma batida.', iframes: 2.5 },
  ].map((c) => ({ jumps: 1, jm: 1, lives: 3, warn: 0.5, iframes: 1.3, ...c }));

  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
  }
  const KB = 'jatf2-carga-best', KC = 'jatf2-carga-char';
  const cv = $('canvas'), ctx = cv.getContext('2d');
  const palco = $('palco');
  const fig = (id) => `<svg viewBox="0 0 64 64" aria-hidden="true"><use href="#c-${id}"/></svg>`;
  // os desenhos dos personagens vêm do mesmo sprite da página, convertidos em imagem para o canvas
  const IMG = {};
  for (const c of CHARS) {
    const el = document.getElementById('c-' + c.id);
    const i = new Image();
    i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${el.innerHTML}</svg>`);
    IMG[c.id] = i;
  }

  let best = 0, sel = CHARS[0], G = null, raf = 0, last = 0;

  const guardar = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* sem armazenamento: segue sem salvar */ } };
  const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* sem vibração */ } };
  const lerp = (a, b, t) => a + (b - a) * t;
  function tela(n) {
    for (const i of ['pick', 'play', 'over']) $(i).hidden = i !== n;
    if (n !== 'pick') raiz.scrollIntoView({ block: 'start' });
  }
  function ajustar() {
    const cw = palco.clientWidth || W, d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(cw * d);
    cv.height = Math.round((cw * d * H) / W);
    if (G) desenhar();
  }

  // ---------- escolha do personagem ----------
  function escolher(c) {
    sel = c; guardar(KC, c.id);
    $('selIc').innerHTML = fig(c.id);
    $('selNome').textContent = c.nome;
    $('selDica').textContent = c.dica;
    for (const b of $('elenco').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === c.id));
  }

  // ---------- partida ----------
  function comecar() {
    G = {
      ch: sel, dist: 0, t: 0, y: 0, vy: 0, jumpsLeft: sel.jumps, lives: sel.lives, maxLives: sel.lives + 1,
      stumble: 1, inv: 0, uber: 0, shake: 0, spawn: 0.8, obs: [], part: [], runT: 0, pa: 0, pausado: false,
      estado: 'contagem', cont: 3.2, banner: '', bannerT: 0, fim: 0, acertos: 0, dustT: 0,
    };
    tela('play'); vidas(); $('fill').style.transform = 'scaleX(0)';
    ajustar();
    iniciarLoop();
  }
  function iniciarLoop() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }
  function loop(now) {
    if (!G || G.pausado) return;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    atualizar(dt); desenhar();
    if (G.estado === 'fim') return;
    raf = requestAnimationFrame(loop);
  }
  function pular() {
    if (!G || G.estado !== 'corrida' || G.pausado) return;
    if (G.y <= 0 || G.jumpsLeft > 0) {
      if (G.y > 0) G.jumpsLeft--; else G.jumpsLeft = G.ch.jumps - 1;
      G.vy = JUMP * G.ch.jm; G.y = Math.max(G.y, 0.01);
      for (let i = 0; i < 4; i++) G.part.push({ x: PX, y: GY - G.y, vx: -40 - Math.random() * 60, vy: -20 + Math.random() * 40, l: 0.35, c: CORES.nevoa });
    }
  }

  const progresso = () => Math.min(1, G.dist / L);
  const velBase = (p) => 170 + 160 * p;

  function criar(k, x, extra = 0) {
    const t = { caixa: [30, 32, 0], caixa2: [62, 32, 0], caixa3: [94, 32, 0], mina: [24, 16, 0], foguete: [34, 12, 14] }[k];
    return { k, x, w: t[0], h: t[1], y: t[2], extra };
  }
  // sorteia um padrão; o que entra depende de quanto da trilha já foi percorrida
  function gerar(p, v) {
    const o = [['caixa']];
    if (p > 0.08) o.push(['mina'], ['mina']);
    if (p > 0.3) o.push(['caixa2'], ['caixa2']);
    if (p > 0.3) o.push(['foguete'], ['foguete']);
    if (p > 0.45) o.push(['caixa', 'caixa'], ['mina', 'caixa']);
    if (p > 0.6) o.push(['foguete', 'caixa'], ['caixa', 'mina']);
    if (p > 0.65) o.push(['caixa3'], ['caixa2', 'caixa']);
    if (p > 0.85) o.push(['caixa', 'caixa', 'caixa'], ['foguete', 'caixa', 'mina']);
    const pad = o[(Math.random() * o.length) | 0];
    const sp = Math.max(0.84, 1 - p * 0.18);              // segundos entre itens do mesmo padrão
    let ta = (W + 30 - PX) / v;                             // quando o primeiro chega até o mercenário
    for (const k of pad) {
      const extra = k === 'foguete' ? 150 : 0;              // foguete vem mais rápido que a trilha
      G.obs.push(criar(k, PX + (v + extra) * ta, extra));
      ta += sp;
    }
    G.spawn = (pad.length - 1) * sp + lerp(2.1, 1.15, p) + Math.random() * 0.5;
  }

  function cx(c) { return G.ch[c]; }
  const bate = (a, b) => a.l < b.r && a.r > b.l && a.b < b.t && a.t > b.b;

  function atualizar(dt) {
    if (G.estado === 'contagem') {
      G.cont -= dt;
      if (G.cont <= 0) { G.estado = 'corrida'; G.banner = 'Empurra!'; G.bannerT = 0.9; }
      return;
    }
    if (G.bannerT > 0) G.bannerT -= dt;
    if (G.shake > 0) G.shake -= dt;
    const p = progresso();
    if (G.estado === 'corrida') {
      G.t += dt;
      G.stumble = Math.min(1, G.stumble + dt / 1.6);
      G.v = velBase(p) * G.stumble;
      G.dist += G.v * dt;
      G.runT += dt * (G.v / 170);
      G.inv = Math.max(0, G.inv - dt); G.uber = Math.max(0, G.uber - dt);
      // física do pulo
      if (G.y > 0 || G.vy > 0) {
        G.vy -= GRAV * dt; G.y += G.vy * dt;
        if (G.y <= 0) { G.y = 0; G.vy = 0; G.jumpsLeft = G.ch.jumps; }
      }
      // pontos de controle A, B, C
      while (G.pa < 3 && G.dist >= L * 0.25 * (G.pa + 1)) {
        G.pa++; G.banner = 'Ponto ' + 'ABC'[G.pa - 1]; G.bannerT = 1.3;
        if (cx('heal') && G.lives < G.maxLives) { G.lives++; vidas(); G.banner += ' · +1 vida'; }
        if (cx('uber')) { G.uber = 3; G.banner += ' · Über!'; }
        buzz(25);
      }
      G.spawn -= dt;
      if (G.spawn <= 0 && G.dist < L - 600) gerar(p, G.v);
      // poeira atrás da carga
      G.dustT -= dt;
      if (G.dustT <= 0 && G.y <= 0) { G.dustT = 0.07; G.part.push({ x: PX - 12, y: GY - 2, vx: -50 - Math.random() * 50, vy: -10 - Math.random() * 25, l: 0.3, c: CORES.aco }); }
    }
    // obstáculos
    const hp = { l: PX - 10, r: PX + 10, b: G.y + 2, t: G.y + 42 };
    const hc = { l: PX + 20, r: PX + 62, b: G.y + 2, t: G.y + 28 };
    for (const o of G.obs) {
      o.x += (o.sv !== undefined ? o.sv : -(G.v + o.extra)) * dt * (G.estado === 'corrida' ? 1 : 0);
      if (o.dead || o.sv !== undefined || G.estado !== 'corrida') continue;
      const ob = { l: o.x + 3, r: o.x + o.w - 3, b: o.y, t: o.y + o.h - 2 };
      if (!bate(hp, ob) && !bate(hc, ob)) continue;
      if (o.k === 'mina' && cx('mines')) { o.dead = true; explodir(o.x + o.w / 2, GY - 8, CORES.dou); buzz(15); continue; }
      if (o.k === 'foguete' && cx('reflect')) { o.sv = 380; faiscas(o.x, GY - o.y - 6); continue; }
      if (G.inv > 0 || G.uber > 0) continue;
      o.dead = true; G.lives--; G.inv = G.ch.iframes; G.stumble = 0.62; G.shake = 0.28; G.acertos++;
      explodir(o.x + o.w / 2, GY - o.y - o.h / 2, CORES.giz); vidas(); buzz(120);
      if (G.lives <= 0) { encerrar(false); break; }
    }
    G.obs = G.obs.filter((o) => o.x > -120 && o.x < W + 900);
    // partículas
    for (const q of G.part) { q.x += q.vx * dt; q.y += q.vy * dt; q.l -= dt; }
    G.part = G.part.filter((q) => q.l > 0);
    if (G.estado === 'corrida' && G.dist >= L) encerrar(true);
    if (G.estado === 'fim') return;
    hud();
  }
  function explodir(x, y, c) { for (let i = 0; i < 12; i++) G.part.push({ x, y, vx: (Math.random() - 0.5) * 240, vy: (Math.random() - 0.7) * 220, l: 0.5, c }); }
  function faiscas(x, y) { for (let i = 0; i < 8; i++) G.part.push({ x, y, vx: Math.random() * 200, vy: (Math.random() - 0.5) * 160, l: 0.4, c: CORES.am }); }

  // ---------- HUD de fora do canvas ----------
  let vTxt = '', dTxt = '';
  function vidas() {
    const n = Math.max(G.lives, 0), tot = Math.max(G.ch.lives, G.lives);
    $('vidas').innerHTML = Array.from({ length: tot }, (_, i) => `<svg viewBox="0 0 16 16" class="${i < n ? '' : 'lost'}" aria-hidden="true"><path d="M8 1L15 8 8 15 1 8Z"/></svg>`).join('');
    $('vidas').setAttribute('aria-label', n + ' vidas');
  }
  function hud() {
    $('fill').style.transform = `scaleX(${progresso()})`;
    const d = Math.min(L, G.dist) / 10 | 0, d2 = d + ' m';
    if (d2 !== dTxt) { dTxt = d2; $('dist').textContent = d2; }
    const v = '×' + (((G.v || 170) / 170)).toFixed(1);
    if (v !== vTxt) { vTxt = v; $('vel').textContent = v; }
  }

  // ---------- desenho ----------
  const losango = (x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); };
  function fundo() {
    ctx.fillStyle = CORES.bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(245,243,234,.07)'; ctx.lineWidth = 2;
    const o1 = (G.dist * 0.12) % 140;
    for (let i = -1; i < 5; i++) { losango(i * 140 - o1 + 70, 62 + (i & 1) * 28, 32); ctx.stroke(); }
    ctx.fillStyle = 'rgba(245,243,234,.09)';
    const o2 = (G.dist * 0.35) % 28;
    for (let x = -o2; x < W; x += 28) for (let y = 14; y < GY - 8; y += 28) ctx.fillRect(x, y, 2, 2);
    // chão e trilho
    ctx.fillStyle = CORES.carvao; ctx.fillRect(0, GY, W, H - GY);
    ctx.fillStyle = CORES.am; ctx.fillRect(0, GY, W, 3);
    ctx.fillStyle = CORES.aco; ctx.fillRect(0, GY + 10, W, 2);
    const so = G.dist % 34;
    for (let x = -so; x < W; x += 34) ctx.fillRect(x, GY + 16, 18, 6);
    ctx.save(); ctx.beginPath(); ctx.rect(0, H - 9, W, 9); ctx.clip();
    const o3 = G.dist % 24; ctx.fillStyle = CORES.am;
    for (let x = -o3 - 24; x < W + 24; x += 24) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + 12, H); ctx.lineTo(x + 21, H - 9); ctx.lineTo(x + 9, H - 9); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function poste(x, letra, final) {
    if (x < -80 || x > W + 80) return;
    ctx.fillStyle = CORES.aco; ctx.fillRect(x - 3, GY - 96, 6, 96);
    ctx.fillStyle = final ? CORES.am : CORES.dou;
    ctx.beginPath(); ctx.moveTo(x + 3, GY - 96); ctx.lineTo(x + (final ? 70 : 44), GY - 96); ctx.lineTo(x + (final ? 70 : 44), GY - 66); ctx.lineTo(x + 3, GY - 66); ctx.closePath(); ctx.fill();
    ctx.fillStyle = CORES.bg; ctx.font = "700 20px 'Chakra Petch', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(final ? 'FIM' : letra, x + (final ? 36 : 24), GY - 80);
    if (final) { ctx.strokeStyle = CORES.am; ctx.lineWidth = 3; ctx.strokeRect(x - 40, GY - 100, 80, 100); }
  }
  function carrinho(y) {
    const gx = PX + 20;
    ctx.fillStyle = CORES.aco; ctx.strokeStyle = CORES.am; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(gx, y - 28, 42, 15, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = CORES.am; losango(gx + 21, y - 36, 9); ctx.fill();
    for (const wx of [gx + 10, gx + 34]) {
      ctx.fillStyle = CORES.bg; ctx.strokeStyle = CORES.nevoa; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(wx, y - 7, 7, 0, 7); ctx.fill(); ctx.stroke();
      const a = G.dist / 7; ctx.beginPath(); ctx.moveTo(wx - Math.cos(a) * 7, y - 7 - Math.sin(a) * 7); ctx.lineTo(wx + Math.cos(a) * 7, y - 7 + Math.sin(a) * 7); ctx.stroke();
    }
  }
  function obstaculo(o) {
    const y = GY - o.y - o.h;
    ctx.globalAlpha = o.dead ? 0.25 : 1;
    if (o.k === 'mina') {
      const cxm = o.x + o.w / 2, cym = GY - 9;
      ctx.fillStyle = CORES.giz; ctx.beginPath(); ctx.arc(cxm, cym, 9, 0, 7); ctx.fill();
      ctx.fillStyle = CORES.giz;
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; ctx.fillRect(cxm + Math.cos(a) * 9 - 2, cym + Math.sin(a) * 9 - 2, 4, 4); }
      ctx.fillStyle = (G.t * 4) % 1 < 0.5 ? CORES.dou : CORES.aco; ctx.beginPath(); ctx.arc(cxm, cym, 3.5, 0, 7); ctx.fill();
    } else if (o.k === 'foguete') {
      const dir = o.sv !== undefined ? 1 : -1, fy = GY - o.y - o.h / 2;
      ctx.fillStyle = CORES.giz; ctx.beginPath(); ctx.roundRect(o.x + 6, fy - 5, o.w - 12, 10, 4); ctx.fill();
      ctx.fillStyle = CORES.dou; ctx.beginPath();
      if (dir < 0) { ctx.moveTo(o.x + 7, fy - 5); ctx.lineTo(o.x - 4, fy); ctx.lineTo(o.x + 7, fy + 5); } else { ctx.moveTo(o.x + o.w - 7, fy - 5); ctx.lineTo(o.x + o.w + 4, fy); ctx.lineTo(o.x + o.w - 7, fy + 5); }
      ctx.fill();
      const fl = (Math.sin(G.t * 40) + 1) * 4;                    // chama do foguete
      ctx.fillStyle = CORES.am; ctx.beginPath();
      if (dir < 0) { ctx.moveTo(o.x + o.w - 6, fy - 4); ctx.lineTo(o.x + o.w + 8 + fl, fy); ctx.lineTo(o.x + o.w - 6, fy + 4); } else { ctx.moveTo(o.x + 6, fy - 4); ctx.lineTo(o.x - 8 - fl, fy); ctx.lineTo(o.x + 6, fy + 4); }
      ctx.fill();
    } else {
      ctx.fillStyle = CORES.aco; ctx.fillRect(o.x, y, o.w, o.h);
      ctx.save(); ctx.beginPath(); ctx.rect(o.x, y, o.w, o.h); ctx.clip();
      ctx.fillStyle = CORES.dou;
      for (let sx = o.x - o.h; sx < o.x + o.w; sx += 16) { ctx.beginPath(); ctx.moveTo(sx, y + o.h); ctx.lineTo(sx + 7, y + o.h); ctx.lineTo(sx + 7 + o.h, y); ctx.lineTo(sx + o.h, y); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = CORES.giz; ctx.lineWidth = 2; ctx.strokeRect(o.x + 1, y + 1, o.w - 2, o.h - 2);
    }
    ctx.globalAlpha = 1;
  }
  function avisos() {
    for (const o of G.obs) {
      if (o.k !== 'foguete' || o.x < W || o.sv !== undefined) continue;
      const ttl = (o.x - W) / (G.v + o.extra);
      if (ttl > G.ch.warn) continue;
      if ((G.t * 8) % 1 < 0.6) {
        const fy = GY - o.y - 8;
        ctx.fillStyle = CORES.dou; ctx.beginPath(); ctx.moveTo(W - 6, fy - 12); ctx.lineTo(W - 24, fy); ctx.lineTo(W - 6, fy + 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = CORES.bg; ctx.font = "700 14px 'Chakra Petch', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', W - 13, fy + 1);
      }
    }
  }
  function desenhar() {
    const k = cv.width / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (G.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    fundo();
    for (let i = 1; i <= 3; i++) poste(PX + L * 0.25 * i - G.dist, 'ABC'[i - 1], false);
    poste(PX + L - G.dist, '', true);
    for (const o of G.obs) obstaculo(o);
    // mercenário e carga
    const y = GY - G.y, parado = G.estado === 'contagem' || G.estado === 'fim';
    const bob = G.y > 0 || parado ? 0 : -Math.abs(Math.sin(G.runT * 9)) * 3;
    carrinho(y + bob * 0.5);
    ctx.save();
    const pisca = G.inv > 0 && (G.t * 14) % 1 < 0.5;
    ctx.globalAlpha = G.ch.iframes > 2 && G.inv > 0 ? 0.35 : pisca ? 0.4 : 1;
    ctx.translate(PX, y + bob); ctx.rotate(-0.07 + Math.max(-0.25, Math.min(0.25, -G.vy / 2400)));
    ctx.drawImage(IMG[G.ch.id], -26, -54, 52, 52);
    ctx.restore();
    ctx.strokeStyle = CORES.am; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(PX + 12, y + bob - 22); ctx.lineTo(PX + 21, y + bob - 20); ctx.stroke();
    if (G.uber > 0) { ctx.strokeStyle = CORES.dou; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(G.t * 12); ctx.beginPath(); ctx.ellipse(PX + 30, y - 24, 52, 34, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    for (const q of G.part) { ctx.globalAlpha = Math.max(0, q.l * 2); ctx.fillStyle = q.c; ctx.fillRect(q.x, q.y, 3, 3); }
    ctx.globalAlpha = 1;
    avisos();
    // textos grandes
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (G.estado === 'contagem') {
      const n = Math.ceil(G.cont - 0.2);
      ctx.fillStyle = CORES.am; ctx.font = "56px Bungee, Impact, sans-serif"; ctx.fillText(n > 0 ? String(n) : 'VAI!', W / 2, 78);
    } else if (G.bannerT > 0 && G.banner) {
      ctx.fillStyle = CORES.am; ctx.font = "26px Bungee, Impact, sans-serif"; ctx.globalAlpha = Math.min(1, G.bannerT * 2); ctx.fillText(G.banner, W / 2, 56); ctx.globalAlpha = 1;
    }
    if (G.pausado) { ctx.fillStyle = 'rgba(18,18,20,.8)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = CORES.am; ctx.font = "30px Bungee, Impact, sans-serif"; ctx.fillText('PAUSADO', W / 2, H / 2 - 8); ctx.fillStyle = CORES.giz; ctx.font = "500 15px 'Chakra Petch', sans-serif"; ctx.fillText('Toque para continuar', W / 2, H / 2 + 26); }
  }

  // ---------- fim da partida ----------
  function pontos(ganhou) {
    const m = Math.floor(Math.min(L, G.dist) / 10);
    return m + (ganhou ? 1000 + G.lives * 250 + Math.max(0, 100 - Math.floor(G.t)) * 10 : 0);
  }
  function encerrar(ganhou) {
    G.estado = 'fim'; G.ganhou = ganhou; G.fim = performance.now();
    if (ganhou) { G.banner = 'Carga entregue!'; G.bannerT = 9; }
    else { G.banner = 'A carga parou'; G.bannerT = 9; }
    buzz(ganhou ? 60 : 200);
    desenhar();
    setTimeout(resultado, ganhou ? 1300 : 1100);
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function resultado() {
    if (!G || G.estado !== 'fim') return;
    const pts = pontos(G.ganhou), m = Math.floor(Math.min(L, G.dist) / 10), rec = pts > best && pts > 0;
    G.pts = pts; G.m = m;
    if (rec) { best = pts; guardar(KB, best); }
    $('overTitle').textContent = G.ganhou ? 'Carga entregue!' : 'A carga parou';
    $('overSub').textContent = G.ganhou
      ? `${G.ch.nome} empurrou até o ponto final${G.lives === G.ch.lives ? ' sem perder uma vida' : ''}.`
      : `${G.ch.nome} parou no metro ${m} de ${L / 10}. Falta ${L / 10 - m} m pro ponto final.`;
    $('oPts').textContent = pts; $('oDist').textContent = m + ' m'; $('oTempo').textContent = mmss(G.t); $('oVidas').textContent = Math.max(0, G.lives);
    $('oRecK').textContent = rec ? 'Novo recorde' : 'Recorde'; $('oBest').textContent = best; $('best').textContent = best;
    $('share').hidden = true; $('copy').textContent = 'Copiar resultado';
    tela('over');
  }
  function compartilhar() {
    const t = `Empurra a Carga | JATF2\nComo ${G.ch.nome}: ${G.ganhou ? 'entreguei a carga' : 'parei no metro ' + G.m} e fiz ${G.pts} pontos. Consegue mais?`;
    const manual = () => { const s = $('share'); s.value = t; s.hidden = false; s.focus(); s.select(); };
    try { navigator.clipboard.writeText(t).then(() => { $('copy').textContent = 'Copiado'; }, manual); } catch { manual(); }
  }
  function pausar(v) {
    if (!G || G.estado === 'fim') return;
    G.pausado = v ?? !G.pausado;
    $('pause').textContent = G.pausado ? 'Continuar' : 'Pausar';
    if (G.pausado) { cancelAnimationFrame(raf); desenhar(); } else iniciarLoop();
  }

  // ---------- montagem ----------
  try { best = +localStorage.getItem(KB) || 0; } catch { best = 0; }
  let salvo = null; try { salvo = localStorage.getItem(KC); } catch { /* sem armazenamento */ }
  $('best').textContent = best;
  $('elenco').innerHTML = CHARS.map((c) => `<li><button type="button" class="cg-op" data-id="${c.id}" aria-pressed="false">${fig(c.id)}<span>${c.nome}</span></button></li>`).join('');
  $('elenco').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) escolher(CHARS.find((c) => c.id === b.dataset.id)); });
  escolher(CHARS.find((c) => c.id === salvo) || CHARS[0]);
  $('go').onclick = comecar; $('again').onclick = comecar; $('troca').onclick = () => { G = null; cancelAnimationFrame(raf); tela('pick'); };
  $('copy').onclick = compartilhar; $('pause').onclick = () => pausar();
  palco.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G?.pausado) pausar(false); else pular(); });
  document.addEventListener('keydown', (e) => {
    if (!G || $('play').hidden) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); if (G.pausado) pausar(false); else pular(); }
    else if (e.code === 'KeyP') pausar();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && G.estado !== 'fim' && !G.pausado && !$('play').hidden) pausar(true); });
  window.addEventListener('resize', ajustar);
  document.fonts?.load("56px Bungee"); document.fonts?.load("700 20px 'Chakra Petch'");
})();

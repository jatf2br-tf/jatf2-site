// JATF2 — mini game "Cadê o Spy?". Sem dependências e sem script ou estilo inline (a CSP bloqueia).
// Os valores por mercenário vão por style.setProperty, que a CSP permite; style="" no HTML ela bloqueia.
(() => {
  const raiz = document.getElementById('spy');
  if (!raiz) return;
  const $ = (id) => document.getElementById('spy-' + id);

  const CLS = [['bastao', 'Scout'], ['foguete', 'Soldier'], ['chama', 'Pyro'], ['bomba', 'Demoman'], ['sanduiche', 'Heavy'], ['chave', 'Engineer'], ['cruz-medica', 'Medic'], ['mira', 'Sniper']];
  const fig = (id) => `<svg class="fig" viewBox="0 0 64 64" aria-hidden="true"><use href="#c-${id}"/></svg>`;
  const CHAMA = '<path d="M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3.5 2.2-5 2.4-8.2C10.6 8 11.8 9.2 12 11c1.3-2.3 1.6-5.3 0-9z" fill="#F7B500"/>';
  // dificuldade por rodada: mais mercenários, menos tempo, pistas mais sutis e falsos que também piscam
  const P = (l) => ({
    n: Math.min(6 + 2 * (l - 1), 30),
    time: Math.max(4.5, 12 - 0.6 * (l - 1)),
    off: Math.max(0.22, 1 - 0.08 * (l - 1)),
    dip: Math.min(0.8, 0.42 + 0.03 * (l - 1)),
    noise: l >= 4 ? Math.min((l - 3) >> 1, 6) : 0,
  });
  const K = 'jatf2-spy-best';

  let best = 0, S = null, raf = 0, tEnd = 0, tTotal = 1, left = 0, running = false;

  const salvar = () => { try { localStorage.setItem(K, String(best)); } catch { /* sem armazenamento: segue sem recorde salvo */ } };
  const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* sem vibração */ } };
  function tela(n) {
    for (const i of ['home', 'play', 'over']) $(i).hidden = i !== n;
    if (n !== 'home') raiz.scrollIntoView({ block: 'start' });
  }
  const msg = (t, c = '') => { const m = $('msg'); m.textContent = t; m.className = 'spy-msg ' + c; };
  function vidas() {
    $('lives').innerHTML = [0, 1, 2].map((i) => `<svg viewBox="0 0 16 16" class="${i < S.lives ? '' : 'lost'}" aria-hidden="true"><path d="M8 1L15 8 8 15 1 8Z"/></svg>`).join('');
  }
  function hud() {
    $('round').textContent = S.level; $('score').textContent = S.score; vidas();
    $('hint').disabled = S.hints < 1 || S.over;
    $('hintTxt').textContent = 'Pyro ×' + S.hints;
  }

  function comecar() {
    S = { level: 1, lives: 3, score: 0, streak: 0, hints: 2, wins: 0, prev: null, over: true };
    tela('play'); rodada();
  }
  function rodada() {
    const p = P(S.level);
    let c;
    do { c = CLS[(Math.random() * CLS.length) | 0]; } while (c === S.prev);
    S.prev = c; S.n = p.n; S.spy = (Math.random() * p.n) | 0; S.over = false; S.hintUsed = false;
    const falsos = new Set();
    while (falsos.size < Math.min(p.noise, p.n - 2)) { const i = (Math.random() * p.n) | 0; if (i !== S.spy) falsos.add(i); }
    const a = $('arena');
    a.className = 'spy-arena';
    a.style.setProperty('--cols', p.n <= 6 ? 3 : p.n <= 12 ? 4 : p.n <= 20 ? 5 : 6);
    let h = '';
    for (let i = 0; i < p.n; i++) {
      const cl = i === S.spy ? ' strong' : falsos.has(i) ? ' weak' : '';
      h += `<button class="spy-tile${cl}" type="button" data-i="${i}" aria-label="Mercenário ${i + 1}">${fig(c[0])}</button>`;
    }
    a.innerHTML = h;
    [...a.children].forEach((t, i) => {
      if (i !== S.spy && !falsos.has(i)) return;
      t.style.setProperty('--sd', -(Math.random() * 3).toFixed(2) + 's');
      if (i === S.spy) { t.style.setProperty('--off', p.off + 's'); t.style.setProperty('--dip', p.dip); }
      else t.style.setProperty('--dip', 0.86);
    });
    $('who').innerHTML = `${fig(c[0])}<span>Todos aqui são <b>${c[1]}</b>. Um é o Spy.</span>`;
    msg(''); hud();
    tTotal = p.time * 1000; left = tTotal; tEnd = performance.now() + left; running = true;
    $('timer').classList.remove('low');
    $('bar').style.transform = 'scaleX(1)';
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    if (!running) return;
    left = Math.max(0, tEnd - now);
    $('bar').style.transform = `scaleX(${left / tTotal})`;
    $('timer').classList.toggle('low', left / tTotal < 0.3);
    if (left <= 0) { parar(); perder('Backstab! O Spy te pegou.'); } else raf = requestAnimationFrame(tick);
  }
  function parar() { running = false; cancelAnimationFrame(raf); }
  function revelar() {
    const t = $('arena').children[S.spy];
    t.querySelector('use').setAttribute('href', '#c-faca');
    t.classList.add('unmask'); t.classList.remove('burnt');
    t.setAttribute('aria-label', 'Spy');
    $('arena').classList.add('done');
  }
  function ganhar() {
    const gain = (S.hintUsed ? 60 : 100) + Math.round((left / tTotal) * 100) + 25 * Math.min(S.streak, 8);
    S.score += gain; S.streak++; S.wins++; S.over = true;
    msg(`Spy descoberto! +${gain}${S.streak > 1 ? ' · sequência ' + S.streak : ''}`, 'good');
    revelar(); hud(); buzz(30);
    setTimeout(() => { S.level++; rodada(); }, 1250);
  }
  function perder(texto, idx) {
    S.over = true; S.lives--; S.streak = 0;
    if (idx != null) $('arena').children[idx].classList.add('oops');
    msg(texto, 'bad'); revelar(); hud(); buzz(120);
    setTimeout(() => { if (S.lives < 1) fim(); else { S.level++; rodada(); } }, S.lives < 1 ? 1500 : 1600);
  }
  function escolher(i) {
    if (S.over) return;
    parar(); S.over = true; $('arena').classList.add('locked');
    if (i === S.spy) ganhar(); else perder('Fogo amigo! Esse era do seu time.', i);
  }
  function dica() {
    if (S.over || S.hints < 1) return;
    const ts = [...$('arena').children].map((t, i) => ({ t, i })).filter((o) => o.i !== S.spy && !o.t.classList.contains('burnt'));
    if (ts.length < 4) { msg('Poucos suspeitos pra queimar.', 'bad'); return; }
    const k = Math.ceil(ts.length / 2);
    ts.sort(() => Math.random() - 0.5).slice(0, k).forEach((o) => {
      o.t.classList.add('burnt');
      o.t.insertAdjacentHTML('beforeend', `<svg class="flame" viewBox="0 0 24 24" aria-hidden="true">${CHAMA}</svg>`);
    });
    S.hints--; S.hintUsed = true; msg(`Pyro queimou ${k} suspeitos.`); hud();
  }
  function fim() {
    const recorde = S.score > best && S.score > 0;
    if (recorde) { best = S.score; salvar(); }
    $('overTitle').textContent = S.wins >= 8 ? 'Olho de águia' : S.wins >= 4 ? 'Bom faro' : 'Eliminado';
    $('overSub').textContent = S.wins ? `Você achou ${S.wins} ${S.wins > 1 ? 'Spies' : 'Spy'} antes de respawnar.` : 'O Spy te pegou de primeira. Respawn e tenta de novo.';
    $('oScore').textContent = S.score; $('oWins').textContent = S.wins;
    $('oRecK').textContent = recorde ? 'Novo recorde' : 'Recorde'; $('oBest').textContent = best;
    $('bestHome').textContent = best; $('share').hidden = true; $('copy').textContent = 'Copiar resultado';
    tela('over');
  }
  function compartilhar() {
    const t = `Cadê o Spy? | JATF2\nAchei ${S.wins} ${S.wins === 1 ? 'Spy' : 'Spies'} e fiz ${S.score} pontos. Consegue mais?`;
    const manual = () => { const s = $('share'); s.value = t; s.hidden = false; s.focus(); s.select(); };
    try { navigator.clipboard.writeText(t).then(() => { $('copy').textContent = 'Copiado'; }, manual); } catch { manual(); }
  }

  try { best = +localStorage.getItem(K) || 0; } catch { best = 0; }
  $('bestHome').textContent = best;
  $('cast').innerHTML = CLS.map((c) => `<li>${fig(c[0])}${c[1]}</li>`).join('') + `<li class="is-spy">${fig('faca')}Spy</li>`;
  $('go').onclick = comecar; $('again').onclick = comecar; $('copy').onclick = compartilhar; $('hint').onclick = dica;
  $('arena').addEventListener('click', (e) => { const b = e.target.closest('.spy-tile'); if (b) escolher(+b.dataset.i); });
  // aba em segundo plano pausa o relógio da rodada
  document.addEventListener('visibilitychange', () => {
    if (!S || S.over) return;
    if (document.hidden && running) { left = Math.max(0, tEnd - performance.now()); parar(); }
    else if (!document.hidden && !running) { tEnd = performance.now() + left; running = true; raf = requestAnimationFrame(tick); }
  });
})();

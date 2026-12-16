// JATF2 — página de preços: busca, filtros, moeda, favoritos, detalhe com gráfico e calculadora.
{
  const lista = document.getElementById('itens');
  if (lista) {
    const REF_BRL = Number(lista.dataset.refbrl);
    const CHAVE_REF = Number(lista.dataset.chaveref);
    const CHAVE_BRL = REF_BRL * CHAVE_REF;
    const USD_BRL = Number(lista.dataset.usdbrl) || null;
    const fmtUSD = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' });
    const raiz = document.body.dataset.raiz ?? '/';
    const linhas = [...lista.querySelectorAll('li.item')];
    const busca = document.getElementById('busca');
    const qual = document.getElementById('qualidade');
    const ordem = document.getElementById('ordem');
    const contagem = document.getElementById('contagem');
    const vazio = document.getElementById('vazio');
    const mais = document.getElementById('mais');
    const PAGINA = 20;
    let limite = PAGINA;
    let cat = '';
    let moeda = 'brl';

    const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const fmt2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const emMoeda = (brl) => {
      if (brl == null || Number.isNaN(brl)) return null;
      if (moeda === 'ref') return `${fmt2.format(brl / REF_BRL)} ref`;
      if (moeda === 'usd' && USD_BRL) return fmtUSD.format(brl * USD_BRL);
      if (moeda === 'chave') return `${fmt2.format(brl / CHAVE_BRL)} ${brl / CHAVE_BRL === 1 ? 'chave' : 'chaves'}`;
      return fmtBRL.format(brl);
    };
    const sinal = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt2.format(Math.abs(v)).replace(/,?0$/, '')}%`;

    // Favoritos (só neste navegador)
    let favs = new Set();
    try { favs = new Set(JSON.parse(localStorage.getItem('jatf2-favs') || '[]')); } catch {}
    const salvarFavs = () => { try { localStorage.setItem('jatf2-favs', JSON.stringify([...favs])); } catch {} };
    const pintarFavs = () => document.querySelectorAll('button[data-fav]').forEach((b) => b.setAttribute('aria-pressed', favs.has(b.dataset.fav) ? 'true' : 'false'));
    pintarFavs();

    const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    linhas.forEach((li) => { li.dataset.busca = norm(li.dataset.busca); });

    const aplicar = () => {
      const q = norm(busca.value.trim());
      const termos = q.split(/\s+/).filter(Boolean);
      const ql = qual.value;
      const chave = { vol: (a) => +a.dataset.ord, 'steam-desc': (a) => -a.dataset.preco, 'steam-asc': (a) => +a.dataset.preco, var: (a) => -a.dataset.var, dif: (a) => (a.dataset.dif === '' ? Infinity : -Math.abs(a.dataset.dif)) }[ordem.value];
      linhas.sort((a, b) => chave(a) - chave(b)).forEach((li) => lista.append(li));
      let n = 0;
      for (const li of linhas) {
        const ok = termos.every((t) => li.dataset.busca.includes(t))
          && (!ql || li.dataset.q === ql)
          && (!cat || (cat === '__fav' ? favs.has(li.dataset.id) : cat === '__novo' ? 'novo' in li.dataset : li.dataset.cat === cat));
        if (ok) n++;
        li.hidden = !ok || n > limite;
      }
      mais.hidden = n <= limite;
      mais.textContent = `Mostrar mais (${n - limite} restantes)`;
      contagem.textContent = `${Math.min(n, limite)} de ${n} itens${n < linhas.length ? ` (filtrados de ${linhas.length})` : ''}`;
      vazio.hidden = n > 0;
    };

    const pintarMoeda = () => {
      lista.querySelectorAll('b[data-v]').forEach((b) => {
        const v = b.dataset.v === '' ? null : Number(b.dataset.v);
        const t = emMoeda(v);
        if (t) b.textContent = t;
      });
    };

    const reiniciar = () => { limite = PAGINA; aplicar(); };
    mais.addEventListener('click', () => { limite += PAGINA; aplicar(); });
    busca.addEventListener('input', reiniciar);
    qual.addEventListener('change', reiniciar);
    ordem.addEventListener('change', reiniciar);
    document.querySelectorAll('.chip[data-cat]').forEach((c) => c.addEventListener('click', () => {
      cat = c.dataset.cat;
      document.querySelectorAll('.chip[data-cat]').forEach((x) => x.classList.toggle('on', x === c));
      reiniciar();
    }));
    document.querySelectorAll('[data-moeda]').forEach((b) => b.addEventListener('click', () => {
      moeda = b.dataset.moeda;
      document.querySelectorAll('[data-moeda]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      pintarMoeda();
    }));
    lista.addEventListener('click', (e) => {
      const f = e.target.closest('button[data-fav]');
      if (f) {
        favs.has(f.dataset.fav) ? favs.delete(f.dataset.fav) : favs.add(f.dataset.fav);
        salvarFavs(); pintarFavs();
        if (cat === '__fav') aplicar();
        return;
      }
      const li = e.target.closest('li.item');
      if (li && e.target.closest('.abrir')) abrir(li.dataset.id);
    });
    document.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.abrir)));

    // Detalhe do item
    const dlg = document.getElementById('det');
    const svg = document.getElementById('det-graf');
    const tip = document.getElementById('det-tip');
    let hist = null;
    let atualId = null;
    const carregarHist = () => hist ? Promise.resolve(hist)
      : fetch(`${raiz}data/historico.json`).then((r) => r.json()).then((d) => (hist = d));

    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, at) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); return n; };

    function desenhar() {
      if (!hist || !atualId) return;
      const h = hist.itens[atualId];
      if (!h) return;
      const w = svg.clientWidth || 600, H = svg.clientHeight || 240;
      const pad = { l: 56, r: 12, t: 12, b: 26 };
      svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
      svg.replaceChildren();
      const steam = h.steam;
      const troca = h.ref ? h.ref.map((r, i) => (r == null || hist.chaveBRL[i] == null ? null : r * (hist.chaveBRL[i] / CHAVE_REF))) : null;
      const todos = steam.concat(troca || []).filter((v) => v != null);
      if (todos.length < 2 || hist.datas.length < 2) { const t = el('text', { x: w / 2, y: H / 2, class: 'eixo', 'text-anchor': 'middle' }); t.textContent = 'Histórico em formação: volte em alguns dias'; svg.append(t); return; }
      let min = Math.min(...todos), max = Math.max(...todos);
      const folga = (max - min) * 0.1 || max * 0.1; min = Math.max(0, min - folga); max += folga;
      const x = (i) => pad.l + (i / Math.max(steam.length - 1, 1)) * (w - pad.l - pad.r);
      const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
      for (let k = 0; k <= 3; k++) {
        const v = min + (max - min) * k / 3;
        svg.append(el('line', { x1: pad.l, x2: w - pad.r, y1: y(v), y2: y(v), class: 'grade' }));
        const t = el('text', { x: pad.l - 8, y: y(v) + 4, class: 'eixo', 'text-anchor': 'end' }); t.textContent = fmtBRL.format(v); svg.append(t);
      }
      [0, Math.floor((steam.length - 1) / 2), steam.length - 1].forEach((i) => {
        const t = el('text', { x: x(i), y: H - 6, class: 'eixo', 'text-anchor': i === 0 ? 'start' : i === steam.length - 1 ? 'end' : 'middle' });
        t.textContent = new Date(hist.datas[i] + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }); svg.append(t);
      });
      // linha com buracos onde não houve coleta
      const linha = (serie, cls) => {
        let seg = [];
        const fechar = () => { if (seg.length > 1) svg.append(el('polyline', { points: seg.join(' '), class: cls })); seg = []; };
        serie.forEach((v, i) => { if (v == null) fechar(); else seg.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`); });
        fechar();
      };
      if (troca) linha(troca, 'l-troca');
      linha(steam, 'l-steam');
      const cross = el('line', { y1: pad.t, y2: H - pad.b, class: 'cruz', visibility: 'hidden' });
      const pS = el('circle', { r: 5, class: 'p-steam', visibility: 'hidden' });
      const pT = el('circle', { r: 5, class: 'p-troca', visibility: 'hidden' });
      svg.append(cross, pS, pT);
      const hit = el('rect', { x: pad.l, y: pad.t, width: w - pad.l - pad.r, height: H - pad.t - pad.b, fill: 'transparent' });
      svg.append(hit);
      const mover = (ev) => {
        const r = svg.getBoundingClientRect();
        const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
        const i = Math.round(Math.min(Math.max((px - pad.l) / (w - pad.l - pad.r), 0), 1) * (steam.length - 1));
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
        pS.setAttribute('visibility', steam[i] == null ? 'hidden' : 'visible'); if (steam[i] != null) { pS.setAttribute('cx', x(i)); pS.setAttribute('cy', y(steam[i])); }
        if (troca && troca[i] != null) { pT.setAttribute('cx', x(i)); pT.setAttribute('cy', y(troca[i])); pT.setAttribute('visibility', 'visible'); } else pT.setAttribute('visibility', 'hidden');
        tip.hidden = false;
        tip.replaceChildren();
        const d = document.createElement('b'); d.textContent = new Date(hist.datas[i] + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
        const s = document.createElement('span'); s.className = 't-steam'; s.textContent = `Steam ${steam[i] == null ? 'sem dado' : fmtBRL.format(steam[i])}`;
        tip.append(d, s);
        if (troca) { const t = document.createElement('span'); t.className = 't-troca'; t.textContent = `Troca ${troca[i] == null ? 'sem dado' : fmtBRL.format(troca[i])}`; tip.append(t); }
        const left = Math.min(Math.max(x(i) + 12, 0), w - 170);
        tip.style.left = `${x(i) > w - 190 ? x(i) - 170 : left}px`;
      };
      const sair = () => { [cross, pS, pT].forEach((n) => n.setAttribute('visibility', 'hidden')); tip.hidden = true; };
      hit.addEventListener('pointermove', mover);
      hit.addEventListener('pointerdown', mover);
      hit.addEventListener('pointerleave', sair);
    }
    const ro = new ResizeObserver(desenhar);
    ro.observe(svg);

    function abrir(id) {
      const li = linhas.find((l) => l.dataset.id === id);
      if (!li) return;
      atualId = id;
      const nome = li.querySelector('.nome b');
      const t = document.getElementById('det-nome');
      t.textContent = nome.textContent; t.className = nome.className;
      document.getElementById('det-sub').textContent = li.querySelector('.nome small').textContent;
      document.getElementById('det-ic').replaceChildren(li.querySelector('.ic-item').firstElementChild.cloneNode(true));
      const steam = li.dataset.steam === '' ? null : Number(li.dataset.steam);
      const ref = li.dataset.ref === '' ? null : Number(li.dataset.ref);
      const trocaBRL = ref == null ? null : ref * REF_BRL;
      document.getElementById('det-steam').textContent = steam == null ? 'Fora do Mercado' : emMoeda(steam);
      document.getElementById('det-liq').textContent = steam == null ? 'Este item não é vendido no Mercado da Steam' : `Vendendo, você recebe ~${fmtBRL.format(steam / 1.15)}`;
      document.getElementById('det-troca').textContent = trocaBRL == null ? 'Varia' : emMoeda(trocaBRL);
      document.getElementById('det-ref').textContent = ref == null ? 'Unusual: o preço depende do efeito' : `${fmt2.format(ref)} ref · ${fmt2.format(ref / CHAVE_REF)} chaves`;
      const dif = li.dataset.dif === '' ? null : Number(li.dataset.dif);
      document.getElementById('det-dif').textContent = dif == null ? '—' : dif >= 100 ? `${fmt2.format(dif / 100 + 1).replace(/0$/, '')}×` : `Steam ${sinal(dif)}`;
      document.getElementById('det-dif-txt').textContent = dif == null ? (steam == null ? 'Só existe na troca' : 'Sem preço de troca') : dif > 0 ? 'Sai mais barato na troca' : 'Sai mais barato na Steam';
      const linkS = li.dataset.steamurl, linkB = li.dataset.bptfurl;
      document.getElementById('det-steam-url').href = linkS;
      document.getElementById('det-steam-url').hidden = steam == null;
      document.getElementById('det-bptf-url').href = linkB;
      document.getElementById('det-bptf-url').hidden = ref == null;
      svg.replaceChildren(); tip.hidden = true;
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
      carregarHist().then(desenhar).catch(() => {});
    }
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-fechar]')) dlg.close(); });

    // Calculadora
    const cC = document.getElementById('c-chave'), cR = document.getElementById('c-ref'), cB = document.getElementById('c-brl');
    const arred = (v) => Math.round(v * 100) / 100;
    const cU = document.getElementById('c-usd');
    // tudo passa por reais: cada campo converte para R$ e preenche os outros
    const preencher = (brl, menos) => {
      if (menos !== cC) cC.value = arred(brl / CHAVE_BRL);
      if (menos !== cR) cR.value = arred(brl / REF_BRL);
      if (menos !== cB) cB.value = arred(brl);
      if (cU && USD_BRL && menos !== cU) cU.value = arred(brl * USD_BRL);
    };
    cC.addEventListener('input', () => preencher((Number(cC.value) || 0) * CHAVE_BRL, cC));
    cR.addEventListener('input', () => preencher((Number(cR.value) || 0) * REF_BRL, cR));
    cB.addEventListener('input', () => preencher(Number(cB.value) || 0, cB));
    if (cU && USD_BRL) cU.addEventListener('input', () => preencher((Number(cU.value) || 0) / USD_BRL, cU));

    aplicar();
  }
}

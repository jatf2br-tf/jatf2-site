#!/usr/bin/env node
// Gera o site estático da JATF2 a partir de data/*.json.
//   node build.js            → dist/  (para o Cloudflare Pages, URLs limpas: /hud/)
//   node build.js --preview  → preview/ (páginas .html soltas, para ver o site sem servidor)
// Sem dependências: só Node 18+.
const fs = require('fs');
const path = require('path');

const PREVIEW = process.argv.includes('--preview');
const OUT = path.join(__dirname, PREVIEW ? 'preview' : 'dist');
const ler = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8'));

const site = ler('site.json');
const servidores = ler('servidores.json');
const competitivo = ler('competitivo.json');
const { parceiros, streamers } = ler('parceiros.json');
const hud = ler('hud.json');
const videos = ler('videos.json').sort((a, b) => a.data.localeCompare(b.data));
const historia = ler('historia.json');
const equipe = ler('equipe.json');
const BASE = site.url.replace(/\/$/, '');
const HOJE = new Date().toISOString().slice(0, 10);

// ---------- utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const urlSegura = (u) => (/^(https:\/\/|steam:\/\/)/.test(u) ? esc(u) : '#');
const PAGINAS = [
  { slug: '', nome: 'Início' },
  { slug: 'hud', nome: 'HUDs e MODs' },
  { slug: 'historia', nome: 'História' },
  { slug: 'servidores', nome: 'Onde jogar' },
  { slug: 'precos', nome: 'Preços de itens' },
  { slug: 'jogos', nome: 'Mini games' },
];
const link = (slug) => (PREVIEW ? `${(slug || 'index').replace(/\//g, '-')}.html` : `/${slug ? slug + '/' : ''}`);
const VERSAO = {};
const hashDe = (p) => VERSAO[p] ??= require('crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'src/assets', p))).digest('hex').slice(0, 10);
// css e js levam ?v=<hash do conteúdo>: o navegador baixa de novo sempre que o arquivo muda
const asset = (p) => `${PREVIEW ? '' : '/'}assets/${p}${/\.(css|js)$/.test(p) ? `?v=${hashDe(p)}` : ''}`;
const canon = (slug) => `${BASE}/${slug ? slug + '/' : ''}`;
const ext = (url, txt, cls = '') => `<a href="${urlSegura(url)}" rel="noopener noreferrer" target="_blank"${cls ? ` class="${cls}"` : ''}>${txt}</a>`;
const dataBR = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

// ---------- ícones (traço 2px, grid 24, do manual) ----------
const IC = {
  discord: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>',
  twitch: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.5 2.6 2.4 4.4 5 4.6"/>',
  steam: '<circle cx="12" cy="12" r="9"/><circle cx="15" cy="9.5" r="2.5"/><circle cx="9" cy="15" r="1.8"/><path d="M10.6 14.2l2.6-3"/>',
  hud: '<path d="M12 3l8 9-8 9-8-9z"/><path d="M9 12h6"/>',
  historia: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  servidor: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  preco: '<path d="M4 17l5-5 4 4 7-8"/><path d="M15 8h5v5"/>',
  baixar: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  externo: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  jogo: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M16 11.5h.01M18.5 13.5h.01"/>',
};
const ic = (k, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${IC[k]}</svg>`;

// ---------- logo (mesma geometria do manual de marca) ----------
const Y = '#FFE01B', G = '#F7B500', VM = '#146B33', B = '#2B46B8', K = '#121214';
const crownD = 'M58 62 L52 26 L78 44 L100 14 L122 44 L148 26 L142 62 Z';
const outerD = 'M100 66 L188 168 L100 266 L12 168 Z';
const innerD = 'M100 80 L176 168 L100 254 L24 168 Z';
const houseD = 'M93 108 L100 100 L107 108 V119 H93 Z';
function globo(cx, cy, r, fill, line) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${(r * .42).toFixed(2)}" ry="${r}" fill="none" stroke="${line}" stroke-width="${(r * .09).toFixed(2)}"/>` +
    `<line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="${line}" stroke-width="${(r * .09).toFixed(2)}"/>` +
    `<path d="M${(cx - r * .86).toFixed(2)} ${(cy - r * .5).toFixed(2)} Q${cx} ${(cy - r * .62).toFixed(2)} ${(cx + r * .86).toFixed(2)} ${(cy - r * .5).toFixed(2)}" fill="none" stroke="${line}" stroke-width="${(r * .08).toFixed(2)}"/>`;
}
function coroa() {
  return `<path d="${crownD}" fill="${Y}" stroke="${G}" stroke-width="4" stroke-linejoin="round"/><rect x="56" y="54" width="88" height="12" rx="3" fill="${G}"/>` +
    [[52, 24], [100, 12], [148, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${Y}" stroke="${G}" stroke-width="3"/>`).join('');
}
function logo(variante, attrs = '') {
  if (variante === 'simbolo') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-35 0 270 270"${attrs}>` +
      `<path d="${crownD}" fill="${K}" stroke="${K}" stroke-width="14" stroke-linejoin="round"/><path d="${outerD}" fill="${K}" stroke="${K}" stroke-width="14" stroke-linejoin="round"/>` +
      coroa() + `<path d="${outerD}" fill="${G}" stroke="${G}" stroke-width="4" stroke-linejoin="round"/><path d="${innerD}" fill="${Y}"/>` + globo(100, 170, 48, B, Y) + '</svg>';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 0 216 276"${attrs}>` + coroa() +
    `<path d="${outerD}" fill="${G}" stroke="${G}" stroke-width="4" stroke-linejoin="round"/><path d="${innerD}" fill="${Y}"/>` +
    `<path d="${houseD}" fill="none" stroke="${VM}" stroke-width="3" stroke-linejoin="round"/>` +
    `<text x="100" y="152" text-anchor="middle" font-family="Bungee, Impact, sans-serif" font-size="27" fill="${VM}">JATF2</text>` +
    globo(100, 194, 32, B, Y) + '</svg>';
}
const divisas = `<svg class="divisas" viewBox="0 0 560 1080" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><polyline points="760,-40 420,540 760,1120" fill="none" stroke="${Y}" stroke-width="26"/><polyline points="880,-40 540,540 880,1120" fill="none" stroke="${G}" stroke-width="10" opacity=".7"/></svg>`;
const palco = `<div class="palco">
<svg class="anel" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="none" stroke="#2E2E36" stroke-width="10"/><circle class="prog" cx="100" cy="100" r="92" fill="none" stroke="${Y}" stroke-width="10" stroke-linecap="round" stroke-dasharray="380 578" transform="rotate(-90 100 100)"/></svg>
<span class="base" aria-hidden="true"></span>
<div class="logo">${logo('escuro', ' role="img" aria-label="Logotipo JATF2"')}</div>
<span class="fl f1" aria-hidden="true"></span><span class="fl f2" aria-hidden="true"></span><span class="fl f3" aria-hidden="true"></span><span class="fl f4" aria-hidden="true"></span>
<span class="kf k1" aria-hidden="true"><b class="vd">você</b>${ic('hud')}entrou na galera</span>
<span class="kf k2" aria-hidden="true"><b class="az">galera</b>${ic('discord')}chama pro casual</span>
</div>`;

// ---------- blocos comuns ----------
const redes = site.redes;
const rede = (id) => redes.find((r) => r.id === id);
const discord = rede('discord');
const btnDiscord = (txt = 'Entrar no Discord') => ext(discord.url, `${ic('discord')}${txt}`, 'btn');

function cabecalho(atual) {
  return `<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="topo"><div class="in">
<a class="marca" href="${link('')}" aria-label="JATF2, página inicial">${logo('simbolo', ' aria-hidden="true"')}<span>JATF2</span></a>
<nav class="menu" aria-label="Principal">${PAGINAS.map((p) => `<a href="${link(p.slug)}"${p.slug === atual ? ' aria-current="page"' : ''}>${p.nome}</a>`).join('')}</nav>
<div class="redes-mini">${['discord', 'twitch', 'youtube'].map((id) => ext(rede(id).url, `${ic(id)}<span class="sr">${rede(id).nome}</span>`, 'ico-btn')).join('')}</div>
</div></header>`;
}

function blocoRedes(comDesc = false) {
  return `<div class="redes${comDesc ? ' com-desc' : ''}">${redes.map((r) => ext(r.url, `${ic(r.id)}<span><b>${esc(r.nome)}</b><small>${esc(comDesc ? r.desc : r.rotulo)}</small></span>`, `rede${r.principal ? ' principal' : ''}`)).join('')}</div>`;
}

function rodape(slug) {
  return `<div class="perigo" aria-hidden="true"></div>
<footer class="rodape"><div class="w">
${slug === '' ? '' : `<h2 class="sr">Redes da JATF2</h2>\n${blocoRedes()}`}
<div class="linha"><nav aria-label="Rodapé">${PAGINAS.map((p) => `<a href="${link(p.slug)}">${p.nome}</a>`).join('')}</nav>
<span>${esc(site.nome)} · ${esc(site.nomeCompleto)}. Comunidade de fãs, sem vínculo com a Valve.</span></div>
<div class="instalar" hidden><button type="button" data-instalar aria-expanded="false">Instalar app</button>
<p role="status" hidden></p></div>
</div></footer>
<nav class="barra" aria-label="Redes">${redes.map((r) => ext(r.url, `${ic(r.id)}${esc(r.nome.replace('Grupo ', ''))}`, r.principal ? 'principal' : '')).join('')}</nav>`;
}

// css e js que só algumas páginas carregam
const ASSETS_PAG = {
  'jogos/cade-o-spy': { css: ['jogo.css'], js: ['spy.js'] },
  'jogos/carga': { css: ['carga.css'], js: ['carga.js'] },
};

function pagina({ slug, titulo, descricao, corpo, jsonld = [] }) {
  const tituloCompleto = slug ? `${titulo} | JATF2` : titulo;
  const org = {
    '@context': 'https://schema.org', '@type': 'Organization', name: site.nome, alternateName: site.nomeCompleto,
    url: `${BASE}/`, logo: `${BASE}/assets/img/icone-512.png`, sameAs: redes.map((r) => r.url),
  };
  const ld = [org, ...jsonld].map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n');
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tituloCompleto)}</title>
<meta name="claude:search" content="Site da comunidade JATF2 de Team Fortress 2: HUD própria, história com vídeos de perguntas e respostas, servidores recomendados e análise de preços de itens. Visual grafite com amarelo, losangos e divisas, no estilo de placa de ponto de controle.">
<meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${canon(slug)}">
<meta name="theme-color" content="#121214">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="JATF2">
<meta property="og:title" content="${esc(tituloCompleto)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${canon(slug)}">
<meta property="og:image" content="${BASE}/assets/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Logo da JATF2 com o texto: Oi, meu nome é ___ e eu jogo TF2">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${asset('img/favicon.svg')}" type="image/svg+xml">
<link rel="icon" href="${asset('img/favicon-32.png')}" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${asset('img/apple-touch-icon.png')}">
<link rel="manifest" href="${PREVIEW ? 'site.webmanifest' : '/site.webmanifest'}">
<link rel="preload" href="${asset('fonts/bungee-latin-400-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${asset('fonts/rubik-latin-400-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${asset('css/site.css')}">${(ASSETS_PAG[slug]?.css || []).map((f) => `\n<link rel="stylesheet" href="${asset('css/' + f)}">`).join('')}
${ld}
</head>
<body data-raiz="${PREVIEW ? '' : '/'}">
${cabecalho(slug.split('/')[0])}
<main id="conteudo">
${corpo}
</main>
${rodape(slug)}
<script src="${asset('js/site.js')}" defer></script>${slug === 'precos' ? `
<script src="${asset('js/precos.js')}" defer></script>` : ''}${(ASSETS_PAG[slug]?.js || []).map((f) => `\n<script src="${asset('js/' + f)}" defer></script>`).join('')}
</body>
</html>
`;
}

const cabPag = (kicker, h1, lead, extra = '') => `<header class="band pontos"><div class="w"><div class="cab-pag">
<span class="kicker"><i aria-hidden="true"></i>${kicker}</span><h1>${h1}</h1><p class="lead">${lead}</p>${extra}</div></div></header>`;


// ---------- parceiros e streamers ----------
const avatar = (p) => p.logo
  ? `<img class="av" src="${asset('img/parceiros/' + p.logo + '.webp')}" width="80" height="80" alt="" loading="lazy">`
  : `<span class="av sem" aria-hidden="true"><b>${esc(p.nome.replace(/[^A-Za-zÀ-ú0-9]/g, '').slice(0, 2).toUpperCase())}</b></span>`;
const ICL = { discord: 'discord', twitch: 'twitch', youtube: 'youtube', steam: 'steam', servidor: 'servidor' };
const NOMEL = { twitch: 'Twitch', youtube: 'YouTube' };
const blocoParceiros = () => `<div class="parceiros">${parceiros.map((p) => `<article class="parc">
<div class="topo-p">${avatar(p)}<div><h3>${esc(p.nome)}</h3><span class="nota">Desde ${esc(p.desde)}</span></div></div>
<div class="tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
<p>${esc(p.descricao)}</p>
<div class="acoes">${p.links.map((l, i) => ext(l.url, `${ic(ICL[l.tipo] || 'externo')}${esc(l.rotulo)}`, i === 0 ? 'btn pq' : 'btn sec pq')).join('')}</div>
</article>`).join('')}</div>`;
const blocoStreamers = () => `<div class="streamers">${streamers.map((p) => `<article class="strm">${avatar(p)}
<div class="info"><h3>${esc(p.nome)}</h3>${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}</div>
<div class="links">${p.links.map((l) => ext(l.url, `${ic(ICL[l.tipo])}<span class="sr">${esc(p.nome)} na ${NOMEL[l.tipo] || l.tipo}</span>`, 'ico-btn')).join('')}</div>
</article>`).join('')}</div>`;

// ---------- páginas ----------
const paginas = {};

paginas[''] = pagina({
  slug: '',
  titulo: 'JATF2 · Comunidade brasileira de Team Fortress 2',
  descricao: site.descricao,
  jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'JATF2', url: `${BASE}/`, inLanguage: 'pt-BR' }],
  corpo: `<section class="band pontos hero" aria-labelledby="h-inicio"><div class="w">
<div class="txt">
<span class="nota">${esc(site.nome)} · ${esc(site.nomeCompleto)}</span>
<h1 id="h-inicio">Oi, meu nome&nbsp;é <span class="lacuna"><span class="sr">___</span></span> <span class="am">e eu jogo&nbsp;TF2</span></h1>
<p class="lead"><b class="rei">Aqui todo mundo é rei do servidor.</b> Comunidade brasileira de Team Fortress 2 pra jogar casual, bater papo e fazer amigos, jogue bem ou não.</p>
<div class="acoes">${btnDiscord()}${ext(rede('twitch').url, `${ic("twitch")}Twitch`, 'btn sec')}${ext(rede('youtube').url, `${ic('youtube')}YouTube`, 'btn sec')}</div>
</div>
${palco}
</div>${divisas}</section>

<section class="band alt" aria-labelledby="h-jeito"><div class="w">
<h2 id="h-jeito">O jeito JATF2</h2>
<div class="pilares">
<p><span class="dia d-y"></span><span><b>Zero toxicidade.</b> Novato é recebido, não zoado.</span></p>
<p><span class="dia d-g"></span><span><b>Resenha.</b> A live acaba, o papo continua no Discord.</span></p>
<p><span class="dia d-b"></span><span><b>TF2 vivo no Brasil.</b> Noite de jogo e servidor cheio.</span></p>
<p><span class="dia d-v"></span><span><b>Força pra cena.</b> A gente torce e transmite o competitivo BR.</span></p>
</div>
</div></section>

<section class="band" aria-labelledby="h-tem"><div class="w">
<h2 id="h-tem">Por aqui</h2>
<div class="grade">
<a class="card" href="${link('hud')}"><span class="ic">${ic('hud')}</span><h3>HUDs e MODs</h3><p>A HUD da casa, já na ${esc(hud.versao)}, e os mods da galera.</p><span class="seta">Ver HUDs e MODs</span></a>
<a class="card" href="${link('historia')}"><span class="ic">${ic('historia')}</span><h3>Nossa história</h3><p>De grupo de amigos a comunidade.</p><span class="seta">Conhecer a história</span></a>
<a class="card" href="${link('servidores')}"><span class="ic">${ic('servidor')}</span><h3>Onde jogar</h3><p>Servidor da JATF2, oficiais, brasileiros e competitivo.</p><span class="seta">Ver onde jogar</span></a>
<a class="card" href="${link('precos')}"><span class="ic">${ic('preco')}</span><h3>Preços de itens</h3><p>Steam × troca, em reais, ref e chaves.</p><span class="seta">Ver preços</span></a>
<a class="card" href="${link('jogos')}"><span class="ic">${ic('jogo')}</span><h3>Mini games</h3><p>Ache o Spy e empurre a carga, direto no celular.</p><span class="seta">Jogar agora</span></a>
</div>
</div></section>

<section class="band alt" aria-labelledby="h-parc"><div class="w">
<h2 id="h-parc">Parceiros</h2>
<p class="lead">Comunidades brasileiras que a gente recomenda e com quem a gente joga junto.</p>
${blocoParceiros()}
</div></section>

<section class="band" aria-labelledby="h-strm"><div class="w">
<h2 id="h-strm">Streamers amigos</h2>
${blocoStreamers()}
</div></section>

<section class="band alt" aria-labelledby="h-redes"><div class="w">
<h2 id="h-redes">Cola com a gente</h2>
${blocoRedes(true)}
</div></section>`,
});

// HUD
const hudPronta = hud.status === 'disponivel' && hud.download;
const hudMock = `<div class="hud-tela" role="img" aria-label="Prévia da HUD da JATF2: timer no topo, vida dentro de um losango à esquerda, munição à direita e killfeed">
<div class="el hud-timer"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="none" stroke="#2E2E36" stroke-width="5"/><circle cx="20" cy="20" r="16" fill="none" stroke="#FFE01B" stroke-width="5" stroke-dasharray="40 101" transform="rotate(-90 20 20)"/><rect x="14" y="14" width="12" height="12" rx="2" transform="rotate(45 20 20)" fill="#FFE01B"/></svg>04:12</div>
<div class="el hud-vida"><span class="los"></span><b>150</b></div>
<div class="el hud-mun"><b>6</b><span>/ 32</span></div>
<div class="el hud-kf"><b class="r">jogador1</b>${ic('hud')}<b class="b">jogador2</b></div>
</div>`;
paginas.hud = pagina({
  slug: 'hud',
  titulo: 'HUDs e MODs de TF2 da JATF2',
  descricao: 'HUD personalizada de Team Fortress 2 com a identidade da JATF2, feita para jogar, ver demos e transmitir, e os mods que a comunidade usa.',
  corpo: cabPag('HUDs e MODs', 'HUDs e <span class="am">MODs</span>', (hudPronta ? `<b class="destaque">A JATF2 HUD ${esc(hud.versao)} saiu.</b> ` : '') + esc(hud.resumo),
    `<div class="acoes">${hudPronta
      ? ext(hud.pagina || hud.download, `${ic('baixar')}Baixar ${esc(hud.versao)}`, 'btn') + `<span class="nota">No GitHub da JATF2 · ${esc(hud.tamanho)}</span>`
      : `<span class="selo breve">Em breve disponível</span>`}</div>`) +
  `<section class="band alt" aria-labelledby="h-hud"><div class="w">
<h2 id="h-hud">A HUD em jogo</h2>
${hud.prints?.length ? `<div class="galeria">
<figure class="principal"><a id="g-link" href="${asset('img/hud/' + hud.prints[0].img + '.webp')}" target="_blank" rel="noopener"><img id="g-img" src="${asset('img/hud/' + hud.prints[0].img + '.webp')}" srcset="${asset('img/hud/' + hud.prints[0].img + '-p.webp')} 683w, ${asset('img/hud/' + hud.prints[0].img + '.webp')} 1366w" sizes="(max-width: 760px) 100vw, 1240px" width="1366" height="768" alt="${esc(hud.prints[0].legenda)}"></a><figcaption id="g-leg">${esc(hud.prints[0].legenda)}</figcaption></figure>
<div class="miniaturas" role="list">${hud.prints.map((p, i) => `<button type="button" role="listitem" class="mini"${i === 0 ? ' aria-current="true"' : ''} data-g="${asset('img/hud/' + p.img + '.webp')}" data-gp="${asset('img/hud/' + p.img + '-p.webp')}" data-leg="${esc(p.legenda)}" aria-label="Ver: ${esc(p.legenda)}"><img src="${asset('img/hud/' + p.img + '-p.webp')}" width="683" height="384" alt="" loading="lazy"></button>`).join('')}</div>
</div>` : hudMock}
<div class="bloco"><h3>O que muda no jogo</h3><ul class="lista-ok colunas">${hud.destaques.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
</div></section>

<section class="band" aria-labelledby="h-inst"><div class="w dois">
<div class="bloco"><h2 id="h-inst">Como instalar</h2><ol class="lista-num">${hud.instalacao.map((d) => `<li>${esc(d)}</li>`).join('')}</ol>
<p class="nota">Não sabe onde fica a pasta? Na Steam, clique com o botão direito no TF2 › Gerenciar › Ver arquivos locais. Lá dentro, abra tf e depois custom.</p></div>
<div class="bloco"><h3>Baixe com segurança</h3>
<p class="lead">A HUD oficial fica só no ${ext(hud.repo || hud.pagina, 'GitHub da JATF2')}. Se alguém mandar HUD no privado ou por link encurtado, não abra.</p>
<h3>Novidades</h3>
${hud.changelog.length ? `<div class="scroll"><table><thead><tr><th>Versão</th><th>Data</th><th>O que mudou</th></tr></thead><tbody>${hud.changelog.map((c) => `<tr><td class="num">${esc(c.versao)}</td><td>${esc(c.data)}</td><td>${esc(c.texto)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="nota">A primeira versão ainda não saiu. Os avisos chegam primeiro no Discord.</p>'}
</div>
</div></section>

<section class="band alt" aria-labelledby="h-mods"><div class="w dois">
<div class="bloco"><h2 id="h-mods">MODs</h2><p class="lead">Mods que a galera usa no dia a dia: sons, skins de arma e ajustes visuais que deixam o jogo com a cara de cada um.</p><span class="selo breve">Em breve</span></div>
<div class="bloco"><h3>Antes de instalar qualquer mod</h3><ul class="lista-ok"><li>Baixe só de fontes conhecidas, como GameBanana e o GitHub do autor</li><li>Mods vão em Team Fortress 2/tf/custom, igual à HUD</li><li>Mod que altera o jogo pra ganhar vantagem dá ban. Aqui é só visual e som</li></ul></div>
</div></section>`,
});

// História
const blocoVideo = (v, i) => `<article class="video" aria-labelledby="v-${i}">
<div class="bloco">
<div class="player"><button type="button" class="capa" data-yt="${esc(v.id)}" data-titulo="${esc(v.titulo)}" aria-label="Assistir: ${esc(v.titulo)}"><span><span class="t">${esc(v.titulo)}</span><span class="play">${ic('play')}</span><small>Ao clicar, o vídeo carrega do YouTube (modo de privacidade reforçada)</small></span></button></div>
<p class="nota">${ext(`https://www.youtube.com/watch?v=${v.id}`, 'Abrir no YouTube')}</p>
</div>
<div class="bloco">
<h3 id="v-${i}">${esc(v.titulo)}</h3>
<p class="nota">${dataBR(v.data)} · ${esc(v.participantes)}</p>
<div class="perguntas">${v.perguntas.map((q) => `<details><summary>${esc(q.p)}</summary><div class="r"><p>${esc(q.r)}</p>${ext(`https://youtu.be/${v.id}?t=${q.t}`, `Ver no vídeo em ${mmss(q.t)}`)}</div></details>`).join('')}</div>
</div>
</article>`;
const foto = (m, t) => `<img class="foto" src="${asset(`img/equipe-${m.foto}.png`)}" alt="" width="${t}" height="${t}" loading="lazy">`;
paginas.historia = pagina({
  slug: 'historia',
  titulo: 'História da JATF2 e vídeos de perguntas e respostas',
  descricao: 'Como a JATF2, Jogadores Anônimos de TF2, saiu de um grupo de amigos em 2017 e virou uma comunidade brasileira aberta. Linha do tempo e Q&As em vídeo.',
  jsonld: videos.map((v) => ({
    '@context': 'https://schema.org', '@type': 'VideoObject', name: v.titulo,
    description: `Perguntas e respostas da comunidade JATF2 com ${v.participantes}.`,
    uploadDate: v.data, thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${v.id}`, contentUrl: `https://www.youtube.com/watch?v=${v.id}`, inLanguage: 'pt-BR',
  })),
  corpo: cabPag('Nossa história', 'De grupo de amigos a <span class="am">comunidade</span>', 'A JATF2 nasceu como piada entre amigos com os Alcoólicos Anônimos: Jogadores Anônimos de TF2. Desde que abriu as portas, em 2020, a proposta é a mesma: um lugar sem toxicidade pra jogar, conversar e fazer amizades.') +
  `<section class="band alt" aria-labelledby="h-linha"><div class="w">
<h2 id="h-linha">Linha do tempo</h2>
<ol class="tempo">${historia.map((h) => `<li><span class="q">${esc(h.quando)}</span><span class="m" aria-hidden="true"></span><p>${esc(h.texto)}</p></li>`).join('')}</ol>
</div></section>
<section class="band" aria-labelledby="h-equipe"><div class="w">
<h2 id="h-equipe">Quem faz a JATF2</h2>
<div class="pai">${foto(equipe.destaque, 180)}<div><p class="pai-titulo">${esc(equipe.destaque.titulo)}</p><h3>${esc(equipe.destaque.nome)}</h3><p>${esc(equipe.destaque.texto)}</p></div></div>
${equipe.grupos.map((g) => `<h3 class="grupo">${esc(g.titulo)}</h3><ul class="equipe">${g.membros.map((m) => `<li class="card">${foto(m, 112)}<h4>${esc(m.nome)}</h4><p>${esc(m.texto)}</p></li>`).join('')}</ul>`).join('')}
</div></section>
<section class="band alt" aria-labelledby="h-qa"><div class="w">
<h2 id="h-qa">Perguntas e respostas</h2>
<p class="lead">A galera fundadora conta como tudo começou. Abra cada pergunta pra ler o resumo ou pule direto pro trecho do vídeo.</p>
${videos.map(blocoVideo).join('\n')}
<p class="nota">Resumos feitos a partir das conversas. Na dúvida, vale o que está no vídeo.</p>
</div></section>`,
});

// Servidores
paginas.servidores = pagina({
  slug: 'servidores',
  titulo: 'Onde jogar TF2: servidores recomendados',
  descricao: 'Servidor próprio da JATF2 e servidores brasileiros de Team Fortress 2 recomendados pela comunidade, com IP para copiar e conexão direta pela Steam, e onde jogar competitivo na América do Sul.',
  corpo: cabPag('Onde jogar', 'Onde a galera <span class="am">joga</span>', 'O servidor da JATF2, os oficiais e os brasileiros que a comunidade recomenda. Copie o IP ou clique em conectar com a Steam aberta. As regras de cada servidor são dos próprios admins.') +
  `<section class="band alt" aria-labelledby="h-srv"><div class="w">
<h2 id="h-srv" class="sr">Lista de servidores</h2>
<div class="grade">
${servidores.filter((s) => s.tipo === 'proprio').map((s) => `<article class="srv proprio">
<div class="info">
<div class="modo"><span class="tag">${esc(s.modo)}</span><span class="tag r">${esc(s.regiao)}</span></div>
<h3>${esc(s.nome)}</h3>
<p>${esc(s.descricao)}</p>
<div class="tags">${s.destaques.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
<div class="ip"><code>connect ${esc(s.endereco)}</code><button type="button" data-copiar="connect ${esc(s.endereco)}" aria-label="Copiar comando de conexão para ${esc(s.nome)}">Copiar</button></div>
<div class="acoes"><a class="btn" href="steam://connect/${esc(s.endereco)}">Conectar</a>${btnDiscord('Chamar a galera').replace('class="btn"', 'class="btn sec"')}</div>
</div>
<div class="avisos"><h4>Antes de entrar</h4>
<ul>${s.avisos.map(([t, x]) => `<li><span class="dia d-y" aria-hidden="true"></span><span><b>${esc(t)}</b> ${esc(x)}</span></li>`).join('')}</ul>
<p class="nota"><b>Não conectou?</b> O endereço muda quando o servidor reinicia. Procure por JATF2 no navegador de servidores do jogo ou peça o atual no Discord. Endereço de ${esc(s.atualizado)}.</p>
</div>
</article>`).join('\n')}
<article class="srv oficial">
<div class="modo"><span class="tag">Onde mais jogamos</span><span class="tag r">Valve</span></div>
<h3>Servidores oficiais da Valve</h3>
<p>Partida casual pelo próprio jogo. É onde a galera mais se encontra, principalmente nos mapas de payload, porque empurrar carrinho junto é terapia.</p>
<p class="nota">No TF2: Jogar › Partida casual. Marque os mapas de Payload e chame a galera no Discord.</p>
<div class="acoes"><a class="btn" href="steam://run/440">Abrir o TF2</a>${btnDiscord('Chamar a galera').replace('class="btn"', 'class="btn sec"')}</div>
</article>
${servidores.filter((s) => s.tipo !== 'proprio').map((s) => s.tipo === 'rede' ? `<article class="srv">
<div class="modo"><span class="tag">${esc(s.modo)}</span><span class="tag r">${esc(s.regiao)}</span></div>
<h3>${esc(s.nome)}</h3>
<p>${esc(s.descricao)}</p>
<div class="acoes">${ext(s.link, `${ic('externo')}${esc(s.rotulo)}`, 'btn')}</div>
</article>` : `<article class="srv">
<div class="modo"><span class="tag">${esc(s.modo)}</span><span class="tag r">${esc(s.regiao)}</span></div>
<h3>${esc(s.nome)}</h3>
<p>${esc(s.descricao)}</p>
<div class="ip"><code>${esc(s.endereco)}</code><button type="button" data-copiar="connect ${esc(s.endereco)}" aria-label="Copiar comando de conexão para ${esc(s.nome)}">Copiar</button></div>
<div class="acoes"><a class="btn" href="steam://connect/${esc(s.endereco)}">Conectar</a>${s.pagina ? ext(s.pagina, s.pagina.includes('varq.net') ? 'Status do servidor' : 'Site do servidor', 'btn sec') : ''}</div>
</article>`).join('\n')}
<article class="srv vazio"><span class="dia d-y" aria-hidden="true"></span><h3>Indica um servidor?</h3><p>Conhece um servidor brasileiro bom e sem toxicidade? Manda no Discord que a gente testa.</p>${btnDiscord('Indicar no Discord')}</article>
</div>
</div></section>
<section class="band" aria-labelledby="h-comp"><div class="w">
<h2 id="h-comp">Pra jogar competitivo</h2>
<p class="lead">Quer sair do casual e conhecer a cena? Começa por aqui.</p>
<div class="grade">
${competitivo.map((c) => `<article class="srv comp">
<div class="modo"><span class="tag v">Competitivo</span><span class="tag r">América do Sul</span></div>
<h3>${esc(c.nome)}</h3>
<p>${esc(c.descricao)}</p>
<div class="acoes">${ext(c.site, `${ic('externo')}Acessar ${esc(c.rotulo)}`, 'btn')}</div>
</article>`).join('\n')}
</div>
</div></section>
<section class="band alt" aria-labelledby="h-como"><div class="w dois">
<div class="bloco"><h2 id="h-como">Como entrar</h2><ol class="lista-num"><li>Abra o TF2 e ative o console em Opções › Avançado</li><li>Copie o comando de um servidor acima</li><li>Aperte a tecla do console (~), cole e dê Enter</li></ol></div>
<div class="bloco"><h3>Pelo botão</h3><p class="lead">O botão Conectar abre a Steam e entra direto no servidor. Se o navegador perguntar, permita abrir a Steam.</p></div>
</div></section>`,
});

// Preços
const precos = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/data/precos.json'), 'utf8'));
const REF_BRL = precos.chave.steamBRL / precos.chave.bptfRef;
const brl = (v) => v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sinal = (v) => v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), 1)}%`;
const difTxt = (d) => d >= 100 ? `Steam ${num(d / 100 + 1, 1)}× mais caro` : d > 0 ? `Steam ${sinal(d)}` : `Steam ${sinal(d)}`;
const QCLASS = (q) => 'q-' + q.toLowerCase().replace(/[^a-z]/g, '');
const CATIC = { 'Tintas': 'cat-tinta', 'Chaves': 'cat-chave', 'Ferramentas': 'cat-ferr', 'Kits': 'cat-kit', 'Cosméticos': 'cat-chapeu', 'Armas': 'cat-arma', 'Provocações': 'cat-taunt', 'Caixas': 'cat-caixa', 'Tintas de guerra': 'cat-tinta' };
// Busca em português: palavras comuns traduzidas para o termo em inglês do nome do item
const PT_TERMOS = [[/\bkey\b/i, 'chave'], [/\bhat\b|\bcap\b|fedora|helmet|beanie|crown/i, 'chapéu'], [/taunt/i, 'provocação dança'], [/paint/i, 'tinta'], [/\b(case|crate)\b/i, 'caixa'], [/tag/i, 'etiqueta'], [/ticket/i, 'ingresso bilhete'], [/knife/i, 'faca'], [/wrench/i, 'chave inglesa'], [/shotgun/i, 'escopeta'], [/rocket launcher/i, 'lança-foguetes lança foguetes'], [/scattergun/i, 'espingarda'], [/minigun/i, 'metralhadora giratória'], [/medi gun/i, 'arma médica'], [/sniper rifle/i, 'rifle de precisão'], [/flame ?thrower/i, 'lança-chamas lança chamas'], [/grenade launcher/i, 'lança-granadas lança granadas'], [/stickybomb/i, 'lança-bombas adesivas'], [/revolver/i, 'revólver'], [/goggles|glasses/i, 'óculos'], [/head\b/i, 'cabeça'], [/beard/i, 'barba'], [/backpack/i, 'mochila'], [/reel/i, 'rolo filme'], [/pink/i, 'rosa'], [/lime/i, 'verde limão'], [/gold/i, 'ouro dourado'], [/team spirit/i, 'espírito de equipe'], [/hue/i, 'cor'], [/kit\b/i, 'kit'], [/war paint/i, 'tinta de guerra']];
const PT_QUAL = { Strange: 'estranho estranha', Unique: 'único única', Vintage: 'clássico', Genuine: 'genuíno', Haunted: 'assombrado', Unusual: 'incomum', "Collector's": 'de colecionador' };
Object.assign(IC, {
  'cat-tinta': '<path d="M6 8h12v10a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z"/><path d="M6 8c0-3 12-3 12 0M12 4v4"/>',
  'cat-chave': '<circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M16 16l2-2M18 18l2-2"/>',
  'cat-ferr': '<path d="M4 7h11l5 5-5 5H4z"/><circle cx="8" cy="12" r="1.5"/>',
  'cat-kit': '<rect x="4" y="7" width="16" height="12" rx="2"/><path d="M9 7V5h6v2M12 11v4M10 13h4"/>',
  'cat-chapeu': '<path d="M7 15V8a5 3 0 0 1 10 0v7"/><path d="M3 16c4 2 14 2 18 0"/>',
  'cat-arma': '<path d="M3 10h13l3-2v6l-3-2H9l-2 5H4l1-5H3z"/>',
  'cat-taunt': '<circle cx="12" cy="5" r="2"/><path d="M12 7v6M8 21l4-8 4 8M5 10l7-1 7-3"/>',
  'cat-caixa': '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  'estrela': '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  'busca': '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
});
const spark = (serie) => {
  if (!serie || serie.length < 2) return '<span class="spark vazio">histórico em formação</span>';
  const min = Math.min(...serie), max = Math.max(...serie), w = 96, h = 28, r = max - min || 1;
  const pts = serie.map((v, i) => `${(i / (serie.length - 1) * w).toFixed(1)},${(h - 2 - (v - min) / r * (h - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
};
const linhaItem = (it) => {
  const trocaBRL = it.bptfRef != null ? it.bptfRef * REF_BRL : null;
  const ehChave = it.nome === 'Mann Co. Supply Crate Key';
  const temSteam = it.steamBRL != null;
  const dif = trocaBRL && temSteam && !ehChave ? (it.steamBRL / trocaBRL - 1) * 100 : null;
  const preco = temSteam ? it.steamBRL : trocaBRL;
  const busca = [it.nome, it.nomePT, it.categoria, it.qualidade, PT_QUAL[it.qualidade], ...PT_TERMOS.filter(([re]) => re.test(it.nome)).map(([, t]) => t), it.novo ? 'novo lançamento' : ''].filter(Boolean).join(' ').toLowerCase();
  return `<li class="item" data-id="${esc(it.id)}" data-busca="${esc(busca)}" data-q="${esc(it.qualidade)}" data-cat="${esc(it.categoria)}"${it.novo ? ' data-novo=""' : ''} data-ord="${it._ord}" data-steam="${temSteam ? it.steamBRL : ''}" data-preco="${preco ?? 0}" data-ref="${it.bptfRef ?? ''}" data-vol="${it.steamVolume24h}" data-var="${it.var7d}" data-dif="${dif == null ? '' : dif.toFixed(1)}" data-steamurl="${urlSegura(it.steamUrl)}" data-bptfurl="${urlSegura(it.bptfUrl)}">
<button type="button" class="abrir" aria-label="Ver detalhes de ${esc(it.nome)}"></button>
<span class="ic-item">${it.icone ? `<img src="${asset('img/itens/' + it.id + '.png')}" width="44" height="44" alt="" loading="lazy">` : ic(CATIC[it.categoria] || 'cat-caixa')}</span>
<span class="nome"><b class="${QCLASS(it.qualidade)}">${esc(it.nome)}</b><small>${it.novo ? '<i class="selo-novo">Novo</i>' : ''}${it.nomePT ? esc(it.nomePT) + ' · ' : ''}${esc(it.categoria)} · ${esc(it.qualidade)}</small></span>
<span class="col steam"><small>Steam</small>${temSteam ? `<b data-v="${it.steamBRL}">${brl(it.steamBRL)}</b><small class="liq">${it.steamVolume24h.toLocaleString('pt-BR')} vendas/dia</small>` : '<b class="fora">Fora do Mercado</b><small>só na troca</small>'}</span>
<span class="col troca"><small>Troca</small><b data-v="${trocaBRL ?? ''}">${trocaBRL ? brl(trocaBRL) : it.qualidade === 'Unusual' ? 'varia' : '—'}</b><small>${it.bptfRef != null ? num(it.bptfRef) + ' ref' : it.qualidade === 'Unusual' ? 'por efeito' : 'sem preço'}</small></span>
<span class="col dif">${dif == null ? `<small>${ehChave ? 'Base da cotação' : temSteam ? 'Sem comparação' : 'Só na troca'}</small>` : `<svg class="bar-dif" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="6" rx="3" class="fundo"/><rect width="${Math.max(Math.min(Math.abs(dif), 100), 3).toFixed(0)}" height="6" rx="3" class="${dif > 0 ? 'mais' : 'menos'}"/></svg><small>${difTxt(dif)}</small>`}</span>
<span class="col var ${it.var7d > 0 ? 'up' : it.var7d < 0 ? 'down' : ''}">${it.spark && it.spark.length >= 2 ? `${spark(it.spark)}<small>${sinal(it.var7d)} 7d</small>` : '<small>histórico em formação</small>'}</span>
<button type="button" class="fav" data-fav="${esc(it.id)}" aria-pressed="false" aria-label="Favoritar ${esc(it.nome)}">${ic('estrela')}</button>
</li>`;
};
const top = (arr, f, n = 5) => [...arr].sort(f).slice(0, n);
const destaque = (titulo, lista, val, vazio = 'Sem dados ainda.') => `<article class="dest"><h3>${titulo}</h3>${lista.length ? '' : `<p class="dest-vazio">${vazio}</p>`}<ol>${lista.map((it) => `<li><button type="button" data-abrir="${esc(it.id)}"><span class="${QCLASS(it.qualidade)}">${esc(it.nome)}</span><b>${val(it)}</b></button></li>`).join('')}</ol></article>`;
// Ordem "mais vendidos": a popularidade do Mercado da Steam e, depois, as vendas do dia
precos.itens.sort((a, b) => (a.popular ?? 1e9) - (b.popular ?? 1e9) || b.steamVolume24h - a.steamVolume24h).forEach((it, i) => { it._ord = i; });
const comTroca = precos.itens.filter((i) => i.bptfRef != null);
const precoItem = (i) => (i.steamBRL != null ? brl(i.steamBRL) : i.bptfRef != null ? brl(i.bptfRef * REF_BRL) : '—');
const cats = [...new Set(precos.itens.map((i) => i.categoria))];
const quals = [...new Set(precos.itens.map((i) => i.qualidade))];
const atual = new Date(precos.atualizado).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const elencoSprite = fs.readFileSync(path.join(__dirname, 'src/assets/img/elenco-simbolos.svg'), 'utf8').replace('<svg ', '<svg class="sr" aria-hidden="true" focusable="false" ');
paginas['jogos/cade-o-spy'] = pagina({
  slug: 'jogos/cade-o-spy',
  titulo: 'Cadê o Spy? Mini game de TF2 para o celular',
  descricao: 'Mini game da comunidade JATF2: todos os mercenários parecem do seu time e um deles é o Spy disfarçado. Ache o Spy antes de tomar um backstab e bata seu recorde.',
  corpo: `<header class="band pontos jogo-cab"><div class="w">
<div class="cab-pag"><a class="voltar" href="${link('jogos')}">← Todos os mini games</a>
<h1>Cadê o <span class="am">Spy?</span></h1>
<p class="lead">Todo mundo parece do seu time. Um deles não é. Ache o Spy antes de tomar um backstab.</p></div>
</div></header>

<section class="band jogo-sec" aria-labelledby="h-jogo"><div class="w">
<h2 id="h-jogo" class="sr">Jogar Cadê o Spy?</h2>
${elencoSprite}
<div id="spy">

<div class="spy-tela" id="spy-home">
<ul class="spy-regras">
<li><b>1</b><span>Todos os mercenários são da mesma classe. O Spy está disfarçado entre eles.</span></li>
<li><b>2</b><span>Procure quem pisca ou balança fora do ritmo e toque nele antes do tempo acabar.</span></li>
<li><b>3</b><span>Fogo amigo ou backstab custa uma vida. Você tem 3. O Pyro queima metade dos suspeitos, 2 vezes por partida.</span></li>
</ul>
<ul class="spy-elenco" id="spy-cast" aria-label="Elenco"></ul>
<div class="spy-acao">
<button class="btn" id="spy-go" type="button">${ic('play')}Jogar</button>
<div class="spy-recorde">Recorde<strong id="spy-bestHome">0</strong></div>
</div>
</div>

<div class="spy-tela" id="spy-play" hidden>
<div class="spy-hud">
<div><span class="k">Rodada</span><span class="v" id="spy-round">1</span></div>
<div class="mid"><span class="k">Pontos</span><span class="v" id="spy-score">0</span></div>
<div class="right"><span class="k">Vidas</span><span class="spy-lives" id="spy-lives"></span></div>
</div>
<p class="spy-who" id="spy-who"></p>
<div class="spy-timer" id="spy-timer" role="progressbar" aria-label="Tempo da rodada"><i id="spy-bar"></i></div>
<div class="spy-frame"><div class="spy-arena" id="spy-arena"></div></div>
<div class="spy-barra">
<p class="spy-msg" id="spy-msg" role="status" aria-live="polite"></p>
<button class="spy-hint" id="spy-hint" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3.5 2.2-5 2.4-8.2C10.6 8 11.8 9.2 12 11c1.3-2.3 1.6-5.3 0-9z" fill="#F7B500"/></svg><span id="spy-hintTxt">Pyro ×2</span></button>
</div>
</div>

<div class="spy-tela" id="spy-over" hidden>
<h2 id="spy-overTitle">Eliminado</h2>
<p class="spy-sub" id="spy-overSub"></p>
<div class="spy-res">
<div><span class="k">Pontos</span><span class="v" id="spy-oScore">0</span></div>
<div><span class="k">Spies achados</span><span class="v" id="spy-oWins">0</span></div>
<div class="rec"><span class="k" id="spy-oRecK">Recorde</span><span class="v" id="spy-oBest">0</span></div>
</div>
<div class="spy-fim-acoes">
<button class="btn" id="spy-again" type="button">Jogar de novo</button>
<button class="btn sec" id="spy-copy" type="button">Copiar resultado</button>
</div>
<textarea id="spy-share" readonly hidden aria-label="Resultado para copiar"></textarea>
</div>

</div>
<div class="spy-extra">
<p class="nota">Personagens da JATF2, inspirados nas funções do TF2. O recorde fica salvo só neste aparelho.</p>
${btnDiscord('Mandar meu placar no Discord')}
</div>
</div></section>`,
});

const JOGOS = [
  { slug: 'jogos/cade-o-spy', nome: 'Cadê o Spy?', char: 'faca', tags: ['Reflexo', '2 min'], desc: 'Todos os mercenários parecem do seu time e um deles é o Spy disfarçado. Ache antes do tempo acabar.', cta: 'Jogar Cadê o Spy?' },
  { slug: 'jogos/carga', nome: 'Empurra a Carga', char: 'sanduiche', tags: ['Corrida', '1 min'], desc: 'Escolha um mercenário e empurre a carga até o ponto final. Os obstáculos pioram e a velocidade só sobe.', cta: 'Jogar Empurra a Carga' },
];
paginas.jogos = pagina({
  slug: 'jogos',
  titulo: 'Mini games de TF2 para o celular',
  descricao: 'Mini games da comunidade JATF2 para jogar no celular: ache o Spy disfarçado e empurre a carga até o ponto final com o seu mercenário.',
  corpo: `<header class="band pontos jogo-cab"><div class="w">
<div class="cab-pag"><span class="kicker"><i aria-hidden="true"></i>Mini games</span>
<h1>Jogue com a <span class="am">JATF2</span></h1>
<p class="lead">Jogos rápidos de TF2 feitos pela comunidade, para passar o tempo no celular enquanto a próxima partida não começa. Escolha um.</p></div>
</div></header>

<section class="band jogo-sec" aria-labelledby="h-jogos"><div class="w">
<h2 id="h-jogos" class="sr">Escolha um jogo</h2>
${elencoSprite}
<div class="grade">
${JOGOS.map((j) => `<a class="card jogo" href="${link(j.slug)}"><span class="ic"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#c-${j.char}"/></svg></span><h3>${j.nome}</h3><p>${j.desc}</p><span class="tags">${j.tags.map((t) => `<span>${t}</span>`).join('')}</span><span class="seta">${j.cta}</span></a>`).join('\n')}
<div class="card breve"><span class="ic">${ic('jogo')}</span><h3>Mais jogos em breve</h3><p>Tem ideia de mini game? Conta pra gente no Discord.</p></div>
</div>
</div></section>`,
});

paginas['jogos/carga'] = pagina({
  slug: 'jogos/carga',
  titulo: 'Empurra a Carga: mini game de TF2 para o celular',
  descricao: 'Mini game da comunidade JATF2: escolha um mercenário, empurre a carga até o ponto final, pule os obstáculos e aguente a velocidade que só aumenta.',
  corpo: `<header class="band pontos jogo-cab"><div class="w">
<div class="cab-pag"><a class="voltar" href="${link('jogos')}">← Todos os mini games</a>
<h1>Empurra a <span class="am">Carga</span></h1>
<p class="lead">Escolha um mercenário e empurre a carga até o ponto final. A trilha acelera, os obstáculos pioram e cada um tem um truque.</p></div>
</div></header>

<section class="band jogo-sec" aria-labelledby="h-jogo"><div class="w">
<h2 id="h-jogo" class="sr">Jogar Empurra a Carga</h2>
${elencoSprite}
<div id="carga">

<div class="cg-tela" id="cg-pick">
<div class="cg-resumo"><span class="cg-resumo-ic" id="cg-selIc"></span><div><b id="cg-selNome"></b><p id="cg-selDica"></p></div></div>
<div class="cg-acao">
<button class="btn" id="cg-go" type="button">${ic('play')}Empurrar!</button>
<div class="cg-recorde">Recorde<strong id="cg-best">0</strong></div>
</div>
<ul class="cg-elenco" id="cg-elenco" aria-label="Escolha quem empurra a carga"></ul>
<p class="nota">Toque na tela ou aperte espaço para pular. Passe pelos pontos A, B e C até o ponto final. Cada batida custa uma vida.</p>
</div>

<div class="cg-tela" id="cg-play" hidden>
<div class="cg-hud">
<div><span class="k">Vidas</span><span class="cg-vidas" id="cg-vidas"></span></div>
<div class="mid"><span class="k">Distância</span><span class="v" id="cg-dist">0 m</span></div>
<div class="right"><span class="k">Velocidade</span><span class="v" id="cg-vel">×1.0</span></div>
</div>
<div class="cg-trilho" aria-hidden="true"><i id="cg-fill"></i><b class="m a">A</b><b class="m b">B</b><b class="m c">C</b><b class="m f">F</b></div>
<div class="cg-palco" id="cg-palco"><canvas id="cg-canvas" role="img" aria-label="Mercenário empurrando a carga numa trilha com obstáculos. Toque para pular."></canvas></div>
<div class="cg-barra"><p class="nota">Toque na tela para pular.</p><button class="btn sec" id="cg-pause" type="button">Pausar</button></div>
</div>

<div class="cg-tela" id="cg-over" hidden>
<h2 id="cg-overTitle">A carga parou</h2>
<p class="cg-sub" id="cg-overSub"></p>
<div class="cg-res">
<div><span class="k">Pontos</span><span class="v" id="cg-oPts">0</span></div>
<div><span class="k">Distância</span><span class="v" id="cg-oDist">0 m</span></div>
<div><span class="k">Tempo</span><span class="v" id="cg-oTempo">0:00</span></div>
<div><span class="k">Vidas que sobraram</span><span class="v" id="cg-oVidas">0</span></div>
<div class="rec"><span class="k" id="cg-oRecK">Recorde</span><span class="v" id="cg-oBest">0</span></div>
</div>
<div class="cg-fim-acoes">
<button class="btn" id="cg-again" type="button">Jogar de novo</button>
<button class="btn sec" id="cg-troca" type="button">Trocar de mercenário</button>
<button class="btn sec" id="cg-copy" type="button">Copiar resultado</button>
</div>
<textarea id="cg-share" readonly hidden aria-label="Resultado para copiar"></textarea>
</div>

</div>
<div class="cg-extra">
<p class="nota">Personagens da JATF2, inspirados nas funções do TF2. O recorde fica salvo só neste aparelho.</p>
${btnDiscord('Mandar meu placar no Discord')}
</div>
</div></section>`,
});

paginas.precos = pagina({
  slug: 'precos',
  titulo: 'Preços de itens de TF2 em reais: Steam × backpack.tf',
  descricao: 'Compare o preço de itens de Team Fortress 2 no Mercado da Steam (em reais) e no backpack.tf (em ref e chaves). Chave do dia, histórico, maiores altas e calculadora de ref para reais.',
  corpo: `<header class="band pontos topo-precos"><div class="w">
<div class="cab-pag"><span class="kicker"><i aria-hidden="true"></i>Preços de itens</span>
<h1>Quanto vale o seu <span class="am">item</span></h1>
<p class="lead">Steam e backpack.tf lado a lado, em reais, dólar, ref e chaves. Descubra onde sai mais barato antes de comprar ou trocar.</p></div>
<div class="ticker" aria-label="Mercado hoje">
<div><small>Chave na Steam</small><b>${brl(precos.chave.steamBRL)}</b><span><span class="${precos.chave.var7d >= 0 ? 'up' : 'down'}">${sinal(precos.chave.var7d)} 7d</span>${precos.chave.steamUSD ? ` · US$ ${num(precos.chave.steamUSD)}` : ''}</span></div>
<div><small>Chave no backpack.tf</small><b>${num(precos.chave.bptfRef)} ref</b><span>troca entre jogadores</span></div>
<div><small>1 ref vale</small><b>${brl(REF_BRL)}</b><span>pela chave da Steam</span></div>
<div><small>Atualizado</small><b class="pq">${esc(atual)}</b><span>${precos.itens.length} itens acompanhados</span></div>
</div>
${precos.exemplo ? '<p class="aviso-exemplo"><b>Dados de exemplo.</b> Os preços desta página são ilustrativos enquanto a coleta automática não é ligada.</p>' : ''}
</div></header>

<section class="band alt" aria-labelledby="h-dest"><div class="w">
<h2 id="h-dest" class="sr">Destaques</h2>
<div class="destaques">
${destaque('Mais vendidos na Steam', top(precos.itens.filter((i) => i.steamBRL != null), (a, b) => a._ord - b._ord), (i) => `${i.steamVolume24h.toLocaleString('pt-BR')}/dia`)}
${destaque('Lançamentos', top(precos.itens.filter((i) => i.novo), (a, b) => a._ord - b._ord), precoItem, 'Os itens novos aparecem aqui assim que ganham preço.')}
${destaque('Maiores altas em 7 dias', top(precos.itens.filter((i) => i.var7d != null), (a, b) => b.var7d - a.var7d), (i) => sinal(i.var7d), 'Volta quando a página tiver uma semana de histórico.')}
${destaque('Mais baratos na troca', top(comTroca.filter((i) => i.nome !== 'Mann Co. Supply Crate Key' && i.steamBRL != null), (a, b) => (b.steamBRL / (b.bptfRef * REF_BRL)) - (a.steamBRL / (a.bptfRef * REF_BRL))), (i) => difTxt((i.steamBRL / (i.bptfRef * REF_BRL) - 1) * 100))}
</div>
</div></section>

<section class="band" aria-labelledby="h-tab"><div class="w">
<div class="tab-cab"><h2 id="h-tab">Todos os itens</h2><p class="nota">Toque num item para ver o histórico de 90 dias.</p></div>
<div class="ferramentas">
<label class="campo-busca"><span class="sr">Buscar item</span>${ic('busca')}<input id="busca" type="search" placeholder="Buscar: chave, Team Captain, provocação, tinta rosa..." autocomplete="off"></label>
<div class="linha-filtros">
<div class="chips" role="group" aria-label="Categoria"><button type="button" class="chip on" data-cat="">Todos</button>${cats.map((c) => `<button type="button" class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}${precos.itens.some((i) => i.novo) ? '<button type="button" class="chip" data-cat="__novo">Lançamentos</button>' : ''}<button type="button" class="chip" data-cat="__fav">${ic('estrela')}Favoritos</button></div>
<label class="sel">Qualidade<select id="qualidade"><option value="">Todas</option>${quals.map((q) => `<option>${esc(q)}</option>`).join('')}</select></label>
<label class="sel">Ordenar<select id="ordem"><option value="vol">Mais vendidos</option><option value="steam-desc">Mais caros</option><option value="steam-asc">Mais baratos</option><option value="var">Maior alta 7d</option><option value="dif">Maior diferença Steam × troca</option></select></label>
<div class="moeda" role="group" aria-label="Mostrar valores em"><button type="button" data-moeda="brl" aria-pressed="true">R$</button><button type="button" data-moeda="ref" aria-pressed="false">ref</button><button type="button" data-moeda="usd" aria-pressed="false">US$</button><button type="button" data-moeda="chave" aria-pressed="false">chaves</button></div>
</div>
</div>
<p class="nota limite-dados">A lista traz os 120 itens mais populares da Steam, os lançamentos e clássicos da comunidade, não o Mercado inteiro: a Steam limita as consultas. Preços atualizados uma vez por dia. <a href="#h-metodo">Entenda</a></p>
<p class="nota" aria-live="polite" id="contagem">${precos.itens.length} itens</p>
<ol class="itens" id="itens" data-refbrl="${REF_BRL}" data-chaveref="${precos.chave.bptfRef}" data-usdbrl="${precos.chave.steamUSD ? precos.chave.steamUSD / precos.chave.steamBRL : ''}">
${precos.itens.map(linhaItem).join('\n')}
</ol>
<div class="mais-wrap"><button type="button" id="mais" class="btn sec" hidden>Mostrar mais</button></div>
<p id="vazio" class="vazio-busca" hidden>Nenhum item encontrado. Não achou o que procura? Pede no Discord que a gente adiciona.</p>
<p class="nota leg-dif"><b>Steam +38%</b> quer dizer que o item custa 38% a mais na Steam do que na troca entre jogadores (backpack.tf), já convertido em reais pela chave do dia.</p>
</div></section>

<section class="band alt" aria-labelledby="h-calc"><div class="w dois">
<div class="bloco"><h2 id="h-calc">Calculadora</h2><p class="lead">Converta entre chaves, ref, reais e dólares com a cotação do dia.</p>
<p class="nota">1 chave = ${num(precos.chave.bptfRef)} ref no backpack.tf = ${brl(precos.chave.steamBRL)} na Steam${precos.chave.steamUSD ? ` = US$ ${num(precos.chave.steamUSD)} na Steam em dólar` : ''}.</p></div>
<div class="calc">
<label>Chaves<input id="c-chave" type="number" inputmode="decimal" min="0" step="0.01" value="1"></label>
<label>Ref<input id="c-ref" type="number" inputmode="decimal" min="0" step="0.11" value="${precos.chave.bptfRef}"></label>
<label>Reais (R$)<input id="c-brl" type="number" inputmode="decimal" min="0" step="0.01" value="${precos.chave.steamBRL}"></label>${precos.chave.steamUSD ? `<label>Dólares (US$)<input id="c-usd" type="number" inputmode="decimal" min="0" step="0.01" value="${precos.chave.steamUSD}"></label>` : ''}
</div>
</div></section>

<section class="band" aria-labelledby="h-golpe"><div class="w">
<h2 id="h-golpe">Trocar sem cair em golpe</h2>
<div class="grade">
<article class="card"><span class="dia d-y"></span><h3>Nunca passe sua API key</h3><p>Site que pede sua chave da API da Steam pode desviar suas trocas. Em caso de dúvida, revogue a chave nas configurações da Steam.</p></article>
<article class="card"><span class="dia d-g"></span><h3>Confira o endereço</h3><p>backpack.tf e steamcommunity.com são os únicos endereços certos. Link parecido no privado é golpe.</p></article>
<article class="card"><span class="dia d-b"></span><h3>Leia a proposta inteira</h3><p>Antes de confirmar no celular, confira item por item. Golpista troca o item na última hora.</p></article>
<article class="card"><span class="dia d-v"></span><h3>Bom demais? Desconfie</h3><p>Ninguém dá chave de graça. Pergunta no Discord da JATF2 antes de fechar negócio.</p></article>
</div>
</div></section>

<section class="band alt cta-com" aria-labelledby="h-cta"><div class="w dois">
<div class="bloco"><h2 id="h-cta">Troca com a galera</h2><p class="lead">Quer saber se o preço é justo, achar alguém pra trocar ou mostrar seu unusual novo? A resenha acontece no Discord da JATF2.</p><div class="acoes">${btnDiscord()}</div></div>
<div class="bloco" id="h-metodo"><h3>De onde vêm os números</h3><ul class="lista-ok"><li>Steam: preço mediano de venda em reais e vendas nas últimas 24 horas, do Mercado da Comunidade</li><li>Troca: preço sugerido pelo backpack.tf, convertido em reais pela chave do dia</li><li>Dólar: pela cotação que a própria Steam usa, comparando o preço da chave em reais e em dólar</li><li>Histórico: guardado pela JATF2 a cada atualização</li></ul>
<h3>Por que nem todo item aparece</h3><ul class="lista-ok"><li>A Steam não oferece uma lista completa de preços e limita quantas consultas cada site pode fazer por minuto. Por isso a página acompanha uma seleção, não o Mercado inteiro</li><li>A seleção junta os 120 itens mais populares do Mercado no dia, os 15 lançamentos mais recentes e clássicos escolhidos pela JATF2</li><li>Os preços são atualizados uma vez por dia, de manhã. Durante o dia o valor real no Mercado pode mudar</li><li>Itens fora do Mercado (como muitas provocações) mostram só o preço da troca. Unusuals e tintas de guerra variam por efeito e desgaste, então podem aparecer sem preço de troca</li></ul><p class="nota">Preço é referência, não recomendação de compra ou venda. Dados de mercado da Steam e da comunidade do backpack.tf, sem vínculo com a Valve.</p></div>
</div></section>

<dialog id="det" class="det" aria-labelledby="det-nome">
<div class="det-in">
<button type="button" class="fechar" data-fechar aria-label="Fechar">×</button>
<header><span class="ic-item" id="det-ic"></span><div><h2 id="det-nome"></h2><small id="det-sub"></small></div></header>
<div class="det-num">
<div><small>Steam</small><b id="det-steam"></b><span id="det-liq"></span></div>
<div><small>Troca (backpack.tf)</small><b id="det-troca"></b><span id="det-ref"></span></div>
<div><small>Diferença</small><b id="det-dif"></b><span id="det-dif-txt"></span></div>
</div>
<figure class="graf"><figcaption><span class="leg"><i class="l-steam"></i>Steam</span><span class="leg"><i class="l-troca"></i>Troca</span><span class="nota">90 dias, em reais</span></figcaption><div class="graf-area"><svg id="det-graf" role="img" aria-label="Histórico de preço"></svg><div class="tip" id="det-tip" hidden></div></div></figure>
<div class="acoes"><a id="det-steam-url" class="btn sec pq" href="#" target="_blank" rel="noopener noreferrer">${ic('externo')}Mercado Steam</a><a id="det-bptf-url" class="btn sec pq" href="#" target="_blank" rel="noopener noreferrer">${ic('externo')}backpack.tf</a>${btnDiscord('Perguntar no Discord').replace('class="btn"', 'class="btn pq"')}</div>
</div>
</dialog>`,
});
// 404
const pagina404 = pagina({
  slug: '404', titulo: 'Página não encontrada', descricao: 'Essa página não existe no site da JATF2.',
  corpo: cabPag('Erro 404', 'Ponto <span class="am">perdido</span>', 'Essa página não existe ou mudou de lugar. Respawn na página inicial?', `<div class="acoes"><a class="btn" href="${link('')}">Voltar ao início</a>${btnDiscord()}</div>`),
}).replace(/<link rel="canonical"[^>]*>\n/, '<meta name="robots" content="noindex">\n');

// ---------- escrita ----------
fs.rmSync(OUT, { recursive: true, force: true });
const escrever = (rel, txt) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); };
const copiar = (de, para) => fs.cpSync(path.join(__dirname, de), path.join(OUT, para), { recursive: true });

copiar('src/assets', 'assets');
copiar('src/data', 'data');
for (const [slug, html] of Object.entries(paginas)) escrever(PREVIEW ? `${slug.replace(/\//g, '-') || 'index'}.html` : `${slug ? slug + '/' : ''}index.html`, html);
escrever('404.html', pagina404);
escrever('assets/img/favicon.svg', logo('simbolo'));
escrever('site.webmanifest', JSON.stringify({
  name: 'JATF2', short_name: 'JATF2', lang: 'pt-BR', start_url: '/', display: 'standalone', background_color: '#121214', theme_color: '#121214',
  icons: [{ src: '/assets/img/icone-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/img/icone-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));

if (!PREVIEW) {
  escrever('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);
  escrever('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...PAGINAS, ...JOGOS].map((p) => `  <url><loc>${canon(p.slug)}</loc><lastmod>${HOJE}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  copiar('src/_headers', '_headers');
}
console.log(`Site gerado em ${path.relative(process.cwd(), OUT) || '.'}/ (${Object.keys(paginas).length} páginas + 404)`);

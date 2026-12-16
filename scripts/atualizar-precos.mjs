// Atualiza a página de preços da JATF2 com dados reais.
//   node scripts/atualizar-precos.mjs
// Gera src/data/precos.json, acrescenta o dia em src/data/historico.json
// e baixa o ícone de cada item novo para src/assets/img/itens/.
//
// Fontes:
//   - Mercado da Comunidade Steam (público): itens mais negociados do TF2 e preço em reais
//   - backpack.tf (precisa de chave): preços da troca entre jogadores e valor da chave em ref
//     A chave fica no segredo BACKPACK_TF_KEY do GitHub e NUNCA vai para o site.
//
// Itens acompanhados, juntando três listas:
//   1. data/itens-precos.json, escolhidos à mão (clássicos que a galera procura)
//   2. os mais populares do Mercado da Steam agora (STEAM_TOP, 120 por padrão)
//   3. os lançamentos: itens mais novos do TF2 que já têm preço na troca
// Limites: a Steam bloqueia quem pede rápido demais, então o script espera entre
// as consultas. Com uns 170 itens leva uns 12 minutos.
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ARQ_PRECOS = path.join(RAIZ, 'src/data/precos.json');
const ARQ_HIST = path.join(RAIZ, 'src/data/historico.json');
const DIR_ICONES = path.join(RAIZ, 'src/assets/img/itens');
const KEY = process.env.BACKPACK_TF_KEY;
if (!KEY) throw new Error('Falta o segredo BACKPACK_TF_KEY no GitHub (Settings > Secrets and variables > Actions).');
const QTD = Number(process.env.QTD_ITENS || 300);   // limite de segurança de itens por rodada
const DIAS_HIST = 365;
const STEAM_TOP = Number(process.env.STEAM_TOP || 120);  // populares da Steam
const NOVIDADES = Number(process.env.NOVIDADES || 15);    // lançamentos
const CHAVE = 'Mann Co. Supply Crate Key';
const UA = { 'User-Agent': 'JATF2-precos/1.0 (+https://jatf2.pages.dev)' };

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const numBR = (s) => (s ? Number(String(s).replace(/[^\d,]/g, '').replace(',', '.')) : NaN);
const numUS = (s) => (s ? Number(String(s).replace(/[^\d.]/g, '')) : NaN);
const slug = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function pegar(url, tentativas = 3, extra = {}) {
  for (let i = 0; i < tentativas; i++) {
    const r = await fetch(url, { headers: { ...UA, ...extra } });
    if (r.status === 429) { await espera(60_000); continue; }
    if (!r.ok) throw new Error(`${r.status} em ${url.replace(/key=[^&]+/, 'key=***')}`);
    return r.json();
  }
  throw new Error(`Muitas tentativas: ${url.replace(/key=[^&]+/, 'key=***')}`);
}

// ---------- qualidade e categoria a partir do nome/tipo da Steam ----------
const QUALIDADES = [['Strange', 11], ['Unusual', 5], ['Genuine', 1], ['Vintage', 3], ['Haunted', 13], ["Collector's", 14]];
function qualidade(nome) {
  for (const [q, idx] of QUALIDADES) if (nome.startsWith(q + ' ')) return { q, idx, base: nome.slice(q.length + 1) };
  return { q: 'Unique', idx: 6, base: nome };
}
function categoria(nome, tipo = '') {
  const t = tipo.toLowerCase();
  if (nome === CHAVE || /\bkey$/i.test(nome)) return 'Chaves';
  if (/taunt/i.test(nome) || t.includes('taunt')) return 'Provocações';
  if (/war paint/i.test(nome) || t.includes('war paint')) return 'Tintas de guerra';
  if (/kit\b/i.test(nome) || t.includes('kit')) return 'Kits';
  if (/(case|crate|reel|munition|package)/i.test(nome) || /(crate|case|supply|package)/.test(t)) return 'Caixas';
  if (t.includes('tool') || /(tag|ticket|paint can|strange part|strangifier)/i.test(nome)) return 'Ferramentas';
  if (/(hat|misc|cosmetic|apparel|vest|glasses|badge|medal|beard|hair|mask|shoes|pants|coat|shirt|gloves|belt|backpack|bandana|cape|cap\b|helmet|headwear|cosmetic)/.test(t)) return 'Cosméticos';
  return 'Armas';
}

// ---------- Steam ----------
// Lista escolhida à mão: data/itens-precos.json. O nome tem que ser igual ao do
// Mercado da Steam (em inglês). Nome errado é ignorado.
function listaItens() {
  const lista = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/itens-precos.json'), 'utf8'));
  if (!lista.some((i) => i.nome === CHAVE)) lista.unshift({ nome: CHAVE, categoria: 'Chaves' });
  return lista.slice(0, QTD);
}
// Populares: a busca do Mercado novo (a mesma que a página da Steam usa), 30 por página,
// em ordem de popularidade. Em português para o nome traduzido e o preço em reais,
// em inglês para o tipo do item (que decide a categoria).
async function buscaSteam(start, l) {
  const qp = JSON.stringify([{ appid: 440, filters: {}, price: { eCurrency: 7 }, accessoryFilters: {}, start }]);
  const d = await pegar(`https://steamcommunity.com/market/actions?q=Search&l=${l}&qp=${encodeURIComponent(qp)}`, 3,
    { 'Accept-Language': l === 'brazilian' ? 'pt-BR,pt;q=0.9' : 'en-US,en;q=0.9' });
  return d?.data?.results || [];
}
async function topSteam() {
  const lista = [];
  try {
    for (let start = 0; start < STEAM_TOP; start += 30) {
      const pt = await buscaSteam(start, 'brazilian'); await espera(2500);
      const en = await buscaSteam(start, 'english'); await espera(2500);
      const tipos = new Map(en.map((r) => [r.strHash, r.asset_description?.type || '']));
      for (const r of pt) {
        if (!r.strHash) continue;
        lista.push({
          nome: r.strHash, nomePT: r.asset_description?.market_name || r.asset_description?.name || '',
          tipo: tipos.get(r.strHash) || '', icon: r.asset_description?.icon_url || '',
          minBRL: numBR(r.strMinSellSubtotal), aVenda: r.cSellOrders || 0, popular: lista.length + 1,
        });
      }
      if (pt.length < 30) break;
    }
  } catch (e) { console.warn('Populares da Steam indisponíveis hoje (segue só com a lista fixa):', e.message); }
  return lista.slice(0, STEAM_TOP);
}
async function precoSteam(nome, moeda = 7) {
  // currency=7 = Real brasileiro, currency=1 = Dólar americano
  const d = await pegar(`https://steamcommunity.com/market/priceoverview/?appid=440&currency=${moeda}&market_hash_name=${encodeURIComponent(nome)}`);
  const p = d.median_price || d.lowest_price;
  return { brl: moeda === 1 ? numUS(p) : numBR(p), volume: Number(String(d.volume || '0').replace(/\D/g, '')) || 0 };
}

// ---------- backpack.tf ----------
async function backpack() {
  // WebAPI key (parâmetro "key"), NÃO o token de usuário. A resposta pode vir dentro de "response" ou não.
  const p = await pegar(`https://backpack.tf/api/IGetPrices/v4?raw=1&key=${encodeURIComponent(KEY)}`);
  const c = await pegar(`https://backpack.tf/api/IGetCurrencies/v1?key=${encodeURIComponent(KEY)}`);
  const pr = p.response ?? p;
  const cr = c.response ?? c;
  if (pr.success === 0 || cr.success === 0) throw new Error(`backpack.tf recusou: ${pr.message || cr.message}`);
  const moedas = cr.currencies;
  const chave = Array.isArray(moedas) ? moedas.find((m) => m.name === 'Mann Co. Supply Crate Key' || m.single === 'key') : moedas?.keys;
  const chaveRef = chave?.price?.value_raw ?? chave?.price?.value ?? null;
  return { itens: pr.items || null, chaveRef };
}
// Acha o item no backpack.tf mesmo com diferença de "The", maiúsculas e "Taunt: The".
let bpIndice = null;
function achaBp(bp, base) {
  if (!bp) return null;
  if (bp[base]) return bp[base];
  bpIndice ??= new Map(Object.keys(bp).map((k) => [k.toLowerCase(), k]));
  const variantes = [base, base.replace(/^The /, ''), `The ${base}`, base.replace(/^Taunt: The /, 'Taunt: '), base.replace(/^Taunt: (?!The )/, 'Taunt: The ')];
  for (const v of variantes) { const k = bpIndice.get(v.toLowerCase()); if (k) return bp[k]; }
  return null;
}
// Lançamentos: no TF2 cada item novo ganha um número de catálogo (defindex) maior.
// Pega os mais altos que já têm preço na troca.
const FORA_NOVIDADES = /(war paint|unusualifier|strangifier|killstreak|fabricator|chemistry set|festivizer|australium|kit\b|collector)/i;
function novidades(bp, chaveRef) {
  if (!bp) return [];
  const cand = [];
  for (const [nome, v] of Object.entries(bp)) {
    const def = Math.max(0, ...[].concat(v?.defindex ?? []).map(Number).filter(Number.isFinite));
    if (!def || FORA_NOVIDADES.test(nome)) continue;
    const idx = precoTroca(bp, chaveRef, nome, 6) != null ? 6 : precoTroca(bp, chaveRef, nome, 11) != null ? 11 : null;
    if (idx == null) continue;
    cand.push({ nome: idx === 11 ? `Strange ${nome}` : nome, def });
  }
  return cand.sort((a, b) => b.def - a.def).slice(0, NOVIDADES).map((c) => c.nome);
}
function precoTroca(bp, chaveRef, base, idx) {
  const reg = achaBp(bp, base)?.prices?.[idx]?.Tradable?.Craftable;
  const p = Array.isArray(reg) ? reg[0] : reg?.[0];
  if (!p) return null;
  const v = p.value_raw ?? p.value;
  if (p.currency === 'metal') return v;
  if (p.currency === 'keys' && chaveRef) return p.value * chaveRef;
  return null;
}

// ---------- ícones (guardados no próprio site: nada carrega da Steam no navegador) ----------
async function icone(id, iconUrl) {
  if (!iconUrl) return false;
  const arq = path.join(DIR_ICONES, `${id}.png`);
  if (fs.existsSync(arq)) return true;
  try {
    const r = await fetch(`https://community.fastly.steamstatic.com/economy/image/${iconUrl}/96fx96f`, { headers: UA });
    if (!r.ok) return false;
    fs.mkdirSync(DIR_ICONES, { recursive: true });
    fs.writeFileSync(arq, Buffer.from(await r.arrayBuffer()));
    return true;
  } catch { return false; }
}

// ---------- execução ----------
const hoje = new Date().toISOString().slice(0, 10);
const { itens: bp, chaveRef } = await backpack();
const populares = await topSteam();
const novos = new Set(novidades(bp, chaveRef));
// Junta as três listas sem repetir: a lista fixa primeiro, depois populares e lançamentos.
const juntos = new Map();
for (const it of listaItens()) juntos.set(it.nome, { ...it });
for (const p of populares) juntos.set(p.nome, { ...juntos.get(p.nome), ...p, categoria: juntos.get(p.nome)?.categoria });
const chaveNome = (n) => n.toLowerCase().replace(/^(strange |unique )?/, '$1').replace(/\bthe /g, '').replace(/\s+/g, ' ').trim();
const novosNorm = new Set([...novos].map(chaveNome));
const jaTem = new Set([...juntos.keys()].map(chaveNome));
for (const n of novos) if (!jaTem.has(chaveNome(n))) { juntos.set(n, { nome: n, novoSemTipo: true }); jaTem.add(chaveNome(n)); }
const lista = [...juntos.values()].slice(0, QTD);
console.log(`Itens: ${lista.length} (${populares.length} populares da Steam, ${novos.size} lançamentos)`);
const saida = [];
let chaveBRL = null;

for (const it of lista) {
  let steam;
  try { steam = await precoSteam(it.nome); } catch (e) {
    console.warn(it.nome, e.message); await espera(4000);
    steam = { brl: it.minBRL, volume: 0 };   // sem o preço médio, usa o menor preço da busca
  }
  await espera(3500);
  if (!Number.isFinite(steam.brl) && Number.isFinite(it.minBRL)) steam = { brl: it.minBRL, volume: steam.volume || 0 };
  const { q, idx, base } = qualidade(it.nome);
  const id = slug(it.nome);
  const temSteam = Number.isFinite(steam.brl);
  if (it.nome === CHAVE) chaveBRL = steam.brl;
  const ref = it.nome === CHAVE ? chaveRef : (q === 'Unusual' ? null : precoTroca(bp, chaveRef, base, idx));
  // Muitos itens (provocações e chapéus da loja) não são vendidos no Mercado: ficam só com o preço da troca.
  if (!temSteam && ref == null) { console.warn('Sem preço na Steam nem no backpack.tf (nome certo?):', it.nome); continue; }
  const temIcone = await icone(id, it.icon);
  saida.push({
    id, nome: it.nome, nomePT: it.nomePT && it.nomePT !== it.nome ? it.nomePT : undefined,
    popular: it.popular || undefined, novo: novosNorm.has(chaveNome(it.nome)) || undefined,
    qualidade: q, categoria: it.categoria || (it.novoSemTipo && categoria(it.nome, '') === 'Armas' ? 'Cosméticos' : categoria(it.nome, it.tipo || '')),
    steamBRL: temSteam ? steam.brl : null, steamVolume24h: temSteam ? steam.volume : 0,
    bptfRef: ref != null ? Math.round(ref * 100) / 100 : null,
    icone: temIcone,
    steamUrl: `https://steamcommunity.com/market/listings/440/${encodeURIComponent(it.nome)}`,
    bptfUrl: `https://backpack.tf/stats/${encodeURIComponent(q)}/${encodeURIComponent(base)}/Tradable/Craftable`,
  });
}
// Chave em dólar: dá a cotação usada pela própria Steam
let chaveUSD = null;
try { chaveUSD = (await precoSteam(CHAVE, 1)).brl; } catch (e) { console.warn('Chave em USD:', e.message); }
if (!chaveBRL || !saida.length) throw new Error('Coleta falhou: sem preço da chave ou sem itens. Nada foi salvo.');

// Histórico: uma coluna por dia, mantém o último ano
let hist = { datas: [], chaveBRL: [], itens: {} };
try { const h = JSON.parse(fs.readFileSync(ARQ_HIST, 'utf8')); if (!h.exemplo && Array.isArray(h.datas)) hist = h; } catch {}
let col = hist.datas.indexOf(hoje);
if (col === -1) {
  hist.datas.push(hoje); hist.chaveBRL.push(null);
  for (const k in hist.itens) { hist.itens[k].steam.push(null); hist.itens[k].ref.push(null); }
  col = hist.datas.length - 1;
}
hist.chaveBRL[col] = chaveBRL;
for (const it of saida) {
  hist.itens[it.id] ??= { steam: hist.datas.map(() => null), ref: hist.datas.map(() => null) };
  hist.itens[it.id].steam[col] = it.steamBRL;
  hist.itens[it.id].ref[col] = it.bptfRef;
}
if (hist.datas.length > DIAS_HIST) {
  const corte = hist.datas.length - DIAS_HIST;
  hist.datas = hist.datas.slice(corte); hist.chaveBRL = hist.chaveBRL.slice(corte);
  for (const k in hist.itens) { hist.itens[k].steam = hist.itens[k].steam.slice(corte); hist.itens[k].ref = hist.itens[k].ref.slice(corte); }
}

// Variação e minigráfico a partir do histórico
const varDias = (serie, d) => {
  const atual = serie.at(-1); const antes = serie[serie.length - 1 - d];
  return atual != null && antes ? Math.round((atual / antes - 1) * 1000) / 10 : null;
};
for (const it of saida) {
  // sem Steam, a variação e o minigráfico usam o preço da troca
  const s = it.steamBRL != null ? hist.itens[it.id].steam : hist.itens[it.id].ref;
  it.var7d = varDias(s, 7); it.var30d = varDias(s, 30);
  it.spark = s.slice(-30).filter((v) => v != null);
}

fs.writeFileSync(ARQ_HIST, JSON.stringify(hist));
fs.writeFileSync(ARQ_PRECOS, JSON.stringify({
  exemplo: false, atualizado: new Date().toISOString(),
  chave: { steamBRL: chaveBRL, steamUSD: Number.isFinite(chaveUSD) ? chaveUSD : null, bptfRef: chaveRef, var7d: varDias(hist.chaveBRL, 7) },
  itens: saida,
}));
console.log(`${saida.length} itens salvos · chave R$ ${chaveBRL} · ${chaveRef ?? '?'} ref · ${hist.datas.length} dias de histórico`);

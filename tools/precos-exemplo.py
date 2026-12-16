# Gera DADOS DE EXEMPLO para a página de preços (precos.json + historico.json).
# Os valores são ilustrativos. Quando a rotina real rodar (scripts/atualizar-precos.mjs),
# ela sobrescreve estes arquivos com "exemplo": false.
import json, random, datetime, math, pathlib

random.seed(42)
HOJE = datetime.date(2026, 12, 16)
DIAS = 90
CHAVE_BRL, CHAVE_REF, CHAVE_USD = 13.90, 62.33, 2.49
REF_BRL = CHAVE_BRL / CHAVE_REF

# nome, qualidade, categoria, steam R$, volume 24h, preço troca (valor, unidade)
ITENS = [
  ("Mann Co. Supply Crate Key", "Unique", "Chaves", 13.90, 8200, (1, "chaves")),
  ("Tour of Duty Ticket", "Unique", "Ferramentas", 5.20, 1900, (24, "ref")),
  ("Name Tag", "Unique", "Ferramentas", 1.75, 2100, (6.11, "ref")),
  ("Description Tag", "Unique", "Ferramentas", 1.30, 880, (4.33, "ref")),
  ("Paint Can: Team Spirit", "Unique", "Ferramentas", 3.10, 640, (11.33, "ref")),
  ("Strange Part: Kills While Explosive-Jumping", "Unique", "Ferramentas", 7.80, 120, (0.42, "chaves")),
  ("Killstreak Rocket Launcher Kit", "Unique", "Kits", 2.40, 310, (9, "ref")),
  ("Team Captain", "Unique", "Cosméticos", 31.50, 95, (1.6, "chaves")),
  ("Bill's Hat", "Unique", "Cosméticos", 40.00, 40, (2.2, "chaves")),
  ("Towering Pillar of Hats", "Unique", "Cosméticos", 9.50, 160, (0.55, "chaves")),
  ("Earbuds", "Unique", "Cosméticos", 25.00, 70, (1.3, "chaves")),
  ("Max's Severed Head", "Unique", "Cosméticos", 54.00, 22, (3.1, "chaves")),
  ("Fancy Fedora", "Unique", "Cosméticos", 1.20, 420, (3.44, "ref")),
  ("Pyrovision Goggles", "Unique", "Cosméticos", 0.60, 530, (1.88, "ref")),
  ("Killer Exclusive", "Unique", "Cosméticos", 1.40, 260, (2.66, "ref")),
  ("Strange Rocket Launcher", "Strange", "Armas", 2.10, 690, (7.11, "ref")),
  ("Strange Scattergun", "Strange", "Armas", 2.30, 540, (6.88, "ref")),
  ("Strange Minigun", "Strange", "Armas", 1.90, 410, (6.22, "ref")),
  ("Strange Knife", "Strange", "Armas", 1.70, 390, (5.55, "ref")),
  ("Strange Medi Gun", "Strange", "Armas", 2.60, 450, (8.44, "ref")),
  ("Strange Team Captain", "Strange", "Cosméticos", 58.00, 12, (3.4, "chaves")),
  ("Genuine Ap-Sap", "Genuine", "Armas", 7.20, 85, (0.5, "chaves")),
  ("Vintage Merryweather", "Vintage", "Cosméticos", 6.30, 30, (0.38, "chaves")),
  ("Haunted Ghostly Gibus", "Haunted", "Cosméticos", 3.40, 140, (13.55, "ref")),
  ("Taunt: The Conga", "Unique", "Provocações", 28.00, 310, (1.5, "chaves")),
  ("Taunt: Rock, Paper, Scissors", "Unique", "Provocações", 6.80, 460, (0.45, "chaves")),
  ("Taunt: Kazotsky Kick", "Unique", "Provocações", 7.40, 380, (0.5, "chaves")),
  ("Taunt: Mannrobics", "Unique", "Provocações", 10.20, 150, (0.7, "chaves")),
  ("Unusual Taunt: The Conga", "Unusual", "Provocações", 182.00, 6, None),
  ("Winter 2025 Cosmetic Case", "Unique", "Caixas", 0.35, 3100, (1.22, "ref")),
  ("Scream Fortress XVII War Paint Case", "Unique", "Caixas", 0.42, 2600, (1.44, "ref")),
  ("Mann Co. Audition Reel", "Unique", "Caixas", 0.30, 1200, (1.11, "ref")),
]

def slug(s):
    import re, unicodedata
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def passeio(final, vol):
    # série de 90 dias que termina no valor final
    v, out = 1.0, []
    for _ in range(DIAS):
        v *= math.exp(random.gauss(0.0004, vol))
        out.append(v)
    k = final / out[-1]
    return [round(x * k, 2) for x in out]

chave_hist = passeio(CHAVE_BRL, 0.006)
itens, hist = [], {"exemplo": True, "datas": [(HOJE - datetime.timedelta(days=DIAS - 1 - i)).isoformat() for i in range(DIAS)], "chaveBRL": chave_hist, "itens": {}}
for nome, q, cat, steam, vol, troca in ITENS:
    s = slug(nome)
    sh = passeio(steam, 0.012 if steam > 2 else 0.02)
    ref = None
    if troca:
        ref = troca[0] * CHAVE_REF if troca[1] == "chaves" else troca[0]
    th = [round(x / REF_BRL, 2) for x in passeio(ref * REF_BRL, 0.008)] if ref else None
    hist["itens"][s] = {"steam": sh, "ref": th}
    var = lambda serie, d: round((serie[-1] / serie[-1 - d] - 1) * 100, 1)
    itens.append({
        "id": s, "nome": nome, "qualidade": q, "categoria": cat,
        "steamBRL": steam, "steamVolume24h": vol,
        "bptfRef": round(ref, 2) if ref else None,
        "var7d": var(sh, 7), "var30d": var(sh, 30),
        "spark": sh[-30:],
        "steamUrl": "https://steamcommunity.com/market/listings/440/" + nome.replace(" ", "%20").replace("'", "%27"),
        "bptfUrl": "https://backpack.tf/stats/" + q + "/" + nome.replace(q + " ", "", 1).replace(" ", "%20").replace("'", "%27") + "/Tradable/Craftable",
    })

base = pathlib.Path(__file__).resolve().parent.parent / "src" / "data"
json.dump({"exemplo": True, "atualizado": "2026-12-16T12:00:00Z",
           "chave": {"steamBRL": CHAVE_BRL, "steamUSD": CHAVE_USD, "bptfRef": CHAVE_REF, "var7d": round((chave_hist[-1] / chave_hist[-8] - 1) * 100, 1)},
           "itens": itens}, open(base / "precos.json", "w"), ensure_ascii=False)
json.dump(hist, open(base / "historico.json", "w"), ensure_ascii=False)
print(len(itens), "itens de exemplo")

# Gera favicon PNG, ícones do app e a imagem de compartilhamento (og.png) a partir do logo.
# Uso: node build.js && python3 tools/imagens.py   (precisa de cairosvg e das fontes instaladas)
import re, cairosvg, pathlib
d = pathlib.Path('dist'); out = pathlib.Path('src/assets/img'); out.mkdir(parents=True, exist_ok=True)
simb = (d/'assets/img/favicon.svg').read_text()
html = (d/'index.html').read_text()
esc = re.search(r'<div class="logo">(<svg.*?</svg>)</div>', html, re.S).group(1)
inner_s = re.search(r'<svg[^>]*>(.*)</svg>', simb, re.S).group(1)
inner_e = re.search(r'<svg[^>]*>(.*)</svg>', esc, re.S).group(1)
(out/'favicon.svg').write_text(simb)
for n, s in [('favicon-32.png', 32), ('apple-touch-icon.png', 180), ('icone-192.png', 192), ('icone-512.png', 512)]:
    pad = 0 if s == 32 else s * .12
    fundo = '' if s == 32 else f'<rect width="{s}" height="{s}" fill="#121214"/>'
    w = s - 2 * pad
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{s}" height="{s}">{fundo}<svg x="{pad}" y="{pad}" width="{w}" height="{w}" viewBox="-35 0 270 270">{inner_s}</svg></svg>'
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(out/n))
Y, G = '#FFE01B', '#F7B500'
og = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="14" cy="14" r="1.6" fill="#fff" fill-opacity=".07"/></pattern>
<pattern id="h" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="28" fill="{Y}"/><rect x="14" width="14" height="28" fill="#121214"/></pattern></defs>
<rect width="1200" height="630" fill="#121214"/><rect width="1200" height="630" fill="url(#p)"/>
<polyline points="1300,-40 1010,315 1300,670" fill="none" stroke="{Y}" stroke-width="30"/>
<polyline points="1400,-40 1110,315 1400,670" fill="none" stroke="{G}" stroke-width="11" opacity=".7"/>
<svg x="70" y="95" width="320" height="410" viewBox="-8 0 216 276">{inner_e}</svg>
<text x="440" y="200" font-family="Bungee" font-size="64" fill="#F5F3EA">OI, MEU NOME É</text>
<rect x="440" y="238" width="300" height="10" rx="5" fill="{Y}"/>
<text x="440" y="340" font-family="Bungee" font-size="64" fill="{Y}">E EU JOGO TF2</text>
<text x="440" y="440" font-family="Rubik" font-weight="500" font-size="34" fill="#C9C5BB">Aqui todo mundo é rei do servidor</text>
<text x="440" y="490" font-family="Chakra Petch" font-weight="700" font-size="30" fill="#2BC25A">Discord · Twitch · YouTube</text>
<rect y="604" width="1200" height="26" fill="url(#h)"/>
</svg>'''
cairosvg.svg2png(bytestring=og.encode(), write_to=str(out/'og.png'))
print('ok')

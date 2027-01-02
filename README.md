# Site da JATF2

Site estático da comunidade JATF2. Não tem servidor nem banco de dados, só arquivos, e por isso quase não há o que atacar. Ele fica hospedado de graça no Cloudflare Pages.

## Como o projeto se organiza

| Pasta ou arquivo | O que é |
| --- | --- |
| `data/` | **O que você edita no dia a dia**: redes, servidores, HUD, vídeos e linha do tempo |
| `src/assets/` | CSS, JS, fontes e imagens |
| `src/data/precos.json` | Tabela de preços, preenchida pela rotina automática |
| `src/assets/js/spy.js` + `css/jogo.css` | Mini game Cadê o Spy? (página `/jogos/`). Os personagens ficam em `src/assets/img/elenco-simbolos.svg` |
| `src/_headers` | Cabeçalhos de segurança (CSP, HSTS etc.) |
| `build.js` | Gera o site em `dist/` a partir de `data/` |
| `scripts/atualizar-precos.mjs` + `.github/workflows/precos.yml` | Coleta de preços (Steam + backpack.tf) |
| `tools/imagens.py` | Gera de novo o favicon e a imagem de compartilhamento, se o logo mudar |

## Publicar no Cloudflare Pages (uma vez só)

1. Crie um repositório no GitHub (pode ser privado) e suba esta pasta inteira.
2. No painel da Cloudflare, vá em **Workers & Pages › Create › Pages › Connect to Git** e escolha o repositório.
3. Configure o build:
   - Framework preset: **None**
   - Build command: `node build.js`
   - Build output directory: `dist`
4. Clique em **Save and Deploy**. O site sai em `jatf2.pages.dev` (ou um nome parecido, se esse já estiver em uso).
5. Se o endereço for diferente, troque o campo `url` em `data/site.json` e faça commit. Isso corrige canonical, sitemap e as imagens de compartilhamento.

Cada commit no GitHub publica uma versão nova sozinho.

### Domínio próprio (quando quiser)

Em **Custom domains**, adicione `jatf2.com`, que dá para comprar na própria Cloudflare. Depois disso, atualize `url` em `data/site.json`.

### Google

Cadastre o site no [Google Search Console](https://search.google.com/search-console) e envie `https://SEU-ENDERECO/sitemap.xml`.

## Tarefas do dia a dia

- **Novo servidor:** acrescente um bloco em `data/servidores.json`.
- **Endereço do servidor da JATF2 mudou:** em `data/servidores.json`, troque `endereco` e `atualizado` no bloco `proprio`. O endereço 169.254.x.x é da Steam e muda toda vez que o servidor reinicia.
- **Novo Q&A:** acrescente o vídeo em `data/videos.json`. O `id` é o código depois de `youtu.be/`, e `t` é o segundo em que a pergunta começa.
- **Lançar a HUD:**
  1. Publique o .zip em *Releases* do GitHub.
  2. Calcule o hash com `certutil -hashfile jatf2hud.zip SHA256`.
  3. Em `data/hud.json`, preencha `status: "disponivel"`, `versao`, `download` (o link do Release) e `sha256`.
  4. Para cada versão, acrescente uma entrada em `changelog` (`versao`, `data`, `texto`).
- **Ver o site no seu PC antes de publicar:** rode `node build.js` e depois `npx serve dist`.

## Preços

A página de preços lê `src/data/precos.json` e `src/data/historico.json`. Hoje esses arquivos têm **dados de exemplo** (gerados por `tools/precos-exemplo.py`) e a página avisa isso no topo. Para ligar os dados reais:

1. **Ligue o Cloudflare Pages ao GitHub.** O projeto `jatf2` foi criado por upload de arquivo. Para a atualização ser automática, crie um projeto Pages pelo GitHub (Workers & Pages › Create › Pages › Connect to Git). O build é `node build.js` e a pasta de saída é `dist`. Depois, ligue o domínio `jatf2.pages.dev` a ele.
2. **Peça uma chave de API** em backpack.tf/developer.
3. **Guarde a chave no GitHub**, em Settings › Secrets and variables › Actions › New repository secret, com o nome `BACKPACK_TF_KEY`. Ela nunca vai para o site.
4. **Rode a primeira coleta** em Actions › Atualizar preços › Run workflow.

A coleta leva uns 5 minutos. Depois disso, ela roda sozinha todo dia às 6h.

A cada rodada, a coleta faz três coisas:

- Busca na Steam o preço em reais e as vendas do dia de cada item da lista `data/itens-precos.json`. Para acompanhar outro item, acrescente o nome exatamente como aparece no Mercado da Steam (em inglês). Nome errado é ignorado e aparece no registro da rodada.
- Pega o preço de troca e o valor da chave no backpack.tf.
- Guarda o dia no histórico, que mantém até 1 ano, e usa o ícone da categoria de cada item.

Na primeira coleta real, o histórico de exemplo é descartado e o histórico de verdade começa do zero. Os gráficos de 7 e 30 dias aparecem conforme os dias passam.

Itens Unusual mostram só o preço da Steam, porque na troca o preço depende do efeito.

## Segurança (já configurado)

- **CSP restritiva:** só carrega arquivos do próprio site. A única exceção é o player do YouTube em modo sem cookies, que só abre quando a pessoa clica.
- **Fontes no próprio site:** nada é carregado do Google Fonts.
- **Cabeçalhos:** HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy e Permissions-Policy.
- **Sem script inline:** dados de fora entram sempre como texto, nunca como HTML.
- **Links externos:** abrem com `rel="noopener noreferrer"`.

Para conferir depois de publicar, teste o endereço em [securityheaders.com](https://securityheaders.com) e no [PageSpeed Insights](https://pagespeed.web.dev).

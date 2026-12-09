# Portfólio da Beatriz

Site estático (portfólio + currículo) de uma modelista, com visual de caderno de ateliê nas cores da identidade da Beatriz (dois bordôs e creme), elementos de modelagem (fita métrica, pesponto), Adogare no nome e Montserrat nos títulos; nada de cara de revista. Só em português. É **uma página só** (`src/pages/index.astro`), nesta ordem: **sobre** (`#sobre`: retrato, texto curto e CV; a lista de habilidades foi removida a pedido), **moldes** (`#moldes`, `src/components/moldes/SecaoMoldes.astro`: o foco do site, cada peça do croqui ao molde e à peça pronta), **croquis** (`#croquis`, `src/components/croquis/SecaoCroquis.astro`) e **contato** (`#contato`, `src/components/Contato.astro`, que é o rodapé do layout). O menu só tem âncoras. As páginas de coleções, peças e processo foram removidas (estão no histórico do git). Quem edita o conteúdo é o Gabriel, direto nos arquivos (sem CMS). O guia de edição para humanos está em [docs/como-editar-conteudo.md](docs/como-editar-conteudo.md). Specs e planos estão em `docs/superpowers/`.

## Comandos
```bash
npm run dev            # http://localhost:4321
npm run build          # astro check + build (tipos e schemas de conteúdo quebram o build)
npm test               # Vitest (tests/unit)
npx playwright test    # e2e; o webServer faz build + preview em 127.0.0.1:4321
npm run croquis        # gera as imagens da seção de croquis a partir dos originais + paletas (rodar depois de mexer em src/content/{croquis,desenhos,estudos})
npm run paletas        # só paletas e máscaras dos croquis
npm run moldes         # gera molde.jpg (do PDF), croqui.jpg e foto-N.jpg dos moldes (rodar depois de mexer em src/content/moldes)
npm run placeholders   # recria imagens provisórias que faltam (nunca sobrescreve)
```
Antes de dar algo por pronto, rode: `npx astro check`, `npm test` e `npx playwright test`. O Playwright roda dois projetos, `desktop` e `mobile` (Pixel 7), e os testes que valem para um só usam `test.skip(isMobile, ...)`.

## Publicação (Cloudflare)
- **Domínio:** `beatrizchiusi.com.br` (e `www`), registrado no Registro.br em nome da Beatriz, com DNS na Cloudflare. Documentação do domínio fora do repo: `Downloads/beatrizchiusi-setup.md`.
- **Hospedagem:** um Worker só com arquivos estáticos (`wrangler.jsonc`: `name` = `patient-dawn-1154`, `assets.directory` = `./dist`). O nome precisa ser o do Worker que tem o domínio ligado no painel.
- **Deploy automático:** o repositório está conectado ao Worker (Workers Builds). Todo push na `main` roda `npm run build` e `npx wrangler deploy`. Um build quebrado (tipos ou schema) não publica.
- **Endereço oficial:** `site` em `astro.config.mjs` = `https://beatrizchiusi.com.br`. Ele vai no canônico e nas prévias de link; se o oficial passar a ser o `www`, troque ali também.
- **Node do build:** `.node-version` (24).
- **404:** `not_found_handling: "none"`. Rotas antigas (`/sobre`, `/croquis`…) respondem 404, sem cair na página inicial.

## Stack e convenções
- **Versões:** Astro 5 (fixado em 5.18.x), GSAP 3 + ScrollTrigger, sharp. Fontes self-hosted: Montserrat e Inter via `@fontsource-variable`; Adogare (comercial, Storytype Studio) em `public/fonts/adogare.otf`, com `@font-face` em `tokens.css` e preload no layout.
- **Idioma do código:** nomes de variáveis, funções, arquivos, testes e commits em **português**. Siga o estilo do arquivo ao redor.
- **Cores e tipografia:** ficam em `src/styles/tokens.css`, definidas pela Beatriz (`--bordo` #651600, `--bordo-claro` #77190b, `--creme` #f1efe6 = `--papel`; mais `--papel-escuro`, `--tinta`, `--grafite` para texto secundário, `--linha` para separadores finos e `--vermelho-texto`, que hoje é o bordô). Títulos e botões em bordô (o claro em hover, colchetes e fita métrica); o rodapé (contato) é bordô com texto creme, como a frente do cartão. Fontes: `--fonte-nome` (Adogare) só no nome da Beatriz (h1 e logo do menu), `--fonte-display` (Montserrat) nos demais títulos e rótulos, `--fonte-texto` (Inter) no texto. Botões e chips são contornados e arredondados; sem sombras duras nem CAIXA ALTA espaçada.
- **Elementos de modelagem:** a classe `.fita-metrica` (`--h` deitada) em `global.css`, decorativa (`aria-hidden`), e o pesponto (borda tracejada) no retrato e nas imagens dos moldes. A curva francesa foi testada e removida a pedido. Rótulos `.kicker` levam colchetes como no cartão (hoje só WhatsApp, E-mail e LinkedIn no contato; os de cima dos títulos de seção foram removidos a pedido).
- **Conteúdo:** fica em `src/content/` (collections com schema Zod em `src/content.config.ts`), `src/data/site.json` e `public/`. Lógica pura e testável fica em `src/lib/`.
- **Commits:** terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Branches:** o trabalho está na `main`, com remoto `origin` no GitHub (`gabrielfontana/portfolio-beatriz`).

## Animações (`src/scripts/animacoes/`)
- **Módulos:** cada módulo exporta `iniciar(gsap) => limpeza` e usa `gsap.matchMedia` para os breakpoints. O `index.ts` carrega o GSAP só se a página tiver `[data-anim]`, roda em todo `astro:page-load` (ClientRouter) e limpa tudo em `astro:before-swap`.
- **Estado no `<html>`:** `data-animacoes` (`ativas` | `reduzidas` | `sem-alvos`), `data-animacoes-ciclo` e `data-gatilhos`. Nos testes, espere `data-animacoes="ativas"` antes de interagir.
- **Movimento reduzido:** com `prefers-reduced-motion`, nada é animado. Na seção de croquis, as interações continuam funcionando sem animar (troca instantânea, desenho já pronto). Toda animação nova precisa ter esse modo funcionando.

## Moldes (seção `#moldes`, logo depois do sobre)
- **Conteúdo:** uma pasta por peça em `src/content/moldes/` com `molde.dxf` e `molde.pdf` (obrigatórios, exportados do molde.me), `original-croqui.*` e `original-foto-N.*` (nunca alterados) e `index.md` (título = o que a peça é, ex. "Vestido de festa godê com laço"; **nunca** o nome do modelo, como Stefani ou Silvana; ordem; tecido, que só aparece quando há croqui ou foto, num rolo de tecido pequeno (`RoloTecido.astro`, desenho de um rolo com a ponta em espiral) logo embaixo das fotos da peça pronta (ou do croqui, sem fotos), que desenrola o nome para a direita ao clicar (`aria-expanded`, posto pelo `moldes.ts`; o nome também fica no rótulo do botão); `tipo`, `texto`, `croqui` e `resultado` opcionais). As pastas também têm nomes neutros (`vestido-festa`, `vestido-recortes`, `kimono`, `jaqueta`). O DXF e o PDF **não** são publicados.
- **Imagens:** `npm run moldes` (`scripts/gerar-moldes.mjs`) gera, com a marca d'água (`comMarca` do `gerar-croquis.mjs`):
  - `molde.jpg`: a 1ª página do `molde.pdf`, desenhada com o `pdfjs-dist` (devDependency; no Node usa o `@napi-rs/canvas` que vem com ele). É recortada no MESMO enquadramento do desenho do DXF: a escala sai da caixa de todas as linhas do DXF × caixa da tinta no PDF (ignorando 4 px de borda, por causa da moldura de alguns PDFs) e a origem é a caixa do corte menos `MARGEM_MOLDE`. Se as escalas X e Y não baterem (3%), o script para: PDF e DXF são de moldes diferentes;
  - `croqui.jpg` e `foto-N.jpg`: girados pelo EXIF, lado maior de 1800 px. No croqui, o branco em volta do desenho é recortado (`semBrancoEmVolta`, margem de 5%, e a folha nunca fica mais estreita que 3:4: o vestido verde, uma figura só, virava uma tira e parecia cortado no visualizador): a jaqueta vinha deitada numa folha em pé, quase toda em branco. A caixa do desenho é medida à mão (pixel com algum canal < 215, faixa com tinta em >1% da outra direção, faixas finas ignoradas), não com o `trim` do sharp, que parava na moldura fina do vestido de festa e na sombra clara ao lado do vestido verde (a figura ficava torta). Na página, o quadro do croqui tem no mínimo a proporção das fotos (3:4) e o desenho fica em `contain`, centralizado: uma figura só não fica altíssima na coluna.
  - No sharp, `extend` e `extract` (e `composite` + `resize`) na mesma cadeia rodam fora de ordem: use buffers intermediários.
- **Desenho do molde:** não é imagem. `src/lib/molde.ts` (sem imports, como as outras libs lidas pelo Node) lê o DXF no build (`import.meta.glob` com `?raw`) e monta as peças:
  - polilinha fechada que não está dentro de outra = linha de corte; a fechada de dentro (60% dos pontos dentro, porque na dobra ela encosta no corte) = costura;
  - polilinhas abertas (seta do fio, piques e marcações da camada 4) e textos vão para a peça que os contém (ou a mais próxima);
  - o nome da peça é o texto mais perto da quantidade (`2x`, `1x par`); o nome do modelo (comentário `Name:` do DXF) e `Tecido N` são ignorados; os outros textos (DOBRA, LATERAL...) viram anotações;
  - o DXF perde acentos: `acentuar` devolve os de ALÇA, LAÇO, ELÁSTICO e NÓ; `nomeLegivel` expande FR e COST na lista de peças;
  - o y é virado para o SVG e o nome encolhe para caber em peças pequenas (`tamanhoQueCabe`).
- **Tela:** `DesenhoMolde.astro` mostra primeiro o PDF (prova de que foi feito pela Beatriz), com "Molde feito no" + logo do molde.me (`LogoMoldeMe.astro`, ícone SVG do site deles, link para molde.me). O botão "Animar" ("Original" para voltar; `data-modo` `pdf` ↔ `animado`) troca pelo desenho do DXF, empilhado na mesma célula da grade e com o mesmo enquadramento: base de corte (grade), corte contínuo em bordô, costura em pesponto, fio em grafite. Passar o mouse numa peça destaca e mostra o nome embaixo (`data-molde-peca`, `aria-live`); clicar ou tocar fixa. Sem pílulas de peças (removidas a pedido). O desenho animado também leva a marca d'água: `svgMarca` (do `marca.ts`) aninhada por cima das peças (`[data-marca]`, sem cliques). Sem script, fica só o PDF (o botão nasce `hidden`).
- **Ampliar:** croqui, PDF do molde e fotos são links (`[data-ampliar]`, href = imagem grande) que o `moldes.ts` abre no MESMO visualizador dos croquis (`abrirVisualizador`), **cada imagem sozinha**, sem carrossel (a pedido: o molde é bem maior que as fotos e passar de um para o outro ficava estranho). As imagens grandes ficam em `data-folhas` no `article` (croqui, molde, fotos; `data-ampliar` é a posição), montado no `SecaoMoldes.astro`; molde em até 2000 px para a lupa. Com o molde animado, o link do PDF não amplia nem navega (`tabindex=-1`, `pointer-events: none`). Sem script, o link abre a imagem.
- **Subtítulo:** curto, numa linha só a partir de 768 px (`nowrap`).
- **Títulos:** cada um numa linha só; no celular o h3 encolhe com a tela (`(100vw - 5.5rem) / 16`).
- **Processo:** etapas numeradas e ligadas por um pesponto (por cima no computador, descendo pela esquerda no celular). Só aparecem as etapas que existem (o Kimono não tem croqui). Sem croqui, o molde fica largo à esquerda e a peça pronta estreita à direita (`etapas--sem-croqui`). No computador, croqui e fotos ficam `sticky` ao lado do molde.
- **Animação:** ao virar animado, `src/scripts/moldes.ts` põe `.molde--desenhar` (recomeça a cada troca): as linhas de corte são traçadas todas ao mesmo tempo por cima das do PDF (`pathLength="1"`), com o PDF inteiro por baixo; só então o PDF some, no MESMO tempo (1,3 s + 0,6 s) em que papel, costura, fio e nomes aparecem por cima. Se o PDF sumir antes, os detalhes somem e voltam e o molde parece recomeçar (há teste para isso). O SVG tem `position: relative; z-index: 1`: com a opacidade do PDF em transição, o PDF vira contexto de empilhamento e seria pintado por cima do SVG, escondendo o traçado. As animações usam `both` e só existem sem movimento reduzido (aí a troca é direta). Marca `data-moldes="pronto"` no `<html>` para os testes.

## Croquis (seção `#croquis` da página)
Spec: `docs/superpowers/specs/2026-10-04-croquis-provador-design.md` (escrita quando croquis era a página `/croquis`). A seção tem três partes: **Sketchbook** (provador), **À mão** (desenho ao vivo + mural) e **Estudos** (leitura guiada). Abas presas abaixo do menu levam a cada uma. Elas são `sticky` dentro do `<section data-pagina-croquis>`, então só aparecem enquanto os croquis estão na tela. Títulos: h1 é o nome da Beatriz, "Croquis" é h2 e as três partes são h3. Nenhum nome de pasta aparece no site.

- **Originais vs. gerados:**
  - O conteúdo de `src/content/{croquis,desenhos,estudos}/` guarda o `original*.*`, que **nunca é alterado**.
  - `npm run croquis` (`scripts/gerar-croquis.mjs`, que roda o de paletas no fim) **regera** `croqui.jpg`, `folha-N.jpg`, `lapis.png`, `tempo.png` e `prancha.jpg`. Nunca toca em originais nem em `index.md`.
  - Toda imagem gerada leva a **marca d'água** "Beatriz Chiusi" (`src/lib/marca.ts`, nome em `site.json` → `nomeCompleto`), gravada no arquivo para vir junto em "salvar como".
  - No Windows, o script precisa de `sharp.cache(false)`.
- **Libs importadas pelo Node:** `paleta.ts`, `croquis.ts`, `marca.ts`, `alinhamento.ts` e `ao-vivo.ts` (todas em `src/lib`) são importadas direto pelo Node 24 (type stripping). Por isso **não podem ter imports** e só aceitam sintaxe TS apagável (nada de `enum`, `namespace` ou parameter properties).
- **sharp com 1 canal:** em entrada raw de 1 canal, `.blur()`, `.greyscale()` e `.resize()` podem devolver 3 canais. Leia `info.channels` (veja `cru()` no script).
- **Provador:**
  - **Alinhamento:**
    - Cada look tem `pose` (`a`, `b` ou `c`), e looks da mesma pose formam um manequim.
    - O script recorta o branco, escala a figura para 1400 px de altura e centraliza pela cabeça (média das colunas escuras nos 7% de cima) num quadro de 1000×1500. Assim a roupa troca "no mesmo corpo".
  - **Empilhamento:**
    - Cada look é um `CroquiCard` (`[data-croqui]`), e o `destaque-cor.ts` funciona sem mudança.
    - Com o script, `.provador--ativo` empilha os looks: o `article` vira `display: contents`, os palcos ficam na mesma célula da grade e as paletas embaixo.
    - Os looks guardados ficam `inert`.
    - Sem JS, tudo aparece em grade.
  - **Troca de look:**
    - A roupa cai com borda esfumada: máscara 3× mais alta animando `mask-position`, mais o desfoque e o brilho.
    - Voltar faz o caminho ao contrário, de baixo para cima.
    - A cor selecionada se solta na troca.
    - Com movimento reduzido, a troca é instantânea.
  - **Palco:** tem fundo próprio (papel), e as imagens usam `mix-blend-mode: multiply` dentro dele. Assim o look de cima cobre o de baixo por inteiro.
  - **Tamanho:** só o palco é limitado pela altura da tela (`54vh`, ou `50svh` no celular), para a paleta e as setas caberem. No celular, os manequins ficam um embaixo do outro, porque o arraste lateral troca a roupa.
- **Paleta:** de 1 a 4 cores **principais**. A regra está em `src/lib/paleta.ts` (`medirCores`, `ehPrincipal`) e só vale cor que:
  - cobre ≥5% da roupa;
  - mantém ≥0,5% depois de uma erosão de 3 px a 600 px de largura.
  - O teste `tests/unit/croquis-conteudo.test.ts` mede as paletas publicadas. O script de paletas nunca altera uma paleta já escrita e apaga as máscaras órfãs.
  - **Hex no YAML:** sempre **entre aspas**.
- **Desenho ao vivo (`aoVivo: true`):**
  - **Camadas:** o script gera `lapis.png` (com marca) e `tempo.png`, um mapa em que R = lápis e G = marcador, em 700×990. O canvas mistura as camadas com `pintarQuadro`.
  - **Dois gatilhos, uma vez só:** as fichas entram com 12% visível; o desenho começa com 35% e leva ~2 s.
  - **No fim:** a imagem final (com marca) volta no lugar do canvas.
  - **Mesa de luz:** vai de ponta a ponta porque a seção `#a-mao` é larga (não usar `100vw`, que causa rolagem lateral). Ela tem `overflow: clip`, porque as fichas esperam fora da tela.
- **Mural** (antigo varal; o componente ainda se chama `Varal.astro` e o seletor é `[data-varal]`):
  - Quadro de cortiça clara nos tons do site (creme rosado, moldura bordô suave) com as folhas presas por alfinete ou fita crepe, um pouco tortas (giros fixos, sem sorteio). Tudo fica à mostra, em colunas CSS (`columns`), sem rolagem lateral. As folhas ficam paradas e já aparecem com a cor (sem efeito de grafite ao rolar); só se endireitam ao passar o mouse.
  - Os rascunhos (`tipo: rascunho`) vão por último, numa grade própria embaixo dos coloridos, e **sem** o filtro de grafite, que apagava os traços leves.
  - Sem etiqueta por desenho, porque os títulos são nomes de pasta.
  - **Colunas:** nada pode sair do topo de um item (alfinete e fita têm `top` positivo). Senão, o navegador desenha a sobra no pé da coluna anterior.
  - Folha deitada usa a proporção da imagem.
- **Visualizador** (`<dialog>` único):
  - **Abertura:** a folha voa da origem até o centro e a origem fica `visibility: hidden` até fechar. A página fica atrás, desfocada.
    - **Sem esticar:** `sobreAOrigem` usa a MESMA escala nos dois eixos (a que cobre a origem) e um `clip-path: inset(...)` que repete o corte da foto na página (`object-fit: cover` e o `object-position` dela). O recorte abre junto com o voo. Escalas diferentes em x e y achatavam as fotos da peça pronta ao abrir e ao fechar (há teste).
    - Abre na hora: se a imagem grande ainda não decodificou, mostra a imagem da própria folha que já está pintada na página (mural ou mesa) e troca pela grande quando ela fica pronta. Sem imagem na tela, espera a grande (limite de 0,7 s), porque trocar o `src` de uma `<img>` deixa a imagem anterior na tela até a nova chegar. Passar o mouse sobre um desenho (`[data-folhas]`) já pré-carrega as folhas grandes.
    - Ao fechar, o visualizador é esvaziado (sem `src`).
    - Durante o voo de volta, o `<dialog>` deixa de ser modal (`close()` + `show()`, classe `visor--saindo`, sem cliques), para a página já responder. Abrir outro croqui nesse meio-tempo termina o voo na hora (`vooDeVolta.finish()`) e abre o novo.
  - **Ritmo:** abrir e folhear duram o mesmo (`VOO_MS = TROCA_MS`, 1 s) e usam as mesmas curvas macias, no mural e na mesa de luz (é o mesmo visualizador). Fechar (botão, clique fora ou Esc) é mais rápido, `FECHAR_MS` (~0,5 s), a pedido. Nos testes, espere o fim com `esperarVoo(page)`, não com tempo fixo.
  - **Navegação:** a próxima folha espia atrás da atual, há miniaturas, arraste e as setas do documento. A seta de avançar (`[data-proxima-seta]`) fica presa no palco, ao lado da pilha, e não se mexe com a folha; a posição vem de `--ar`, que fica no palco (a mesa herda).
    - A troca é um baralho (~1 s), com tudo opaco. Avançando, a carta de cima (cópia `[data-folha-velha]`) é puxada para a esquerda por cima e, no meio, passa para baixo do monte (`z-index` nos keyframes). A carta que espiava parte da MESMA pose torta (lida do `transform` computado da "próxima") e endireita aos poucos. Voltando, é o inverso.
    - A "próxima" já mostra a folha seguinte por baixo da carta que vem para a frente: ela aparece espiando quando a carta sai da frente.
    - Cada troca também espera a imagem decodificar. A cópia da carta que sai (`[data-folha-velha]`) só entra na tela depois que as imagens dela decodificam (um `<img>` recém-clonado pinta em branco por um quadro), e as miniaturas são montadas uma vez por abertura (recriá-las a cada troca piscava).
  - **Fechar em outra folha:** `abrirVisualizador(…, aoFechar)` avisa o índice final. O mural põe essa folha no topo da pilha (`porNoTopo` em `varal.ts`, `data-topo` no grupo) antes do voo de volta, e reabrir o grupo começa nela. Sem `aoFechar` (fichas do desenho ao vivo), a folha esmaece em vez de voar.
  - **Lupa:** fica acima da folha (`z-index`). No toque, liga ao segurar o dedo e fica acima dele; perto do topo da tela passa para baixo (`.abaixo`). Segurar o dedo abriria o menu da imagem do celular (e cancelaria o toque): o palco barra o `contextmenu` durante o toque e tem `-webkit-touch-callout: none`; com o mouse, o botão direito continua normal.
  - **Página travada:** aberto (modal), `html:has(#visualizador:modal)` tem `overflow: hidden`, para a página de trás não rolar (senão a folha voltava para um lugar fora da tela), e `scrollbar-gutter: stable`, para ela não pular para o lado. A calha fica só nessa regra: no `html` sempre, ela sobrava onde a barra não aparece (o Chromium dos testes esconde as barras, e a página encolhia 15 px).
  - **Telas baixas:** o palco é um contêiner (`container-type: size`) e `--mesa-w` tem teto de `90cqh`, para a folha nunca passar para trás das miniaturas (notebook com a barra do navegador). Com `max-height: 520px` (celular deitado), topo e base afinam, miniaturas e régua ficam numa linha e a dica some.
  - **Miniaturas:** nascem com `width`/`height` da folha. Sem isso a fileira não tinha altura até as imagens chegarem: o voo media a folha grande demais e, ao carregar, a base crescia e a folha pulava.
- **Estudos:**
  - Os pontos ficam em % da imagem. O quadro tem largura calculada pela proporção (com teto de altura), para o ponto ficar sobre a anotação. O teto também desconta o menu e as abas (`100svh - --altura-menu - 9rem`), para prancha e botões caberem em notebooks baixos, e o `scroll-margin-top` do `.estudo` põe a prancha aproximada logo abaixo deles.
  - **Nenhuma anotação aparece na tela:** nem texto, nem pontos. Os pontos (`x`, `y`) ficam escondidos e só dizem para onde o zoom vai a cada "Próximo". O `texto` de cada anotação continua no conteúdo, mas não é exibido (só um contador para leitores de tela).
- **Scripts:** `src/scripts/croquis/` (`index.ts` + módulos). Rodam em `astro:page-load`, limpam em `astro:before-swap` e marcam `data-croquis="pronto"` no `<html>` para os testes.

## Armadilhas conhecidas
- **Atualizar volta ao começo:** a pedido, atualizar a página (também no celular) vai para o topo e tira a âncora da URL: um `<script is:inline>` no `<head>` do `Revista.astro`, antes do `<ClientRouter />`, zera `scrollX`/`scrollY` do `history.state` (senão o ClientRouter reaplica a rolagem) e faz `replaceState` sem o `#`. **Voltar/avançar** continua restaurando a rolagem: o navegador a aplica com o layout sem JS (todos os looks em grade, página muito mais alta) e, quando o provador empilha os looks, a página encolhe; por isso `src/scripts/croquis/index.ts` reaplica `history.state.scrollY` na primeira montagem, só em `back_forward`.
- **Rolagem restaurada nos testes:** reabrir a mesma URL na mesma aba do Playwright restaura a rolagem anterior. Para testar vários tamanhos de tela, abra uma aba nova (`context.newPage()`).
- **Menu preso só em tela larga e alta:** no celular em pé (`max-width: 767px`) e em tela baixa (`max-height: 500px`, celular deitado) o menu rola junto (`Navegacao.astro`), senão menu e abas cobriam um quarto da tela. `abas.ts` usa a mesma media query para medir `--altura-menu`: mude as duas juntas.
- **Toque sintético nos testes:** no Chromium, o primeiro toque depois de um arraste feito com `Input.dispatchTouchEvent` (CDP) é engolido, até numa página vazia. Não é bug do site: nos testes, use eventos de ponteiro sintéticos (como `arrastar` no `croquis.spec.ts`) ou dê um toque de descarte.
- **Bash do Windows:**
  - Heredoc com `\\` vira `\`. Para arquivos com barras invertidas, use a ferramenta Write.
  - Use `MSYS_NO_PATHCONV=1` quando um argumento começar com `/`.
- **npm 11:** bloqueia install scripts. As ferramentas funcionam mesmo assim.
- **Lighthouse local:** precisa da URL do antivírus Kaspersky bloqueada, senão a injeção dele derruba a nota.

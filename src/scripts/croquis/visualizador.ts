import { lerFolhas, ouvir, reduzido, type FolhaVisor, type Limpeza } from './comum';

/** Troca de folha como num baralho: devagar (~1 s), cada carta com curva macia. */
const TROCA_MS = 1000;
/** Voo de abrir: o mesmo ritmo e as mesmas curvas do folhear. */
const VOO_MS = TROCA_MS;
/** Voo de fechar (botão, clique fora ou Esc): mais rápido, para sair sem esperar. */
const FECHAR_MS = 520;
/** Até onde a carta é puxada para a esquerda antes de mudar de camada (fora do monte, inclinada). */
const FORA = 'translateX(-72%) translateY(-2%) rotate(-9deg)';
/** Carta guardada embaixo do monte: no centro, um pouco menor (coberta pela de cima). */
const NO_MONTE = 'scale(.94)';
const PUXAR = 'cubic-bezier(.35,0,.25,1)';
const GUARDAR = 'cubic-bezier(.45,0,.2,1)';
const TRAZER = 'cubic-bezier(.4,0,.2,1)';
/** Espera a imagem estar pronta para pintar, sem travar se ela demorar. */
const ESPERA_MAX = 700;

const carregadas = new Map<string, Promise<void>>();
/** Imagens grandes já decodificadas (prontas para pintar sem espera). */
const prontas = new Set<string>();
function carregar(src: string): Promise<void> {
  let p = carregadas.get(src);
  if (!p) {
    const img = new Image();
    img.src = src;
    p = img.decode().then(
      () => void prontas.add(src),
      () => {},
    );
    carregadas.set(src, p);
  }
  return p;
}

/** Imagem da própria folha que já está pintada na página (no mural ou na mesa), para abrir sem esperar. */
function imagemNaTela(el?: HTMLElement): string | null {
  const img = el?.querySelector<HTMLImageElement>('img');
  return img && img.complete && img.naturalWidth > 0 ? img.currentSrc || img.src : null;
}
const ZOOM = 2.6;

/**
 * Chamado ao fechar com a folha que estava na tela. Quem abriu pode pôr essa folha no lugar da origem
 * (o mural põe a folha no topo da pilha) e devolve true; aí o voo de volta pousa nela.
 */
export type AoFechar = (indice: number) => boolean;

let abrirAtual: ((folhas: FolhaVisor[], indice: number, origem?: HTMLElement, aoFechar?: AoFechar) => void) | null = null;

/**
 * Abre o visualizador com as folhas de um grupo, a partir do elemento tocado (para o voo).
 * Devolve false se a página não tem visualizador (quem chamou segue o link, por exemplo).
 */
export function abrirVisualizador(folhas: FolhaVisor[], indice: number, origem?: HTMLElement, aoFechar?: AoFechar): boolean {
  if (!abrirAtual) return false;
  abrirAtual(folhas, indice, origem, aoFechar);
  return true;
}

/** Inclinação acumulada da origem (giro da folha no mural + rotação da folha), em graus. */
function anguloDe(el: HTMLElement): number {
  let soma = 0;
  for (let e: HTMLElement | null = el; e && e !== document.body; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.rotate && cs.rotate !== 'none') soma += parseFloat(cs.rotate);
    if (cs.transform && cs.transform !== 'none') {
      const m = new DOMMatrix(cs.transform);
      soma += (Math.atan2(m.b, m.a) * 180) / Math.PI;
    }
  }
  return soma;
}

export function iniciar(raiz: HTMLElement): Limpeza {
  const achado = raiz.querySelector<HTMLDialogElement>('#visualizador');
  if (!achado) return () => {};
  const visor: HTMLDialogElement = achado;
  const $ = <T extends HTMLElement>(s: string) => visor.querySelector<T>(s)!;
  const fundo = $('[data-fundo]');
  const palco = $('[data-palco]');
  const mesa = $('[data-mesa]');
  const folha = $('[data-folha]');
  const traco = $<HTMLImageElement>('[data-traco]');
  const cor = $<HTMLImageElement>('[data-cor]');
  const proxima = $<HTMLButtonElement>('[data-proxima]');
  const seta = $<HTMLButtonElement>('[data-proxima-seta]');
  const miniaturas = $('[data-miniaturas]');
  const contador = $('[data-contador]');
  const corte = $<HTMLInputElement>('[data-corte]');
  const corteRotulo = $('[data-corte-rotulo]');
  const lupa = $('[data-lupa]');
  const controles = Array.from(visor.querySelectorAll<HTMLElement>('[data-controle]'));

  let folhas: FolhaVisor[] = [];
  let atual = 0;
  let origem: HTMLElement | null = null;

  function aplicarCorte() {
    folha.style.setProperty('--corte', `${corte.value}%`);
    folha.dataset.corte = corte.value;
  }

  function mostrar() {
    const f = folhas[atual];
    const n = folhas.length;
    contador.textContent = n > 1 ? `Folha ${atual + 1} de ${n}` : '';
    // no palco: a mesa herda, e a seta usa para ficar ao lado da folha
    palco.style.setProperty('--ar', `${f.largura} / ${f.altura}`);
    traco.src = f.src;
    cor.src = f.src;
    cor.alt = f.alt;
    // traço ↔ cor só faz sentido em folha colorida
    traco.hidden = !f.colorido;
    corteRotulo.hidden = !f.colorido;
    corte.value = '100';
    aplicarCorte();
    proxima.hidden = n < 2;
    seta.hidden = n < 2;
    if (n > 1) proxima.querySelector('img')!.src = folhas[(atual + 1) % n].src;
    miniaturas.hidden = n < 2;
    // as miniaturas são montadas uma vez por abertura: recriá-las a cada troca fazia a fileira piscar
    Array.from(miniaturas.children).forEach((b, j) => b.setAttribute('aria-current', String(j === atual)));
  }

  function montarMiniaturas() {
    miniaturas.replaceChildren(
      ...(folhas.length < 2
        ? []
        : folhas.map((g, j) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('aria-label', `Folha ${j + 1}`);
            const img = document.createElement('img');
            // a proporção já vale antes de a imagem chegar: sem ela a fileira nascia sem altura e, ao
            // carregar, a base crescia e a folha aberta pulava (e encolhia em telas baixas) depois do voo
            img.width = g.largura;
            img.height = g.altura;
            img.src = g.mini;
            img.alt = '';
            b.append(img);
            return b;
          })),
    );
  }

  /** Espera as imagens do elemento poderem ser pintadas (com teto, para nunca travar). */
  function pintaveis(el: HTMLElement) {
    const imgs = Array.from(el.querySelectorAll<HTMLImageElement>('img[src]'));
    return Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, ESPERA_MAX))]);
  }

  /**
   * Pose que põe a folha do visor por cima da origem (para o voo de ida e de volta): escala IGUAL nos
   * dois eixos e um recorte (clip-path) do tamanho da origem. Escalar cada eixo por conta própria
   * esticava a imagem quando a origem mostra a folha recortada (as fotos das peças prontas ficam num
   * quadro 3:4, em object-fit: cover, e a foto inteira é bem mais estreita).
   */
  function sobreAOrigem(el: HTMLElement): { transform: string; clipPath: string } {
    const de = el.getBoundingClientRect();
    const para = folha.getBoundingClientRect();
    const dx = de.left + de.width / 2 - (para.left + para.width / 2);
    const dy = de.top + de.height / 2 - (para.top + para.height / 2);
    // como o cover: a folha escalada cobre a origem, e o que sobra sai no recorte
    const s = Math.max(de.width / para.width, de.height / para.height);
    const sobraX = Math.max(0, para.width - de.width / s);
    const sobraY = Math.max(0, para.height - de.height / s);
    // o recorte segue o object-position da imagem da origem (as fotos mostram mais o alto: 50% 30%)
    const img = el.querySelector('img');
    const [px, py] = (img ? getComputedStyle(img).objectPosition : '50% 50%')
      .split(' ')
      .map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
    const corte = `inset(${sobraY * (py ?? 0.5)}px ${sobraX * (1 - (px ?? 0.5))}px ${sobraY * (1 - (py ?? 0.5))}px ${sobraX * (px ?? 0.5)}px)`;
    // o centro da origem é o centro da parte visível da folha recortada
    const cx = (sobraX * (px ?? 0.5) - sobraX * (1 - (px ?? 0.5))) / 2;
    const cy = (sobraY * (py ?? 0.5) - sobraY * (1 - (py ?? 0.5))) / 2;
    const ang = anguloDe(el);
    return {
      transform: `translate(${dx}px, ${dy}px) rotate(${ang}deg) scale(${s}) translate(${-cx}px, ${-cy}px)`,
      clipPath: corte,
    };
  }
  /** Sem recorte (a sombra da folha fica fora da caixa: o inset negativo não a corta). */
  const SEM_CORTE = 'inset(-120px)';

  let fechando = false;
  /** Voo de volta em andamento e o fim do fechamento: abrir outro croqui nesse meio-tempo encerra o voo na hora. */
  let vooDeVolta: Animation | null = null;
  let fechamento: Promise<void> | null = null;
  /** Número da troca de folha mais recente (uma troca antiga que termina de esperar é ignorada). */
  let troca = 0;
  /** Número da abertura mais recente (dois toques rápidos: só a última abre). */
  let abertura = 0;
  /** Folha que estava no mural (a origem do voo); o voo de volta só faz sentido com ela na tela. */
  let indiceDaOrigem = 0;
  let avisarAoFechar: AoFechar | undefined;

  async function abrir(lista: FolhaVisor[], indice: number, el?: HTMLElement, aoFechar?: AoFechar) {
    if (fechando) {
      // tocou noutro croqui durante o voo de volta: o voo termina na hora e o novo abre em seguida
      vooDeVolta?.finish();
      await fechamento;
    }
    if (visor.open) return;
    const minha = ++abertura;
    // já baixa e decodifica as folhas do grupo: trocar de folha não pisca em branco
    lista.forEach((f) => void carregar(f.src));
    const grande = lista[indice].src;
    // Abre na hora com a imagem da folha que já está na tela (a do mural, menor) e troca pela grande
    // quando ela decodificar. Esperar a grande antes de abrir dava um atraso perceptível no clique.
    // Sem imagem na tela, espera a grande (trocar o src de uma <img> deixa a imagem ANTERIOR na tela
    // até a nova chegar: era a folha de outro desenho aparecendo por um instante).
    const provisoria = prontas.has(grande) ? null : imagemNaTela(el);
    if (!provisoria) await Promise.race([carregar(grande), new Promise((r) => setTimeout(r, ESPERA_MAX))]);
    if (minha !== abertura || visor.open) return;
    folhas = lista;
    atual = indice;
    indiceDaOrigem = indice;
    avisarAoFechar = aoFechar;
    origem = el ?? null;
    montarMiniaturas();
    mostrar();
    if (provisoria && !prontas.has(grande)) {
      traco.src = provisoria;
      cor.src = provisoria;
      void carregar(grande).then(() => {
        // só troca se a mesma folha continua aberta (sem ter folheado nem fechado)
        if (minha !== abertura || !visor.open || fechando || folhas[atual]?.src !== grande) return;
        traco.src = grande;
        cor.src = grande;
      });
    }
    visor.showModal();
    if (reduzido() || !origem) return;
    folha.animate(
      [
        { ...sobreAOrigem(origem), boxShadow: '0 2px 6px #0003' },
        // o recorte abre junto com o voo (a parte escondida da foto vai aparecendo, sem salto)
        { transform: 'translateY(-2%) rotate(-1.2deg) scale(1.025)', clipPath: 'inset(0px)', offset: 0.7 },
        { transform: 'none', clipPath: SEM_CORTE },
      ],
      { duration: VOO_MS, easing: TRAZER },
    );
    origem.style.visibility = 'hidden'; // a folha "saiu" de onde estava
    fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VOO_MS * 0.6, easing: 'ease-out' });
    controles.forEach((c) => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VOO_MS * 0.4, delay: VOO_MS * 0.6, fill: 'backwards' }));
  }
  abrirAtual = (lista, indice, el, aoFechar) => void abrir(lista, indice, el, aoFechar);

  function fechar() {
    if (fechando || !visor.open) return;
    fechando = true;
    fechamento = concluirFechamento().finally(() => {
      fechando = false;
      fechamento = null;
      vooDeVolta = null;
    });
    return fechamento;
  }

  async function concluirFechamento() {
    // Durante o voo de volta o visualizador deixa de ser modal e não recebe cliques: a página já
    // responde, e dá para abrir o próximo croqui sem esperar a animação.
    // A classe vem ANTES do show(): o show() põe o foco num botão do visualizador, e sem a posição fixa
    // ele estaria no fim da seção de croquis, e a página rolava até lá. A rolagem é guardada e
    // devolvida por garantia (o fim do fechamento também devolve o foco à folha do mural).
    const rolagem = window.scrollY;
    visor.classList.add('visor--saindo');
    visor.close();
    visor.show();
    if (window.scrollY !== rolagem) window.scrollTo({ top: rolagem, behavior: 'instant' });
    troca++; // cancela uma troca de folha que ainda esperava a imagem
    mesa.querySelectorAll('[data-folha-velha]').forEach((e) => e.remove());
    lupa.classList.remove('ativa');
    // A folha da tela tem de ser a que está na origem: se a pessoa folheou, quem abriu (o mural) põe
    // essa folha no topo da pilha antes do voo, e ela pousa no lugar certo, sem trocar de imagem.
    const mesmaFolha = atual === indiceDaOrigem || (avisarAoFechar?.(atual) ?? false);
    if (!reduzido() && origem && origem.isConnected) {
      controles.forEach((c) => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FECHAR_MS * 0.3, fill: 'forwards' }));
      fundo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FECHAR_MS * 0.7, delay: FECHAR_MS * 0.25, fill: 'forwards' });
      // Sem como pôr a folha na origem (fichas do desenho ao vivo), ela esmaece em vez de voar.
      const volta = mesmaFolha
        ? [
            { transform: 'none', clipPath: SEM_CORTE },
            { clipPath: 'inset(0px)', offset: 0.3 },
            { ...sobreAOrigem(origem), boxShadow: '0 2px 6px #0003' },
          ]
        : [{ transform: 'none', opacity: 1 }, { transform: 'scale(.96)', opacity: 0 }];
      vooDeVolta = folha.animate(volta, { duration: FECHAR_MS, easing: GUARDAR, fill: 'forwards' });
      await vooDeVolta.finished.catch(() => {});
    }
    if (origem) origem.style.visibility = '';
    const rolagemFinal = window.scrollY;
    visor.close();
    if (window.scrollY !== rolagemFinal) window.scrollTo({ top: rolagemFinal, behavior: 'instant' });
    [folha, fundo, ...controles].forEach((e) => e.getAnimations().forEach((a) => a.cancel()));
    // esvazia o visualizador: a próxima abertura nunca mostra a folha deste grupo
    [traco, cor, proxima.querySelector('img')!].forEach((img) => img.removeAttribute('src'));
    miniaturas.replaceChildren();
    visor.classList.remove('visor--saindo');
  }

  async function irPara(destino: number, sentido?: 1 | -1) {
    const n = folhas.length;
    const j = (destino + n) % n;
    if (j === atual || n < 2 || fechando) return;
    const dir = sentido ?? (j > atual ? 1 : -1);
    lupa.classList.remove('ativa');
    // só troca quando a imagem nova já pode ser pintada (senão a folha pisca em branco)
    const minha = ++troca;
    await Promise.race([carregar(folhas[j].src), new Promise((r) => setTimeout(r, ESPERA_MAX))]);
    if (minha !== troca || !visor.open) return;
    if (reduzido()) {
      atual = j;
      mostrar();
      return;
    }
    // Baralho: as folhas são cartas de um monte, com a próxima espiando torta atrás.
    // Avançando: a carta de cima é puxada para a esquerda e desliza para baixo do monte; a que espiava
    // vem para a frente endireitando aos poucos, a partir da MESMA pose torta (nada de ficar reta do
    // nada); a seguinte já está espiando no lugar dela (a "próxima" troca de imagem escondida por baixo).
    // Voltando: a carta de baixo do monte sai pela esquerda e pousa por cima; a atual vai para a pose de
    // espiar, exatamente onde a "próxima" mostra a mesma folha.
    // A carta que sai é uma cópia só visual (com o tamanho de agora: não estica se a proporção mudar).
    // Tudo opaco o tempo todo.
    mesa.querySelectorAll('[data-folha-velha]').forEach((e) => e.remove());
    const velha = folha.cloneNode(true) as HTMLElement;
    velha.setAttribute('aria-hidden', 'true');
    velha.dataset.folhaVelha = '';
    delete velha.dataset.folha;
    velha.querySelectorAll<HTMLElement>('[data-traco], [data-cor]').forEach((e) => {
      delete e.dataset.traco;
      delete e.dataset.cor;
    });
    // A cópia só entra na tela com as imagens prontas: um <img> recém-clonado aparece em branco por um
    // quadro (era a tela "piscando" ao avançar).
    await pintaveis(velha);
    if (minha !== troca || !visor.open) return;
    const poseAntes = poseDaProxima(); // de onde a carta que espiava sai (inclusive com o mouse em cima)
    const antes = folha.getBoundingClientRect();
    atual = j;
    mostrar();
    const mesaAgora = mesa.getBoundingClientRect();
    Object.assign(velha.style, {
      inset: 'auto',
      left: `${antes.left - mesaAgora.left}px`,
      top: `${antes.top - mesaAgora.top}px`,
      width: `${antes.width}px`,
      height: `${antes.height}px`,
    });
    mesa.append(velha);
    const tempo = { duration: TROCA_MS, fill: 'forwards' as const };
    if (dir > 0) {
      // a de cima (por cima de tudo) sai pela esquerda, e no meio do caminho passa para baixo do monte
      void velha
        .animate(
          [
            { transform: 'none', zIndex: 4, easing: PUXAR },
            { transform: FORA, zIndex: 4, offset: 0.45 },
            { transform: FORA, zIndex: 0, offset: 0.45, easing: GUARDAR },
            { transform: NO_MONTE, zIndex: 0 },
          ],
          tempo,
        )
        .finished.catch(() => {})
        .then(() => velha.remove());
      // a que espiava começa exatamente torta como estava e vem para a frente devagar
      folha.animate(
        [
          { transform: poseAntes, offset: 0 },
          { transform: poseAntes, offset: 0.12, easing: TRAZER },
          { transform: 'none', offset: 1 },
        ],
        { duration: TROCA_MS },
      );
    } else {
      // a carta de baixo do monte sai pela esquerda e, no meio do caminho, passa para cima de tudo
      folha.animate(
        [
          { transform: NO_MONTE, zIndex: 0, easing: PUXAR },
          { transform: FORA, zIndex: 0, offset: 0.45 },
          { transform: FORA, zIndex: 4, offset: 0.45, easing: GUARDAR },
          { transform: 'none', zIndex: 4 },
        ],
        { duration: TROCA_MS },
      );
      // a atual vai para a pose de espiar (onde a "próxima" agora mostra esta mesma folha)
      const poseDepois = poseDaProxima();
      void velha
        .animate(
          [
            { transform: 'none', zIndex: 2, offset: 0 },
            { transform: 'none', zIndex: 2, offset: 0.2, easing: TRAZER },
            { transform: poseDepois, zIndex: 2, offset: 1 },
          ],
          tempo,
        )
        .finished.catch(() => {})
        .then(() => velha.remove());
    }
  }

  /** Transformação atual da carta que espia atrás (a mesma caixa da folha), para as cartas partirem/chegarem nela. */
  function poseDaProxima(): string {
    const t = getComputedStyle(proxima).transform;
    return t && t !== 'none' ? t : 'translateX(17%) rotate(3.5deg) scale(.94)';
  }

  // Lupa: com mouse, segue o ponteiro; no toque, liga ao segurar o dedo parado (arrastar troca de folha).
  function moverLupa(x: number, y: number, alvo: EventTarget | null) {
    const r = folha.getBoundingClientRect();
    const px = x - r.left;
    const py = y - r.top;
    if (px < 0 || py < 0 || px > r.width || py > r.height || (alvo as HTMLElement | null)?.closest?.('[data-proxima]')) {
      lupa.classList.remove('ativa');
      return;
    }
    const pr = palco.getBoundingClientRect();
    const raio = lupa.offsetWidth / 2 || 110;
    lupa.classList.add('ativa');
    // no toque ela fica acima do dedo; perto do topo da tela não cabe em cima e passa para baixo dele
    lupa.classList.toggle('abaixo', toque !== null && y - lupa.offsetHeight * 1.3 < 0);
    lupa.style.left = `${x - pr.left}px`;
    lupa.style.top = `${y - pr.top}px`;
    lupa.style.backgroundImage = `url("${folhas[atual].src}")`;
    lupa.style.backgroundSize = `${r.width * ZOOM}px ${r.height * ZOOM}px`;
    lupa.style.backgroundPosition = `${-(px * ZOOM - raio)}px ${-(py * ZOOM - raio)}px`;
    lupa.style.filter = (px / r.width) * 100 > Number(corte.value) ? 'grayscale(1) contrast(1.6) brightness(1.08)' : 'none';
  }
  let toque: { x: number; y: number; lupa: boolean; arrastou: boolean; timer: number; ultimo: PointerEvent } | null = null;

  // Mouse por cima de um desenho (mural ou mesa): já baixa e decodifica as folhas grandes dele, para o
  // clique abrir direto na versão nítida.
  const preCarregados = new WeakSet<HTMLElement>();
  const limpezas: Limpeza[] = [
    ouvir(raiz, 'pointerover', (e) => {
      const g = (e.target as HTMLElement).closest?.<HTMLElement>('[data-folhas]');
      if (!g || preCarregados.has(g) || g.closest('#visualizador')) return;
      preCarregados.add(g);
      lerFolhas(g).forEach((f) => void carregar(f.src));
    }),
    ouvir(proxima, 'click', () => void irPara(atual + 1, 1)),
    ouvir(seta, 'click', () => void irPara(atual + 1, 1)),
    ouvir(miniaturas, 'click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      const j = b ? Array.from(miniaturas.children).indexOf(b) : -1;
      if (j >= 0) void irPara(j);
    }),
    ouvir(visor.querySelector<HTMLElement>('[data-fechar]')!, 'click', () => void fechar()),
    ouvir(visor, 'cancel', (e) => {
      e.preventDefault(); // Esc também usa o voo de volta
      void fechar();
    }),
    ouvir(corte, 'input', aplicarCorte),
    // fora da folha e dos botões, um clique fecha (no toque, não: o dedo pode estar arrastando)
    ouvir(palco, 'click', (e) => {
      if (e.target === palco && (e as PointerEvent).pointerType !== 'touch') void fechar();
    }),
    ouvir(document, 'keydown', (e) => {
      const ev = e as KeyboardEvent;
      if (!visor.open || (ev.target as HTMLElement).matches?.('input')) return;
      if (ev.key === 'ArrowRight') void irPara(atual + 1, 1);
      if (ev.key === 'ArrowLeft') void irPara(atual - 1, -1);
    }),
    ouvir(palco, 'pointerdown', (e) => {
      const ev = e as PointerEvent;
      if (ev.pointerType === 'mouse' || (ev.target as HTMLElement).closest('[data-proxima], [data-proxima-seta]')) return;
      const t = { x: ev.clientX, y: ev.clientY, lupa: false, arrastou: false, ultimo: ev, timer: 0 };
      t.timer = window.setTimeout(() => {
        if (toque === t && !t.arrastou) {
          t.lupa = true;
          moverLupa(t.ultimo.clientX, t.ultimo.clientY, t.ultimo.target);
        }
      }, 280);
      toque = t;
    }),
    ouvir(palco, 'pointermove', (e) => {
      const ev = e as PointerEvent;
      if (ev.pointerType === 'mouse') return moverLupa(ev.clientX, ev.clientY, ev.target);
      if (!toque) return;
      toque.ultimo = ev;
      if (toque.lupa) return moverLupa(ev.clientX, ev.clientY, ev.target);
      if (Math.hypot(ev.clientX - toque.x, ev.clientY - toque.y) > 10) {
        toque.arrastou = true;
        clearTimeout(toque.timer);
      }
    }),
    ouvir(palco, 'pointerup', (e) => {
      const ev = e as PointerEvent;
      if (!toque) return;
      clearTimeout(toque.timer);
      const dx = ev.clientX - toque.x;
      const dy = ev.clientY - toque.y;
      if (!toque.lupa && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) void irPara(atual + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      toque = null;
      lupa.classList.remove('ativa');
    }),
    ouvir(palco, 'pointercancel', () => {
      if (toque) clearTimeout(toque.timer);
      toque = null;
      lupa.classList.remove('ativa');
    }),
    ouvir(palco, 'pointerleave', (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') lupa.classList.remove('ativa');
    }),
    // Segurar o dedo é o gesto da lupa: sem isto o celular abria o menu da imagem ("abrir em nova
    // guia", "copiar imagem"...) e cancelava o toque, apagando a lupa. Com o mouse, o botão direito
    // continua normal.
    ouvir(palco, 'contextmenu', (e) => {
      if (toque || (e as PointerEvent).pointerType === 'touch') e.preventDefault();
    }),
  ];

  return () => {
    limpezas.forEach((f) => f());
    if (visor.open) visor.close();
    if (origem) origem.style.visibility = '';
    abrirAtual = null;
  };
}

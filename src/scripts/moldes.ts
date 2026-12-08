// Seção de moldes. Cada molde abre como o PDF do molde.me; o botão troca o PDF pelo desenho animado
// (as linhas de corte são traçadas por cima das do PDF) e volta. No desenho, passar o mouse numa
// peça destaca a peça e mostra o nome; clicar ou tocar fixa o destaque. O rolo de tecido
// ([data-tecido]) nasce enrolado e desenrola o nome do tecido a cada clique (aria-expanded).
// Croqui, PDF do molde e fotos ([data-ampliar]) abrem no visualizador dos croquis, cada imagem sozinha
// (o molde é bem maior que as fotos: passar de um para o outro ficava estranho). As imagens vêm de
// data-folhas no article; sem script, ou sem o visualizador na página, o link abre a imagem.
// Roda em todo astro:page-load (ClientRouter), limpa em astro:before-swap e marca
// data-moldes="pronto" no <html> para os testes. Com movimento reduzido, a troca é direta.

import { abrirVisualizador } from './croquis/visualizador';
import type { FolhaVisor } from './croquis/comum';

type Limpeza = () => void;
let limpezas: Limpeza[] = [];

const DICA = 'Passe o mouse ou toque numa peça para destacá-la.';

function limpar() {
  limpezas.forEach((f) => f());
  limpezas = [];
  delete document.documentElement.dataset.moldes;
}

function montar(molde: HTMLElement): Limpeza {
  const botao = molde.querySelector<HTMLButtonElement>('[data-molde-trocar]')!;
  const ampliar = molde.querySelector<HTMLAnchorElement>('[data-ampliar]');
  const legenda = molde.querySelector<HTMLElement>('[data-molde-peca]')!;
  const pecas = Array.from(molde.querySelectorAll<SVGGElement>('[data-peca]'));
  let fixa: number | null = null;

  const mostrar = (i: number | null) => {
    if (i === null) delete molde.dataset.destaque;
    else molde.dataset.destaque = String(i);
    pecas.forEach((p, k) => p.classList.toggle('peca--ativa', k === i));
    legenda.textContent = i === null ? DICA : (pecas[i].dataset.nome ?? '');
  };
  const fixar = (i: number) => {
    fixa = fixa === i ? null : i;
    mostrar(fixa);
  };

  const trocar = () => {
    const animado = molde.dataset.modo !== 'animado';
    molde.dataset.modo = animado ? 'animado' : 'pdf';
    botao.setAttribute('aria-pressed', String(animado));
    botao.textContent = animado ? 'Original' : 'Animar';
    // animado, o PDF fica por baixo do desenho: não amplia nem recebe o foco
    if (ampliar) ampliar.tabIndex = animado ? -1 : 0;
    fixa = null;
    mostrar(null);
    molde.classList.remove('molde--desenhar');
    if (animado) {
      void molde.offsetWidth; // recomeça a animação a cada vez
      molde.classList.add('molde--desenhar');
    }
  };

  const ouvintes: Array<[EventTarget, string, EventListener]> = [];
  const ouvir = (alvo: EventTarget, tipo: string, fn: EventListener) => {
    alvo.addEventListener(tipo, fn);
    ouvintes.push([alvo, tipo, fn]);
  };
  ouvir(botao, 'click', trocar);
  pecas.forEach((p, i) => {
    ouvir(p, 'pointerenter', (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') mostrar(i);
    });
    ouvir(p, 'pointerleave', () => mostrar(fixa));
    ouvir(p, 'click', () => fixar(i));
  });
  botao.hidden = false;
  legenda.textContent = DICA;

  return () => {
    ouvintes.forEach(([alvo, tipo, fn]) => alvo.removeEventListener(tipo, fn));
    botao.hidden = true;
    ampliar?.removeAttribute('tabindex');
  };
}

function montarTecido(botao: HTMLButtonElement): Limpeza {
  const alternar = () => botao.setAttribute('aria-expanded', String(botao.getAttribute('aria-expanded') !== 'true'));
  botao.setAttribute('aria-expanded', 'false');
  botao.addEventListener('click', alternar);
  return () => {
    botao.removeEventListener('click', alternar);
    botao.removeAttribute('aria-expanded');
  };
}

/** Croqui, molde e fotos de cada peça abrem ampliados no visualizador, um de cada vez. */
function montarAmpliar(projeto: HTMLElement): Limpeza {
  const folhas = JSON.parse(projeto.dataset.folhas ?? '[]') as FolhaVisor[];
  const aoClicar = (e: Event) => {
    const ev = e as MouseEvent;
    const link = (ev.target as HTMLElement).closest<HTMLAnchorElement>('[data-ampliar]');
    // Ctrl/Cmd + clique abre a imagem numa aba, como qualquer link
    if (!link || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
    // animado, o PDF está escondido por baixo do desenho: nem amplia nem segue o link
    if (link.closest<HTMLElement>('[data-molde]')?.dataset.modo === 'animado') {
      ev.preventDefault();
      return;
    }
    const folha = folhas[Number(link.dataset.ampliar)];
    if (folha && abrirVisualizador([folha], 0, link)) ev.preventDefault();
  };
  projeto.addEventListener('click', aoClicar);
  return () => projeto.removeEventListener('click', aoClicar);
}

function iniciar() {
  limpar();
  const moldes = Array.from(document.querySelectorAll<HTMLElement>('[data-molde]'));
  if (!moldes.length) return;
  limpezas = moldes.map(montar);
  document.querySelectorAll<HTMLElement>('[data-projeto][data-folhas]').forEach((p) => limpezas.push(montarAmpliar(p)));
  document.querySelectorAll<HTMLButtonElement>('[data-tecido]').forEach((b) => limpezas.push(montarTecido(b)));
  document.documentElement.dataset.moldes = 'pronto';
}

document.addEventListener('astro:page-load', iniciar);
document.addEventListener('astro:before-swap', limpar);

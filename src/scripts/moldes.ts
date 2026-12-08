// Seção de moldes. Cada molde abre como o PDF do molde.me; o botão troca o PDF pelo desenho animado
// (as linhas de corte são traçadas por cima das do PDF) e volta. No desenho, passar o mouse numa
// peça destaca a peça e mostra o nome; clicar ou tocar fixa o destaque. O rolo de tecido
// ([data-tecido]) nasce enrolado e desenrola o nome do tecido a cada clique (aria-expanded).
// Roda em todo astro:page-load (ClientRouter), limpa em astro:before-swap e marca
// data-moldes="pronto" no <html> para os testes. Com movimento reduzido, a troca é direta.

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
    botao.textContent = animado ? 'Ver o PDF original' : 'Ver o molde animado';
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

function iniciar() {
  limpar();
  const moldes = Array.from(document.querySelectorAll<HTMLElement>('[data-molde]'));
  if (!moldes.length) return;
  limpezas = moldes.map(montar);
  document.querySelectorAll<HTMLButtonElement>('[data-tecido]').forEach((b) => limpezas.push(montarTecido(b)));
  document.documentElement.dataset.moldes = 'pronto';
}

document.addEventListener('astro:page-load', iniciar);
document.addEventListener('astro:before-swap', limpar);

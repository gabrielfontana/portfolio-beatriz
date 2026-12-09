// Interações da página de croquis. Roda em todo astro:page-load (ClientRouter) e limpa tudo em
// astro:before-swap. Com movimento reduzido, cada módulo continua funcionando, só sem animar.
// Quando termina de montar, marca data-croquis="pronto" no <html> (os testes esperam por ele).
import type { Limpeza } from './comum';
import { iniciar as abas } from './abas';
import { iniciar as provador } from './provador';
import { iniciar as visualizador } from './visualizador';
import { iniciar as aoVivo } from './ao-vivo';
import { iniciar as varal } from './varal';
import { iniciar as estudos } from './estudos';

let limpezas: Limpeza[] = [];

function limpar() {
  limpezas.forEach((f) => f());
  limpezas = [];
  delete document.documentElement.dataset.croquis;
}

let primeiraMontagem = true;

/**
 * Ao voltar à página (voltar/avançar do navegador), a rolagem é restaurada ANTES deste script: com o
 * layout sem JS, em que todos os looks aparecem em grade e a página é bem mais alta. Quando o provador
 * empilha os looks, a página encolhe e a pessoa ia parar perto do Sketchbook. Aqui, com a altura já
 * final, a rolagem salva pelo ClientRouter (history.state.scrollY) é aplicada de novo. Atualizar a
 * página volta ao começo (script no <head> do layout), então aqui só vale o back_forward.
 */
function restaurarRolagem() {
  const navegacao = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navegacao?.type !== 'back_forward') return;
  const y = (history.state as { scrollY?: unknown } | null)?.scrollY;
  if (typeof y === 'number' && Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' });
}

function iniciar() {
  limpar();
  const raiz = document.querySelector<HTMLElement>('[data-pagina-croquis]');
  if (!raiz) return;
  limpezas = [abas(raiz), provador(raiz), visualizador(raiz), aoVivo(raiz), varal(raiz), estudos(raiz)];
  if (primeiraMontagem) restaurarRolagem();
  primeiraMontagem = false;
  document.documentElement.dataset.croquis = 'pronto';
}

document.addEventListener('astro:page-load', iniciar);
document.addEventListener('astro:before-swap', limpar);

/* ──────────────────────────────────────────────────────────────────────────
   Tutorial "Como usar?" — Gerador de QR Wi-Fi EspaçoNet
   Abre pelo botão #tutorialBtn no cabeçalho. Não abre sozinho.
   5 passos; o balão fica num canto da tela que não cobre o destaque.
   ────────────────────────────────────────────────────────────────────────── */

(function () {
  'use strict';

  const app = () => window.wifiApp || {};

  /* ── Passos ─────────────────────────────────────────────────────────── */
  const STEPS = [
    {
      title: 'Nome da rede e bandas',
      desc: 'Digite o nome da rede (SSID). Se o roteador usa nomes diferentes para 2.4 GHz e 5 GHz, escolha "Nomes separados": cada banda ganha seu QR.',
      tab: 'form',
      target: () => '#networkBasics',
    },
    {
      title: 'Segurança e senha',
      desc: 'WPA serve para quase todos os roteadores. A senha precisa de 8 caracteres ou mais. Se tiver I, l, 1, O ou 0, aparece um aviso para você conferir.',
      tab: 'form',
      target: () => '#securityBasics',
    },
    {
      title: 'Salvar no histórico',
      desc: 'A prévia atualiza sozinha enquanto você digita. Salvar guarda a rede no histórico; se já existir uma igual, o sistema pergunta antes. Enter também salva.',
      tab: 'form',
      target: () => '.form-actions',
    },
    {
      title: 'Imprimir, PDF, imagem ou link',
      desc: 'Imprimir é o caminho principal. Em "Alterar" você escolhe tamanho, orientação e cópias, e a escolha fica guardada. O Link cria um endereço válido por 6 horas e já copia.',
      tab: 'preview',
      target: () => '.output-panel',
    },
    {
      title: 'Histórico',
      desc: 'Tudo que você salva fica aqui. Clique no nome para abrir na prévia, em Editar para alterar, e em ⋯ para usar como base ou excluir (dá para desfazer).',
      tab: null,
      target: () => {
        if (app().isMobile && app().isMobile()) return '.mobile-tabs [data-tab="history"]';
        if (app().isDrawerMode && app().isDrawerMode()) return '#historyToggle';
        return '.history-column';
      },
    },
  ];

  const TOTAL = STEPS.length;
  const HOLE_PAD = 10;
  const EDGE = 16;

  /* ── DOM ───────────────────────────────────────────────────────────── */
  const overlay = document.getElementById('tutorialOverlay');
  const hole = document.getElementById('tutorialHole');
  const ring = document.getElementById('tutorialRing');
  const tooltip = document.getElementById('tutorialTooltip');
  const titleEl = document.getElementById('tutorialTitle');
  const descEl = document.getElementById('tutorialDesc');
  const badgeEl = document.getElementById('tutorialStepBadge');
  const prevBtn = document.getElementById('tutorialPrevBtn');
  const nextBtn = document.getElementById('tutorialNextBtn');
  const skipBtn = document.getElementById('tutorialSkipBtn');
  const triggerBtn = document.getElementById('tutorialBtn');

  let current = 0;
  let resizeTimer = null;
  let returnFocus = null;
  let originalTab = null;

  const isActive = () => overlay.classList.contains('is-active');

  function setRect(el, x, y, w, h) {
    el.setAttribute('x', x);
    el.setAttribute('y', y);
    el.setAttribute('width', Math.max(0, w));
    el.setAttribute('height', Math.max(0, h));
  }

  function bottomInset() {
    if (!(app().isMobile && app().isMobile())) return 0;
    const tabs = document.querySelector('.mobile-tabs');
    return tabs ? tabs.getBoundingClientRect().height : 0;
  }

  /** Área destacada, recortada para caber na tela. */
  function highlightRect(target) {
    const r = target.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const x = Math.max(4, r.left - HOLE_PAD);
    const y = Math.max(4, r.top - HOLE_PAD);
    const right = Math.min(vw - 4, r.right + HOLE_PAD);
    const bottom = Math.min(vh - 4, r.bottom + HOLE_PAD);
    return { x, y, w: right - x, h: bottom - y };
  }

  function overlapArea(a, b) {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  }

  /**
   * Coloca o balão num canto fixo: primeiro embaixo à direita; se cobrir
   * o destaque, tenta os outros cantos e fica com o que cobre menos.
   */
  function placeTooltip(area) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tw = tooltip.offsetWidth;
    const th = tooltip.offsetHeight;
    const bottomEdge = vh - bottomInset() - EDGE - th;
    const corners = [
      { x: vw - EDGE - tw, y: bottomEdge },  // embaixo à direita
      { x: EDGE, y: bottomEdge },            // embaixo à esquerda
      { x: vw - EDGE - tw, y: EDGE },        // em cima à direita
      { x: EDGE, y: EDGE },                  // em cima à esquerda
    ];
    let best = corners[0];
    let bestOverlap = Infinity;
    for (const corner of corners) {
      const overlap = area ? overlapArea({ x: corner.x, y: corner.y, w: tw, h: th }, area) : 0;
      if (overlap < bestOverlap) {
        best = corner;
        bestOverlap = overlap;
        if (overlap === 0) break;
      }
    }
    tooltip.style.left = `${Math.max(8, best.x)}px`;
    tooltip.style.top = `${Math.max(8, best.y)}px`;
  }

  function render() {
    const step = STEPS[current];
    const selector = step.target();
    const target = selector ? document.querySelector(selector) : null;

    if (!target || target.getBoundingClientRect().width === 0) {
      setRect(hole, 0, 0, 0, 0);
      setRect(ring, 0, 0, 0, 0);
      placeTooltip(null);
      return;
    }

    const area = highlightRect(target);
    setRect(hole, area.x, area.y, area.w, area.h);
    setRect(ring, area.x, area.y, area.w, area.h);
    placeTooltip(area);
  }

  function goToStep(index) {
    current = index;
    const step = STEPS[index];

    titleEl.textContent = step.title;
    descEl.textContent = step.desc;
    badgeEl.textContent = `Passo ${index + 1} de ${TOTAL}`;
    prevBtn.hidden = index === 0;
    nextBtn.textContent = index === TOTAL - 1 ? 'Concluir' : 'Próximo';

    if (step.tab && app().isMobile && app().isMobile() && app().setMobileTab) {
      app().setMobileTab(step.tab);
    }

    const selector = step.target();
    const target = selector ? document.querySelector(selector) : null;
    if (target) {
      const r = target.getBoundingClientRect();
      const tall = r.height > window.innerHeight * 0.6;
      target.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest', behavior: 'auto' });
    }

    tooltip.classList.remove('is-visible');
    render();
    requestAnimationFrame(() => tooltip.classList.add('is-visible'));
  }

  /* ── Abrir / fechar ────────────────────────────────────────────────── */
  function openTutorial() {
    returnFocus = document.activeElement;
    originalTab = document.body.dataset.tab || null;
    if (app().closeHistoryDrawer) app().closeHistoryDrawer({ returnFocus: false });
    overlay.classList.add('is-active');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    goToStep(0);
    nextBtn.focus();
  }

  function closeTutorial() {
    tooltip.classList.remove('is-visible');
    overlay.classList.remove('is-active');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    setRect(hole, 0, 0, 0, 0);
    setRect(ring, 0, 0, 0, 0);
    if (originalTab && app().setMobileTab && app().isMobile && app().isMobile()) {
      app().setMobileTab(originalTab);
    }
    const focusTarget = returnFocus && document.contains(returnFocus) ? returnFocus : triggerBtn;
    if (focusTarget) focusTarget.focus();
  }

  /* ── Eventos ───────────────────────────────────────────────────────── */
  if (triggerBtn) triggerBtn.addEventListener('click', openTutorial);

  nextBtn.addEventListener('click', () => {
    if (current < TOTAL - 1) {
      goToStep(current + 1);
      nextBtn.focus();
    } else {
      closeTutorial();
    }
  });

  prevBtn.addEventListener('click', () => {
    if (current > 0) goToStep(current - 1);
    (current === 0 ? nextBtn : prevBtn).focus();
  });

  skipBtn.addEventListener('click', closeTutorial);

  document.addEventListener('keydown', e => {
    if (!isActive()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeTutorial();
      return;
    }
    if (e.key === 'Tab') {
      /* Mantém o foco dentro do balão */
      const focusable = [...tooltip.querySelectorAll('button')].filter(b => !b.hidden);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!tooltip.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  });

  window.addEventListener('resize', () => {
    if (!isActive()) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 100);
  });
})();

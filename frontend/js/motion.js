/**
 * Анимации появления блоков при скролле (IntersectionObserver + MutationObserver).
 * Поддерживает как статическую разметку (SSR/Jinja2), так и динамический рендер из JS.
 */
(function () {
  'use strict';

  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduceMotion || !('IntersectionObserver' in window)) {
    window.initMotionReveal = function () {};
    return;
  }

  document.documentElement.classList.add('has-motion');

  const REVEAL_SELECTORS = [
    '.section-header',
    '.event-card',
    '.recap-card',
    '.info-block',
    '.editorial-hero__manifesto',
    '.event-header',
    '.map-card',
    '.ticket-card'
  ];

  const STAGGER_GRIDS = [
    '.events-grid',
    '.recaps-grid',
    '.contacts-grid'
  ];

  const observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: '0px 0px -32px 0px'
    }
  );

  function markRevealTargets(root) {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    const selectorString = REVEAL_SELECTORS.join(',');

    const targets = Array.from(scope.querySelectorAll(selectorString));
    if (scope !== document && scope.matches && scope.matches(selectorString)) {
      targets.unshift(scope);
    }

    targets.forEach(function (el) {
      if (!el.hasAttribute('data-reveal')) {
        el.setAttribute('data-reveal', '');
      }
    });

    // Ступенчатая задержка для карточек в сетке
    document.querySelectorAll(STAGGER_GRIDS.join(',')).forEach(function (grid) {
      const children = Array.from(grid.children);
      children.forEach(function (child, index) {
        child.style.setProperty('--reveal-delay', `${Math.min(index * 70, 280)}ms`);
      });
    });
  }

  function observeRevealTargets() {
    const viewportCutoff = window.innerHeight * 0.92;

    document.querySelectorAll('[data-reveal]:not(.is-visible)').forEach(function (el) {
      if (el.dataset.revealObserved === 'true') return;

      const rect = el.getBoundingClientRect();
      // Если блок уже находится в видимой области при загрузке/рендере — плавно открываем сразу
      if (rect.height > 0 && rect.top < viewportCutoff && rect.bottom > 0) {
        requestAnimationFrame(function () {
          el.classList.add('is-visible');
        });
      } else {
        el.dataset.revealObserved = 'true';
        observer.observe(el);
      }
    });
  }

  function initMotionReveal() {
    markRevealTargets(document);
    observeRevealTargets();
  }

  window.initMotionReveal = initMotionReveal;

  // Повторное сканирование после динамического рендера карточек из main.js / event.js
  document.addEventListener('content:rendered', function () {
    requestAnimationFrame(initMotionReveal);
  });

  // Автоматическое отслеживание перерисовки контейнеров (innerHTML / HTMX swap)
  let mutationScheduled = false;
  const mutationObserver = new MutationObserver(function (mutations) {
    const hasAddedNodes = mutations.some(function (m) {
      return m.addedNodes && m.addedNodes.length > 0;
    });
    if (!hasAddedNodes || mutationScheduled) return;

    mutationScheduled = true;
    requestAnimationFrame(function () {
      mutationScheduled = false;
      initMotionReveal();
    });
  });

  function start() {
    initMotionReveal();
    if (document.body) {
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
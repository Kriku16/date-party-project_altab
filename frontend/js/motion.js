/**
 * Анимации появления блоков при скролле (IntersectionObserver).
 * Не влияет на функциональность: только добавляет классы для CSS-анимаций.
 */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('IntersectionObserver' in window)) {
    return;
  }

  document.documentElement.classList.add('has-motion');

  function markRevealTargets() {
    const selectors = [
      '.section-header',
      '.event-card',
      '.recap-card',
      '.info-block',
      '.editorial-hero__manifesto'
    ];

    const targets = Array.from(document.querySelectorAll(selectors.join(',')));
    targets.forEach(function (el) {
      if (!el.hasAttribute('data-reveal')) {
        el.setAttribute('data-reveal', '');
      }
    });

    // Небольшая ступенчатая задержка для карточек в сетке
    document.querySelectorAll('.events-grid, .recaps-grid, .contacts-grid').forEach(function (grid) {
      const children = Array.from(grid.children);
      children.forEach(function (child, index) {
        child.style.setProperty('--reveal-delay', `${Math.min(index * 70, 280)}ms`);
      });
    });
  }

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -40px 0px'
  });

  function init() {
    markRevealTargets();
    document.querySelectorAll('[data-reveal]').forEach(function (el) {
      // Если блок уже в первом экране — показываем сразу без ожидания
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.9) {
        el.classList.add('is-visible');
      } else {
        observer.observe(el);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
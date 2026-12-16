/**
 * Анимации появления блоков при скролле (IntersectionObserver + MutationObserver),
 * а также безопасный MPA page-transition fallback для браузеров без View Transitions API.
 */
(function () {
  'use strict';

  const reduceMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  if (reduceMotion) {
    document.documentElement.classList.remove('has-motion');
    document.body && document.body.classList.remove('is-leaving', 'is-entering');
    window.initMotionReveal = function () {};
    return;
  }

  const hasObserver = 'IntersectionObserver' in window;
  if (hasObserver) {
    document.documentElement.classList.add('has-motion');
  }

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

  const observer = hasObserver
    ? new IntersectionObserver(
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
          rootMargin: '0px 0px -28px 0px'
        }
      )
    : null;

  function markRevealTargets(root) {
    if (!hasObserver) return;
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

    document.querySelectorAll(STAGGER_GRIDS.join(',')).forEach(function (grid) {
      Array.from(grid.children).forEach(function (child, index) {
        child.style.setProperty('--reveal-delay', `${Math.min(index * 65, 280)}ms`);
      });
    });
  }

  function observeRevealTargets() {
    if (!hasObserver || !observer) return;
    const viewportCutoff = window.innerHeight * 0.94;

    document.querySelectorAll('[data-reveal]:not(.is-visible)').forEach(function (el) {
      if (el.dataset.revealObserved === 'true') return;

      const rect = el.getBoundingClientRect();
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
    if (!hasObserver) return;
    markRevealTargets(document);
    observeRevealTargets();
  }

  window.initMotionReveal = initMotionReveal;

  /**
   * Fallback для плавного выхода/входа между страницами в браузерах без View Transitions API.
   * Не вмешивается в якорные ссылки текущей страницы (#events, #tickets) и внешние/новые вкладки.
   */
  function bindPageTransitionFallback() {
    const supportsNativeVT = 'onpagereveal' in window || CSS.supports('view-transition-name: none');
    if (supportsNativeVT) return;

    window.addEventListener('pageshow', function () {
      document.body.classList.remove('is-leaving');
      document.body.classList.add('is-entering');
      setTimeout(function () {
        document.body.classList.remove('is-entering');
      }, 400);
    });

    document.addEventListener('click', function (event) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const link = event.target.closest('a[href]');
      if (!link) return;

      if (link.target === '_blank' || link.hasAttribute('download')) return;

      const rawHref = link.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      let targetUrl;
      try {
        targetUrl = new URL(link.href, window.location.href);
      } catch (err) {
        return;
      }

      if (targetUrl.origin !== window.location.origin) return;

      const samePageHashOnly =
        targetUrl.pathname === window.location.pathname &&
        targetUrl.search === window.location.search &&
        Boolean(targetUrl.hash);

      if (samePageHashOnly) return;

      event.preventDefault();
      document.body.classList.remove('is-entering');
      document.body.classList.add('is-leaving');

      setTimeout(function () {
        window.location.href = link.href;
      }, 170);
    });
  }

  document.addEventListener('content:rendered', function () {
    requestAnimationFrame(initMotionReveal);
  });

  let mutationScheduled = false;
  const mutationObserver = hasObserver
    ? new MutationObserver(function (mutations) {
        const hasAddedNodes = mutations.some(function (m) {
          return m.addedNodes && m.addedNodes.length > 0;
        });
        if (!hasAddedNodes || mutationScheduled) return;

        mutationScheduled = true;
        requestAnimationFrame(function () {
          mutationScheduled = false;
          initMotionReveal();
        });
      })
    : null;

  function start() {
    initMotionReveal();
    bindPageTransitionFallback();
    if (mutationObserver && document.body) {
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
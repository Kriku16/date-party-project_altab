/**
 * Клиентский скрипт для главной страницы (index.html).
 * Уважает data-ssr-rendered="true" на #events-grid и #recaps-grid,
 * управляет динамической сменой --accent при наведении/фокусе на карточках
 * и модальным окном просмотра видео-рекапов.
 */
(function () {
  'use strict';

  const ACCENT_STORAGE_KEY = 'buro_selected_accent_by_id';
  const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

  function isSafeHexColor(value) {
    return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
  }

  function sanitizeHexColor(value, fallback) {
    if (isSafeHexColor(value)) return value.trim();
    if (isSafeHexColor(fallback)) return fallback.trim();
    return '#ff4d00';
  }

  function isSafeMediaUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed) return false;
    if (/^\/(?:uploads|static)\/[a-zA-Z0-9_./-]+$/.test(trimmed)) {
      return true;
    }
    try {
      const parsed = new URL(trimmed, window.location.origin);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_err) {
      return false;
    }
  }

  const rawBodyAccent =
    document.body.getAttribute('data-default-accent') ||
    getComputedStyle(document.body).getPropertyValue('--accent').trim();

  const DEFAULT_ACCENT = sanitizeHexColor(rawBodyAccent, '#ff4d00');

  let activeLockedAccent = null;

  window.setAccentColor = function (hex) {
    if (!isSafeHexColor(hex)) return;
    document.body.style.setProperty('--accent', hex.trim());
  };

  function persistEventAccent(eventId, accentHex) {
    if (!eventId || !isSafeHexColor(accentHex)) return;
    try {
      const payload = JSON.stringify({
        id: String(eventId),
        accent: String(accentHex.trim())
      });
      sessionStorage.setItem(ACCENT_STORAGE_KEY, payload);
    } catch (_err) {
      // Игнорируем ограничения sessionStorage
    }
  }

  const FALLBACK_EVENTS = [
    {
      id: 1,
      title: 'DATE A MAGICAL NEW YEAR',
      short_date_badge: '19 ДЕКАБРЯ / 22:00',
      venue_name: 'Клуб «Вагонка»',
      full_datetime: '19 декабря 2026, 22:00',
      address: 'Калининград, ул. Станочная, 12 (клуб «Вагонка»)',
      lat: '54.7063',
      lon: '20.5078',
      yandex_maps_url: 'https://yandex.ru/maps/?text=Калининград%2C%20улица%20Станочная%2C%2012',
      accent_color: '#d90429',
      price_formatted: 'Первая пачка 500 ₽ · Вторая 600 ₽ · Третья 700 ₽ · Четвёртая 800 ₽ · На входе от 900 ₽',
      teaser: 'Атмосфера волшебства, предновогодняя сказка, бар с коктейлями, подарки на входе и со сцены, шоу-программа. Дресс-код: «после Хэллоуина».'
    },
    {
      id: 2,
      title: 'DATE: HAPPY NEW YEAR',
      short_date_badge: '28 ДЕКАБРЯ / 23:00',
      venue_name: 'Клуб «Вагонка»',
      full_datetime: '28 декабря 2026, вход в 23:00',
      address: 'Калининград, ул. Станочная, 12 (клуб «Вагонка»)',
      lat: '54.7063',
      lon: '20.5078',
      yandex_maps_url: 'https://yandex.ru/maps/?text=Калининград%2C%20улица%20Станочная%2C%2012',
      accent_color: '#0055ff',
      price_formatted: 'Предпродажа 600 ₽ (закуска, напитки, интерактив) · В день мероприятия 800 ₽',
      teaser: '«Настоящая зимняя сказка»: живые диджеи, интерактивные инсталляции, танцы до утра. Символ вечеринки — омела. Дресс-код: пышные платья / строгий стиль.'
    }
  ];

  const FALLBACK_RECAPS = [
    {
      id: 101,
      type: 'video',
      url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      poster_url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
      caption: '01 / Главный рекап ночи DATE в клубе «Вагонка»',
      duration_label: '01:15',
      featured: true
    },
    {
      id: 102,
      type: 'photo',
      url: 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=900&q=80',
      poster_url: '',
      caption: '02 / Атмосфера и гости вечеринки DATE',
      duration_label: '',
      featured: false
    }
  ];

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function animateEventsCounter(targetCount) {
    const counter = document.getElementById('events-counter');
    if (!counter) return;

    const label = targetCount === 1 ? 'СОБЫТИЕ' : 'СОБЫТИЙ';
    const reduceMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    if (reduceMotion || targetCount <= 0) {
      counter.textContent = `${targetCount} ${label}`;
      return;
    }

    const duration = 360;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(eased * targetCount);
      counter.textContent = `${current} ${label}`;
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }

  function renderEvents(events) {
    const grid = document.getElementById('events-grid');
    if (!grid) return;

    if (grid.getAttribute('data-ssr-rendered') === 'true') {
      const ssrCount = grid.querySelectorAll('.event-card').length;
      animateEventsCounter(ssrCount || events.length);
      return;
    }

    grid.innerHTML = events
      .map((ev, idx) => {
        const indexNum = String(idx + 1).padStart(2, '0');
        const accent = escapeHtml(sanitizeHexColor(ev.accent_color, DEFAULT_ACCENT));
        const safeId = /^\d+$/.test(String(ev.id ?? '')) ? String(ev.id) : '';
        const eventUrl = safeId ? `/events/${encodeURIComponent(safeId)}` : '#';
        const priceLabel = ev.price_formatted || '';

        return `
          <article class="event-card" data-event-id="${escapeHtml(safeId)}" data-accent="${accent}" style="--card-accent: ${accent};">
            <div>
              <div class="event-card__top">
                <span class="event-card__index">№ ${indexNum}</span>
                <span class="event-card__badge">${escapeHtml(ev.short_date_badge)}</span>
              </div>
              <h3 class="event-card__title">
                <a href="${eventUrl}" class="event-card__link">${escapeHtml(ev.title)}</a>
              </h3>
              <p class="event-card__venue">${escapeHtml(ev.venue_name)} · ${escapeHtml(ev.full_datetime)}</p>
              <p class="event-card__teaser">${escapeHtml(ev.teaser)}</p>
            </div>
            <div class="event-card__footer">
              <span class="event-card__price">${escapeHtml(priceLabel)}</span>
              <span class="event-card__cta">Открыть и купить →</span>
            </div>
          </article>
        `;
      })
      .join('');

    animateEventsCounter(events.length);
    document.dispatchEvent(new CustomEvent('content:rendered'));
    if (typeof window.initMotionReveal === 'function') {
      window.initMotionReveal();
    }
  }

  function renderRecaps(recaps) {
    const grid = document.getElementById('recaps-grid');
    if (!grid) return;

    if (grid.getAttribute('data-ssr-rendered') === 'true') return;

    grid.innerHTML = recaps
      .map((item) => {
        const featuredClass = item.featured ? ' recap-card--featured' : '';
        const isVideo = item.type === 'video';
        const typeLabel = isVideo ? 'VIDEO' : 'PHOTO';
        const safeUrl = isSafeMediaUrl(item.url) ? item.url.trim() : '';
        const safePoster = isSafeMediaUrl(item.poster_url) ? item.poster_url.trim() : '';

        if (isVideo) {
          const imgSrc = safePoster || safeUrl;
          return `
            <figure class="recap-card${featuredClass}" data-recap-type="video">
              <div class="recap-card__media">
                <button
                  type="button"
                  class="recap-card__video-trigger"
                  data-video-src="${escapeHtml(safeUrl)}"
                  data-video-title="${escapeHtml(item.caption)}"
                  aria-label="Открыть видео: ${escapeHtml(item.caption)}"
                >
                  <img
                    src="${escapeHtml(imgSrc)}"
                    alt="${escapeHtml(item.caption)}"
                    class="recap-card__img"
                    loading="lazy"
                  >
                  <span class="recap-card__play-badge">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <polygon points="5,3 20,12 5,21"></polygon>
                    </svg>
                    Смотреть видео${item.duration_label ? ` · ${escapeHtml(item.duration_label)}` : ''}
                  </span>
                </button>
              </div>
              <figcaption class="recap-card__caption-wrap">
                <p class="recap-card__caption">${escapeHtml(item.caption)}</p>
                <span class="recap-card__type">${typeLabel}</span>
              </figcaption>
            </figure>
          `;
        }

        return `
          <figure class="recap-card${featuredClass}" data-recap-type="photo">
            <div class="recap-card__media">
              <img
                src="${escapeHtml(safeUrl)}"
                alt="${escapeHtml(item.caption)}"
                class="recap-card__img"
                loading="lazy"
              >
            </div>
            <figcaption class="recap-card__caption-wrap">
              <p class="recap-card__caption">${escapeHtml(item.caption)}</p>
              <span class="recap-card__type">${typeLabel}</span>
            </figcaption>
          </figure>
        `;
      })
      .join('');

    document.dispatchEvent(new CustomEvent('content:rendered'));
    if (typeof window.initMotionReveal === 'function') {
      window.initMotionReveal();
    }
  }

  function bindAccentInteractions() {
    const grid = document.getElementById('events-grid');
    if (!grid) return;

    grid.addEventListener('mouseenter', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;
      const accent = card.getAttribute('data-accent');
      if (isSafeHexColor(accent)) {
        window.setAccentColor(accent);
      }
    }, true);

    grid.addEventListener('mouseleave', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;
      if (!activeLockedAccent) {
        window.setAccentColor(DEFAULT_ACCENT);
      }
    }, true);

    grid.addEventListener('focusin', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;
      const accent = card.getAttribute('data-accent');
      if (isSafeHexColor(accent)) {
        activeLockedAccent = accent.trim();
        window.setAccentColor(activeLockedAccent);
      }
    });

    grid.addEventListener('focusout', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;
      requestAnimationFrame(function () {
        if (!card.contains(document.activeElement)) {
          activeLockedAccent = null;
          window.setAccentColor(DEFAULT_ACCENT);
        }
      });
    });

    grid.addEventListener('pointerdown', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;
      const eventId = card.getAttribute('data-event-id');
      const accent = card.getAttribute('data-accent');

      if (isSafeHexColor(accent)) {
        window.setAccentColor(accent);
        persistEventAccent(eventId, accent);
      }

      card.classList.add('is-pressed');
    });

    function clearPressedState() {
      grid.querySelectorAll('.event-card.is-pressed').forEach(function (el) {
        el.classList.remove('is-pressed');
      });
    }

    document.addEventListener('pointerup', clearPressedState);
    document.addEventListener('pointercancel', clearPressedState);

    grid.addEventListener('click', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;

      const eventId = card.getAttribute('data-event-id');
      const accent = card.getAttribute('data-accent');
      if (isSafeHexColor(accent)) {
        window.setAccentColor(accent);
        persistEventAccent(eventId, accent);
      }

      grid.querySelectorAll('.event-card.is-active-transition').forEach(function (other) {
        other.classList.remove('is-active-transition');
      });
      card.classList.add('is-active-transition');
    });
  }

  function bindVideoModal() {
    const modal = document.getElementById('video-modal');
    const player = document.getElementById('video-modal-player');
    const titleEl = document.getElementById('video-modal-title');
    const closeBtn = document.getElementById('video-modal-close');
    const recapsGrid = document.getElementById('recaps-grid');

    if (!modal || !player || !closeBtn || !recapsGrid) return;

    let lastTrigger = null;

    function openModal(src, title, triggerEl) {
      if (!isSafeMediaUrl(src)) return;
      lastTrigger = triggerEl || null;
      player.src = src.trim();
      if (titleEl && title) {
        titleEl.textContent = title;
      }
      modal.hidden = false;
      closeBtn.focus();
      player.play().catch(function () {});
    }

    function closeModal() {
      player.pause();
      player.removeAttribute('src');
      player.load();
      modal.hidden = true;
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
      }
      lastTrigger = null;
    }

    recapsGrid.addEventListener('click', function (event) {
      const trigger = event.target.closest('.recap-card__video-trigger');
      if (!trigger) return;
      const src = trigger.getAttribute('data-video-src');
      const title = trigger.getAttribute('data-video-title');
      openModal(src, title, trigger);
    });

    closeBtn.addEventListener('click', closeModal);

    modal.addEventListener('click', function (event) {
      if (event.target === modal) {
        closeModal();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.hidden) {
        closeModal();
      }
    });
  }

  const eventsData =
    Array.isArray(window.BURO_DEMO_EVENTS) && window.BURO_DEMO_EVENTS.length
      ? window.BURO_DEMO_EVENTS
      : FALLBACK_EVENTS;

  const recapsData =
    Array.isArray(window.BURO_DEMO_RECAPS) && window.BURO_DEMO_RECAPS.length
      ? window.BURO_DEMO_RECAPS
      : FALLBACK_RECAPS;

  renderEvents(eventsData);
  renderRecaps(recapsData);
  bindAccentInteractions();
  bindVideoModal();

  document.dispatchEvent(new CustomEvent('content:rendered'));
  if (typeof window.initMotionReveal === 'function') {
    window.initMotionReveal();
  }
})();
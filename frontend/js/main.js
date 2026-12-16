/**
 * Клиентский скрипт для главной страницы (index.html).
 *
 * ПРИМЕЧАНИЕ ДЛЯ БЭКЕНД-РАЗРАБОТЧИКА (Python / Jinja2 / FastAPI):
 * 1. Каталог берётся из window.BURO_DEMO_EVENTS / window.BURO_DEMO_RECAPS (js/data.js)
 *    с безопасным локальным fallback.
 *    Если разметка уже отрендерена на сервере через Jinja2, добавьте атрибут
 *    data-ssr-rendered="true" на #events-grid или #recaps-grid — скрипт пропустит перерисовку
 *    и оставит только интерактив смены --accent и модального плеера.
 * 2. Поля объектов согласованы с contracts.md и event.html.
 */

(function () {
  'use strict';

  const ACCENT_STORAGE_KEY = 'buro_selected_accent_by_id';

  const DEFAULT_ACCENT =
    document.body.getAttribute('data-default-accent') ||
    getComputedStyle(document.body).getPropertyValue('--accent').trim() ||
    '#ff4d00';

  let activeLockedAccent = null;

  window.setAccentColor = function (hex) {
    if (!hex) return;
    document.body.style.setProperty('--accent', hex);
  };

  function persistEventAccent(eventId, accentHex) {
    if (!eventId || !accentHex) return;
    try {
      const payload = JSON.stringify({ id: String(eventId), accent: String(accentHex) });
      sessionStorage.setItem(ACCENT_STORAGE_KEY, payload);
    } catch (err) {
      // Игнорируем ограничения sessionStorage
    }
  }

  const FALLBACK_EVENTS = [
    {
      id: 1,
      title: 'НОЧЬ ИНДУСТРИАЛЬНОЙ АКУСТИКИ: МОДУЛЬНЫЙ СИНТЕЗ И СВЕТ',
      short_date_badge: '24 ОКТЯБРЯ / 21:00',
      venue_name: 'Цех «Кристалл», Корпус 4',
      full_datetime: '24 октября 2026, 21:00 – 04:00',
      address: 'Москва, Самокатная ул., 4, стр. 9',
      lat: 55.7520,
      lon: 37.6775,
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+Самокатная+улица,+4с9](https://yandex.ru/maps/?text=Москва,+Самокатная+улица,+4с9)',
      accent_color: '#ff4d00',
      price: 2500,
      price_formatted: '2 500 ₽ / гость',
      teaser: 'Шесть саунд-артистов на аналоговых модульных системах и стробоскопический свет в промышленном зале.',
      paragraphs: [
        'Экспериментальный аудиовизуальный перформанс в пространстве бывшего промышленного цеха. Шесть независимых саунд-артистов представят живые сеты на аналоговых модульных системах, синхронизированные со стробоскопическими световыми инсталляциями.',
        'Количество мест строго ограничено акустической вместимостью зала. Вход осуществляется исключительно по именным электронным билетам с индивидуальным QR-кодом. На входе потребуется документ, удостоверяющий личность.'
      ]
    },
    {
      id: 2,
      title: 'ШВЕЙЦАРСКАЯ СЕТКА В ДВИЖЕНИИ: ЛЕКТОРИЙ И ПОСТЕР-ШОУ',
      short_date_badge: '07 НОЯБРЯ / 19:30',
      venue_name: 'Типография «Форма», Зал № 2',
      full_datetime: '7 ноября 2026, 19:30 – 23:30',
      address: 'Москва, ул. Большая Полянка, 28, стр. 1',
      lat: 55.7346,
      lon: 37.6184,
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+Большая+Полянка,+28с1](https://yandex.ru/maps/?text=Москва,+Большая+Полянка,+28с1)',
      accent_color: '#0055ff',
      price: 1800,
      price_formatted: '1 800 ₽ / гость',
      teaser: 'Разбор типографических систем, живая печать плакатов и разговор о минимализме в культурных институциях.',
      paragraphs: [
        'Вечер посвящён жёсткой модульной сетке, контрастной типографике и практическим приёмам редакционного дизайна в афишах и навигации событий.',
        'В программе — разбор архивных постеров, живая демонстрация печати и сессия вопросов с дизайнерами.'
      ]
    },
    {
      id: 3,
      title: 'ТЕПЛИЦА № 9: ЭЛЕКТРОАКУСТИКА И БОТАНИЧЕСКИЙ СВЕТ',
      short_date_badge: '21 НОЯБРЯ / 22:00',
      venue_name: 'Оранжерея на Плющихе',
      full_datetime: '21 ноября 2026, 22:00 – 03:00',
      address: 'Москва, 1-й Вражский пер., 4',
      lat: 55.7368,
      lon: 37.5752,
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+1-й+Вражский+переулок,+4](https://yandex.ru/maps/?text=Москва,+1-й+Вражский+переулок,+4)',
      accent_color: '#0a8754',
      price: 3000,
      price_formatted: '3 000 ₽ / гость',
      teaser: 'Поздний вечер среди тропических растений с виниловыми сетами, полевыми записями и тёплой подсветкой.',
      paragraphs: [
        'Камерное ночное событие в стеклянной оранжерее с акцентом на глубокую электронику, полевые записи и точечную световую драматургию.',
        'Вход по предпродаже с персональным QR-кодом. Просьба выбирать удобную обувь для прогулки по галереям.'
      ]
    },
    {
      id: 4,
      title: 'КИНОПЛЁНКА 16 ММ И ЖИВОЙ САУНДТРЕК',
      short_date_badge: '12 ДЕКАБРЯ / 20:00',
      venue_name: 'Кинозал «Маяк», Малая сцена',
      full_datetime: '12 декабря 2026, 20:00 – 23:45',
      address: 'Москва, Басманный тупик, 6А, стр. 1',
      lat: 55.7641,
      lon: 37.6648,
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+Басманный+тупик,+6Ас1](https://yandex.ru/maps/?text=Москва,+Басманный+тупик,+6Ас1)',
      accent_color: '#c81d4e',
      price: 2200,
      price_formatted: '2 200 ₽ / гость',
      teaser: 'Показ редких короткометражных работ на 16-миллиметровой плёнке с импровизацией на синтезаторах и виолончели.',
      paragraphs: [
        'Программа экспериментального кино с проекцией на 16 мм и живым музыкальным сопровождением в реальном времени.',
        'Каждому гостю выдаётся именной электронный билет — проверьте правильность написания имени и фамилии при оформлении.'
      ]
    }
  ];

  const FALLBACK_RECAPS = [
    {
      id: 101,
      event_id: 1,
      type: 'video',
      url: '[https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4](https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4)',
      poster_url: '[https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80](https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80)',
      caption: '01 / Рекап ночного сета: модульный синтез и свет в цеху',
      duration_label: '01:15',
      featured: true
    },
    {
      id: 102,
      event_id: 2,
      type: 'photo',
      url: '[https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=900&q=80](https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=900&q=80)',
      poster_url: '',
      caption: '02 / Полный зал на осеннем открытии сезона',
      duration_label: '',
      featured: false
    },
    {
      id: 103,
      event_id: 1,
      type: 'photo',
      url: '[https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=900&q=80](https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=900&q=80)',
      poster_url: '',
      caption: '03 / Саундчек и настройка звука до запуска гостей',
      duration_label: '',
      featured: false
    },
    {
      id: 104,
      event_id: 2,
      type: 'video',
      url: '[https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4](https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4)',
      poster_url: '[https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&w=900&q=80](https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&w=900&q=80)',
      caption: '04 / Фрагменты с постер-шоу и лектория',
      duration_label: '00:50',
      featured: false
    }
  ];

  const eventsData =
    Array.isArray(window.BURO_DEMO_EVENTS) && window.BURO_DEMO_EVENTS.length
      ? window.BURO_DEMO_EVENTS
      : Array.isArray(window.DEMO_EVENTS) && window.DEMO_EVENTS.length
      ? window.DEMO_EVENTS
      : FALLBACK_EVENTS;

  const recapsData =
    Array.isArray(window.BURO_DEMO_RECAPS) && window.BURO_DEMO_RECAPS.length
      ? window.BURO_DEMO_RECAPS
      : FALLBACK_RECAPS;

  window.DEMO_EVENTS = eventsData;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRubles(amount) {
    const num = Number(amount) || 0;
    return `${new Intl.NumberFormat('ru-RU').format(num).replace(/[\u00a0\u202f]/g, ' ')} ₽`;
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
      animateEventsCounter(events.length);
      return;
    }

    grid.innerHTML = events
      .map((ev, idx) => {
        const indexNum = String(idx + 1).padStart(2, '0');
        const accent = escapeHtml(ev.accent_color || DEFAULT_ACCENT);
        const eventUrl = `event.html?id=${encodeURIComponent(ev.id)}`;
        const priceLabel =
          ev.price_formatted || (typeof ev.price === 'number' ? `${formatRubles(ev.price)} / гость` : '');

        return `
          <article class="event-card" data-event-id="${escapeHtml(ev.id)}" data-accent="${accent}" style="--card-accent: ${accent};">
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
  }

  function renderRecaps(recaps) {
    const grid = document.getElementById('recaps-grid');
    if (!grid) return;

    if (grid.getAttribute('data-ssr-rendered') === 'true') return;

    grid.innerHTML = recaps
      .map((item) => {
        const featuredClass = item.featured ? ' recap-card--featured' : '';
        const typeLabel = item.type === 'video' ? 'VIDEO' : 'PHOTO';

        if (item.type === 'video') {
          return `
            <figure class="recap-card${featuredClass}" data-recap-type="video">
              <div class="recap-card__media">
                <button
                  type="button"
                  class="recap-card__video-trigger"
                  data-video-src="${escapeHtml(item.url)}"
                  data-video-title="${escapeHtml(item.caption)}"
                  aria-label="Открыть видео: ${escapeHtml(item.caption)}"
                >
                  <img
                    src="${escapeHtml(item.poster_url)}"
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
                src="${escapeHtml(item.url)}"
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
  }

  function bindAccentInteractions() {
    const grid = document.getElementById('events-grid');
    if (!grid) return;

    grid.addEventListener('mouseenter', function (event) {
      const card = event.target.closest('.event-card');
      if (!card) return;
      const accent = card.getAttribute('data-accent');
      if (accent) {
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
      if (accent) {
        activeLockedAccent = accent;
        window.setAccentColor(accent);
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

      if (accent) {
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
      if (accent) {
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
      if (!src) return;
      lastTrigger = triggerEl || null;
      player.src = src;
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

  renderEvents(eventsData);
  renderRecaps(recapsData);
  bindAccentInteractions();
  bindVideoModal();

  document.dispatchEvent(new CustomEvent('content:rendered'));
  if (typeof window.initMotionReveal === 'function') {
    window.initMotionReveal();
  }
})();
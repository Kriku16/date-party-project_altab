/**
 * Клиентский скрипт для страницы мероприятия (event.html).
 *
 * ПРИМЕЧАНИЕ ДЛЯ БЭКЕНД-РАЗРАБОТЧИКА (Python / Jinja2 / HTMX):
 * 1. Если страница отрендерена на сервере через Jinja2 с подстановкой реальных данных,
 *    добавьте data-ssr-event="true" на <main>, чтобы скрипт не перезаписывал серверные поля.
 * 2. При локальном открытии event.html?id=2 подставляет данные события из демо-каталога.
 * 3. Отправку формы можно заменить на fetch('/api/tickets', { method: 'POST', ... }),
 *    HTMX или серверный POST с ререндером состояния #ticket-success-view.
 */

(function () {
  'use strict';

  const ACCENT_STORAGE_KEY = 'buro_selected_accent_by_id';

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
      yandex_maps_url: 'https://yandex.ru/maps/?text=Москва,+Самокатная+улица,+4с9',
      accent_color: '#ff4d00',
      price_formatted: '2 500 ₽ / гость',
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
      yandex_maps_url: 'https://yandex.ru/maps/?text=Москва,+Большая+Полянка,+28с1',
      accent_color: '#0055ff',
      price_formatted: '1 800 ₽ / гость',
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
      yandex_maps_url: 'https://yandex.ru/maps/?text=Москва,+1-й+Вражский+переулок,+4',
      accent_color: '#0a8754',
      price_formatted: '3 000 ₽ / гость',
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
      yandex_maps_url: 'https://yandex.ru/maps/?text=Москва,+Басманный+тупик,+6Ас1',
      accent_color: '#c81d4e',
      price_formatted: '2 200 ₽ / гость',
      paragraphs: [
        'Программа экспериментального кино с проекцией на 16 мм и живым музыкальным сопровождением в реальном времени.',
        'Каждому гостю выдаётся именной электронный билет — проверьте правильность написания имени и фамилии при оформлении.'
      ]
    }
  ];

  /**
   * Динамически меняет акцентный цвет страницы через CSS-переменную --accent.
   * @param {string} hex - Цвет в формате HEX (например, '#0055ff')
   */
  window.setAccentColor = function (hex) {
    if (!hex) return;
    document.body.style.setProperty('--accent', hex);
  };

  /**
   * Мгновенно применяет сохранённый в sessionStorage акцент для текущего ?id=,
   * если страница не отрендерена через SSR с собственным цветом.
   */
  function applySavedAccentEarly() {
    const mainEl = document.querySelector('main.page-layout');
    if (mainEl && mainEl.getAttribute('data-ssr-event') === 'true') return;

    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    if (!idParam) return;

    try {
      const raw = sessionStorage.getItem(ACCENT_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && String(saved.id) === String(idParam) && saved.accent) {
        window.setAccentColor(saved.accent);
      }
    } catch (err) {
      // Игнорируем ошибки парсинга/хранилища
    }
  }

  applySavedAccentEarly();

  /**
   * Форматирует координаты в читаемый вид (например, 55.7520° N, 37.6775° E).
   */
  function formatCoords(lat, lon) {
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;
    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
  }

  /**
   * Подставляет данные выбранного события по ?id= из URL (если нет SSR-разметки).
   */
  function hydrateEventFromQuery() {
    const mainEl = document.querySelector('main.page-layout');
    if (mainEl && mainEl.getAttribute('data-ssr-event') === 'true') {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    if (!idParam) return;

    const catalog = Array.isArray(window.DEMO_EVENTS) && window.DEMO_EVENTS.length
      ? window.DEMO_EVENTS
      : FALLBACK_EVENTS;

    const eventData = catalog.find((item) => String(item.id) === String(idParam));
    if (!eventData) return;

    if (eventData.accent_color) {
      window.setAccentColor(eventData.accent_color);
    }

    document.title = `${eventData.title} — БЮРО СОБЫТИЙ`;

    const badgeEl = document.querySelector('.event-badge');
    const titleEl = document.querySelector('.event-title');
    const metaSpanEl = document.querySelector('.event-meta span');
    const descEl = document.querySelector('.event-description');
    const addressEl = document.querySelector('.map-card__address');
    const mapLinkEl = document.querySelector('.map-card__link');
    const pinLabelEl = document.querySelector('.map-pin__label');
    const captionEl = document.querySelector('.map-placeholder__caption');
    const priceEl = document.querySelector('.ticket-card__price');
    const summaryEventEl = document.getElementById('summary-event');
    const summaryDatetimeEl = document.getElementById('summary-datetime');

    if (badgeEl) badgeEl.textContent = eventData.short_date_badge;
    if (titleEl) titleEl.textContent = eventData.title;
    if (metaSpanEl) {
      metaSpanEl.textContent = `${eventData.venue_name} · ${eventData.full_datetime}`;
    }
    if (descEl && Array.isArray(eventData.paragraphs)) {
      descEl.innerHTML = eventData.paragraphs
        .map((p) => {
          const safeText = String(p)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return `<p>${safeText}</p>`;
        })
        .join('');
    }
    if (addressEl) addressEl.textContent = eventData.address;
    if (mapLinkEl && eventData.yandex_maps_url) {
      mapLinkEl.href = eventData.yandex_maps_url;
    }
    if (pinLabelEl && eventData.venue_name) {
      pinLabelEl.textContent = eventData.venue_name.toUpperCase();
    }
    if (captionEl) {
      const coordsText = formatCoords(eventData.lat, eventData.lon);
      captionEl.textContent = coordsText
        ? `ИНТЕРАКТИВНАЯ КАРТА · ${coordsText}`
        : `ИНТЕРАКТИВНАЯ КАРТА · ${eventData.address}`;
    }
    if (priceEl && eventData.price_formatted) {
      priceEl.textContent = eventData.price_formatted;
    }
    if (summaryEventEl) {
      summaryEventEl.textContent = eventData.title;
    }
    if (summaryDatetimeEl) {
      summaryDatetimeEl.textContent = `${eventData.short_date_badge} · ${eventData.venue_name}`;
    }

    document.dispatchEvent(new CustomEvent('content:rendered'));
  }

  hydrateEventFromQuery();

  // DOM-элементы формы и состояний
  const formView = document.getElementById('ticket-form-view');
  const successView = document.getElementById('ticket-success-view');
  const form = document.getElementById('ticket-form');

  const emailInput = document.getElementById('buyer-email');
  const emailError = document.getElementById('email-error');

  const guestsList = document.getElementById('guests-list');
  const guestCountEl = document.getElementById('guest-count');
  const guestsError = document.getElementById('guests-error');
  const addGuestBtn = document.getElementById('add-guest-btn');
  const submitBtn = document.getElementById('submit-btn');
  const submitBtnText = submitBtn.querySelector('.btn-primary__text');

  // Элементы экрана готового билета
  const summaryGuests = document.getElementById('summary-guests');
  const summaryEmail = document.getElementById('summary-email');
  const noticeEmail = document.getElementById('notice-email');
  const ticketUuidEl = document.getElementById('ticket-uuid');
  const qrImage = document.getElementById('qr-image');
  const downloadQrBtn = document.getElementById('download-qr-btn');
  const resetTicketBtn = document.getElementById('reset-ticket-btn');

  let guestRowCounter = 1;
  let currentTicketData = null;

  /**
   * Обновляет счётчик гостей и видимость кнопок удаления (×).
   * Если остался 1 гость — кнопка удаления скрывается.
   */
  function syncGuestsState() {
    const rows = guestsList.querySelectorAll('[data-guest-row]:not(.is-removing)');
    const count = rows.length;
    guestCountEl.textContent = String(count);

    rows.forEach((row, index) => {
      const removeBtn = row.querySelector('.btn-remove-guest');
      const input = row.querySelector('.guest-input');
      const label = row.querySelector('label');

      if (label && input) {
        label.textContent = `Имя и фамилия гостя ${index + 1}`;
      }

      if (removeBtn) {
        removeBtn.hidden = count <= 1;
      }
    });
  }

  /**
   * Создаёт и добавляет новую строку ввода имени гостя с автофокусом.
   */
  function addGuestRow() {
    guestRowCounter += 1;
    const inputId = `guest-input-${guestRowCounter}`;

    const row = document.createElement('div');
    row.className = 'guest-row';
    row.setAttribute('data-guest-row', '');

    row.innerHTML = `
      <label class="sr-only" for="${inputId}">Имя и фамилия гостя ${guestRowCounter}</label>
      <input
        type="text"
        id="${inputId}"
        name="guests[]"
        class="form-input guest-input"
        placeholder="Имя и фамилия гостя"
        required
      >
      <button
        type="button"
        class="btn-remove-guest"
        aria-label="Удалить гостя"
        title="Удалить гостя"
      >×</button>
    `;

    guestsList.appendChild(row);
    syncGuestsState();

    const newInput = row.querySelector('.guest-input');
    if (newInput) {
      newInput.focus();
    }
  }

  /**
   * Плавно схлопывает строку гостя перед удалением из DOM.
   */
  function removeGuestRowSmoothly(rowToRemove) {
    if (!rowToRemove || rowToRemove.classList.contains('is-removing')) return;

    const activeRows = guestsList.querySelectorAll('[data-guest-row]:not(.is-removing)');
    if (activeRows.length <= 1) return;

    rowToRemove.classList.add('is-removing');
    syncGuestsState();
    clearGuestsError();

    let finished = false;
    function finalizeRemove() {
      if (finished) return;
      finished = true;
      rowToRemove.remove();
      syncGuestsState();
    }

    rowToRemove.addEventListener('transitionend', finalizeRemove, { once: true });
    setTimeout(finalizeRemove, 260);
  }

  addGuestBtn.addEventListener('click', addGuestRow);

  guestsList.addEventListener('click', function (event) {
    const removeBtn = event.target.closest('.btn-remove-guest');
    if (!removeBtn) return;

    const rowToRemove = removeBtn.closest('[data-guest-row]');
    removeGuestRowSmoothly(rowToRemove);
  });

  guestsList.addEventListener('input', function (event) {
    if (event.target.classList.contains('guest-input')) {
      event.target.classList.remove('is-invalid');
      clearGuestsError();
    }
  });

  emailInput.addEventListener('input', function () {
    emailInput.classList.remove('is-invalid');
    emailError.hidden = true;
    emailError.textContent = '';
  });

  function clearGuestsError() {
    guestsError.hidden = true;
    guestsError.textContent = '';
  }

  /**
   * Валидация формы перед отправкой.
   * @returns {boolean}
   */
  function validateForm() {
    let isValid = true;

    const emailValue = emailInput.value.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailValue) {
      emailInput.classList.add('is-invalid');
      emailError.textContent = 'Укажите электронную почту для отправки билета.';
      emailError.hidden = false;
      isValid = false;
    } else if (!emailPattern.test(emailValue)) {
      emailInput.classList.add('is-invalid');
      emailError.textContent = 'Введите корректный адрес почты (например, alex@domain.ru).';
      emailError.hidden = false;
      isValid = false;
    }

    const guestInputs = Array.from(
      guestsList.querySelectorAll('[data-guest-row]:not(.is-removing) .guest-input')
    );
    let hasEmptyGuest = false;

    guestInputs.forEach((input) => {
      if (!input.value.trim()) {
        input.classList.add('is-invalid');
        hasEmptyGuest = true;
        isValid = false;
      }
    });

    if (hasEmptyGuest) {
      guestsError.textContent = 'Заполните имя и фамилию для каждого гостя.';
      guestsError.hidden = false;
    }

    return isValid;
  }

  /**
   * Генератор UUID v4 для демо-режима (на проде UUID выдаёт Python-бэкенд).
   */
  function generateDemoUUID() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /**
   * Возвращает URL изображения QR-кода.
   * ЗАМЕНА НА ПРОДЕ: замените тело функции на возврат URL от вашего Python API
   * (например, `/api/tickets/${uuid}/qr.png`).
   */
  function getQrCodeUrl(uuid) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&data=${encodeURIComponent(uuid)}`;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    if (!validateForm()) {
      const firstInvalid = form.querySelector('.is-invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const email = emailInput.value.trim();
    const guests = Array.from(
      guestsList.querySelectorAll('[data-guest-row]:not(.is-removing) .guest-input')
    ).map((input) => input.value.trim());

    submitBtn.disabled = true;
    submitBtnText.textContent = 'Формируем билет...';

    // НА ПРОДЕ: замените setTimeout на fetch('/api/tickets', { method: 'POST', ... })
    setTimeout(function () {
      const uuid = generateDemoUUID();
      const qrUrl = getQrCodeUrl(uuid);

      currentTicketData = { uuid, email, guests, qrUrl };

      summaryGuests.textContent = guests.join(', ');
      summaryEmail.textContent = email;
      noticeEmail.textContent = email;
      ticketUuidEl.textContent = uuid;
      qrImage.src = qrUrl;

      formView.hidden = true;
      successView.hidden = false;

      submitBtn.disabled = false;
      submitBtnText.textContent = 'Оплатить и получить QR';
    }, 1000);
  });

  downloadQrBtn.addEventListener('click', async function () {
    if (!currentTicketData) return;

    const filename = `ticket-${currentTicketData.uuid.slice(0, 8)}.png`;

    try {
      const response = await fetch(currentTicketData.qrUrl);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(currentTicketData.qrUrl, '_blank', 'noopener');
    }
  });

  resetTicketBtn.addEventListener('click', function () {
    form.reset();
    emailInput.classList.remove('is-invalid');
    emailError.hidden = true;
    clearGuestsError();

    const rows = guestsList.querySelectorAll('[data-guest-row]');
    rows.forEach((row, index) => {
      if (index > 0) {
        row.remove();
      } else {
        row.classList.remove('is-removing');
        const input = row.querySelector('.guest-input');
        if (input) {
          input.value = '';
          input.classList.remove('is-invalid');
        }
      }
    });

    syncGuestsState();
    currentTicketData = null;

    successView.hidden = true;
    formView.hidden = false;
    emailInput.focus();
  });

  syncGuestsState();
})();
/**
 * Клиентский скрипт для страницы мероприятия (event.html).
 *
 * ПРИМЕЧАНИЕ ДЛЯ БЭКЕНД-РАЗРАБОТЧИКА (Python / Jinja2 / HTMX):
 * 1. Если страница отрендерена на сервере через Jinja2 с подстановкой реальных данных,
 *    добавьте data-ssr-event="true" на <main>, чтобы скрипт не перезаписывал серверные поля.
 * 2. При локальном открытии event.html?id=2 подставляет данные события из каталога.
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
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+Самокатная+улица,+4с9](https://yandex.ru/maps/?text=Москва,+Самокатная+улица,+4с9)',
      accent_color: '#ff4d00',
      price: 2500,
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
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+Большая+Полянка,+28с1](https://yandex.ru/maps/?text=Москва,+Большая+Полянка,+28с1)',
      accent_color: '#0055ff',
      price: 1800,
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
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+1-й+Вражский+переулок,+4](https://yandex.ru/maps/?text=Москва,+1-й+Вражский+переулок,+4)',
      accent_color: '#0a8754',
      price: 3000,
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
      yandex_maps_url: '[https://yandex.ru/maps/?text=Москва,+Басманный+тупик,+6Ас1](https://yandex.ru/maps/?text=Москва,+Басманный+тупик,+6Ас1)',
      accent_color: '#c81d4e',
      price: 2200,
      price_formatted: '2 200 ₽ / гость',
      paragraphs: [
        'Программа экспериментального кино с проекцией на 16 мм и живым музыкальным сопровождением в реальном времени.',
        'Каждому гостю выдаётся именной электронный билет — проверьте правильность написания имени и фамилии при оформлении.'
      ]
    }
  ];

  function getCatalog() {
    if (Array.isArray(window.BURO_DEMO_EVENTS) && window.BURO_DEMO_EVENTS.length) {
      return window.BURO_DEMO_EVENTS;
    }
    if (Array.isArray(window.DEMO_EVENTS) && window.DEMO_EVENTS.length) {
      return window.DEMO_EVENTS;
    }
    return FALLBACK_EVENTS;
  }

  function formatRubles(amount) {
    const num = Math.max(0, Number(amount) || 0);
    return `${new Intl.NumberFormat('ru-RU').format(num).replace(/[\u00a0\u202f]/g, ' ')} ₽`;
  }

  function parseUnitPrice(eventObj, priceEl) {
    if (eventObj && typeof eventObj.price === 'number' && !Number.isNaN(eventObj.price)) {
      return eventObj.price;
    }
    const rawText = priceEl ? priceEl.textContent : '';
    const digits = String(rawText).replace(/[^\d]/g, '');
    return digits ? Number(digits) : 2500;
  }

  window.setAccentColor = function (hex) {
    if (!hex) return;
    document.body.style.setProperty('--accent', hex);
  };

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
      // Игнорируем ошибки хранилища
    }
  }

  applySavedAccentEarly();

  function formatCoords(lat, lon) {
    if (typeof lat !== 'number' || typeof lon !== 'number' || Number.isNaN(lat) || Number.isNaN(lon)) {
      return null;
    }
    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
  }

  let activeEvent = null;

  function hydrateEventFromQuery() {
    const catalog = getCatalog();
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    const matched = idParam
      ? catalog.find((item) => String(item.id) === String(idParam))
      : catalog[0];

    activeEvent = matched || catalog[0] || FALLBACK_EVENTS[0];

    const mainEl = document.querySelector('main.page-layout');
    if (mainEl && mainEl.getAttribute('data-ssr-event') === 'true') {
      return;
    }
    if (!idParam || !matched) return;

    if (matched.accent_color) {
      window.setAccentColor(matched.accent_color);
    }

    document.title = `${matched.title} — БЮРО СОБЫТИЙ`;

    const badgeEl = document.querySelector('.event-badge');
    const titleEl = document.querySelector('.event-title');
    const metaSpanEl = document.querySelector('.event-meta span');
    const descEl = document.querySelector('.event-description');
    const addressEl = document.querySelector('.map-card__address');
    const mapLinkEl = document.querySelector('.map-card__link');
    const mapCanvasEl = document.querySelector('.map-card__canvas');
    const mapPlaceholderEl = document.querySelector('.map-placeholder');
    const pinLabelEl = document.querySelector('.map-pin__label');
    const captionEl = document.querySelector('.map-placeholder__caption');
    const priceEl = document.querySelector('.ticket-card__price');
    const summaryEventEl = document.getElementById('summary-event');
    const summaryDatetimeEl = document.getElementById('summary-datetime');

    if (badgeEl) badgeEl.textContent = matched.short_date_badge;
    if (titleEl) titleEl.textContent = matched.title;
    if (metaSpanEl) {
      metaSpanEl.textContent = `${matched.venue_name} · ${matched.full_datetime}`;
    }
    if (descEl && Array.isArray(matched.paragraphs)) {
      descEl.innerHTML = matched.paragraphs
        .map((p) => {
          const safeText = String(p)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return `<p>${safeText}</p>`;
        })
        .join('');
    }
    if (addressEl) addressEl.textContent = matched.address;
    if (mapLinkEl && matched.yandex_maps_url) {
      mapLinkEl.href = matched.yandex_maps_url;
    }
    if (typeof matched.lat === 'number' && typeof matched.lon === 'number') {
      if (mapCanvasEl) {
        mapCanvasEl.setAttribute('data-lat', String(matched.lat));
        mapCanvasEl.setAttribute('data-lon', String(matched.lon));
      }
      if (mapPlaceholderEl) {
        mapPlaceholderEl.setAttribute('data-lat', String(matched.lat));
        mapPlaceholderEl.setAttribute('data-lon', String(matched.lon));
      }
    }
    if (pinLabelEl && matched.venue_name) {
      pinLabelEl.textContent = matched.venue_name.toUpperCase();
    }
    if (captionEl) {
      const coordsText = formatCoords(matched.lat, matched.lon);
      captionEl.textContent = coordsText
        ? `ИНТЕРАКТИВНАЯ КАРТА · ${coordsText}`
        : `ИНТЕРАКТИВНАЯ КАРТА · ${matched.address}`;
    }
    if (priceEl) {
      priceEl.textContent =
        matched.price_formatted ||
        (typeof matched.price === 'number' ? `${formatRubles(matched.price)} / гость` : priceEl.textContent);
    }
    if (summaryEventEl) {
      summaryEventEl.textContent = matched.title;
    }
    if (summaryDatetimeEl) {
      summaryDatetimeEl.textContent = `${matched.short_date_badge} · ${matched.venue_name}`;
    }

    document.dispatchEvent(new CustomEvent('content:rendered'));
  }

  hydrateEventFromQuery();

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
  const submitBtnText = submitBtn ? submitBtn.querySelector('.btn-primary__text') : null;
  const priceBadgeEl = document.querySelector('.ticket-card__price');
  const totalAmountEl = document.getElementById('ticket-total-amount');

  const summaryGuests = document.getElementById('summary-guests');
  const summaryEmail = document.getElementById('summary-email');
  const summaryTotal = document.getElementById('summary-total');
  const noticeEmail = document.getElementById('notice-email');
  const ticketUuidEl = document.getElementById('ticket-uuid');
  const qrImage = document.getElementById('qr-image');
  const downloadQrBtn = document.getElementById('download-qr-btn');
  const resetTicketBtn = document.getElementById('reset-ticket-btn');

  const unitPrice = parseUnitPrice(activeEvent, priceBadgeEl);
  let guestRowCounter = 1;
  let currentTicketData = null;

  function getActiveGuestRows() {
    if (!guestsList) return [];
    return Array.from(guestsList.querySelectorAll('[data-guest-row]:not(.is-removing)'));
  }

  function updateTotalPrice(count) {
    const guestNum = Math.max(1, Number(count) || 1);
    const totalFormatted = formatRubles(unitPrice * guestNum);
    if (totalAmountEl) {
      totalAmountEl.textContent = totalFormatted;
    }
    return totalFormatted;
  }

  function syncGuestsState() {
    if (!guestsList) return;
    const rows = getActiveGuestRows();
    const count = Math.max(1, rows.length);

    if (guestCountEl) {
      guestCountEl.textContent = String(count);
    }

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

    updateTotalPrice(count);
  }

  function addGuestRow() {
    if (!guestsList) return;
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
    if (newInput && typeof newInput.focus === 'function') {
      newInput.focus();
    }
  }

  function removeGuestRowSmoothly(rowToRemove) {
    if (!rowToRemove || rowToRemove.classList.contains('is-removing')) return;

    const activeRows = getActiveGuestRows();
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

  function clearGuestsError() {
    if (!guestsError) return;
    guestsError.hidden = true;
    guestsError.textContent = '';
  }

  function resetGuestsToSingle() {
    guestRowCounter = 1;
    if (!guestsList) {
      updateTotalPrice(1);
      return;
    }

    const rows = Array.from(guestsList.querySelectorAll('[data-guest-row]'));
    if (rows.length === 0) {
      guestsList.innerHTML = `
        <div class="guest-row" data-guest-row>
          <label class="sr-only" for="guest-input-1">Имя и фамилия гостя 1</label>
          <input
            type="text"
            id="guest-input-1"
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
            hidden
          >×</button>
        </div>
      `;
    } else {
      rows.forEach((row, index) => {
        if (index > 0) {
          row.remove();
        } else {
          row.classList.remove('is-removing');
          const input = row.querySelector('.guest-input');
          const label = row.querySelector('label');
          if (input) {
            input.value = '';
            input.id = 'guest-input-1';
            input.classList.remove('is-invalid');
          }
          if (label) {
            label.setAttribute('for', 'guest-input-1');
            label.textContent = 'Имя и фамилия гостя 1';
          }
        }
      });
    }

    syncGuestsState();
  }

  if (addGuestBtn) {
    addGuestBtn.addEventListener('click', addGuestRow);
  }

  if (guestsList) {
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
  }

  if (emailInput) {
    emailInput.addEventListener('input', function () {
      emailInput.classList.remove('is-invalid');
      if (emailError) {
        emailError.hidden = true;
        emailError.textContent = '';
      }
    });
  }

  function validateForm() {
    let isValid = true;

    const emailValue = emailInput ? emailInput.value.trim() : '';
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailValue) {
      if (emailInput) emailInput.classList.add('is-invalid');
      if (emailError) {
        emailError.textContent = 'Укажите электронную почту для отправки билета.';
        emailError.hidden = false;
      }
      isValid = false;
    } else if (!emailPattern.test(emailValue)) {
      if (emailInput) emailInput.classList.add('is-invalid');
      if (emailError) {
        emailError.textContent = 'Введите корректный адрес почты (например, alex@domain.ru).';
        emailError.hidden = false;
      }
      isValid = false;
    }

    const guestInputs = getActiveGuestRows()
      .map((row) => row.querySelector('.guest-input'))
      .filter(Boolean);
    let hasEmptyGuest = false;

    guestInputs.forEach((input) => {
      if (!input.value.trim()) {
        input.classList.add('is-invalid');
        hasEmptyGuest = true;
        isValid = false;
      }
    });

    if (hasEmptyGuest && guestsError) {
      guestsError.textContent = 'Заполните имя и фамилию для каждого гостя.';
      guestsError.hidden = false;
    }

    return isValid;
  }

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

  function getQrCodeUrl(uuid) {
    return `[https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&data=$](https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&data=$){encodeURIComponent(uuid)}`;
  }

  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();

      if (!validateForm()) {
        const firstInvalid = form.querySelector('.is-invalid');
        if (firstInvalid && typeof firstInvalid.focus === 'function') {
          firstInvalid.focus();
        }
        return;
      }

      const email = emailInput ? emailInput.value.trim() : '';
      const guests = getActiveGuestRows()
        .map((row) => row.querySelector('.guest-input'))
        .filter(Boolean)
        .map((input) => input.value.trim());
      const totalFormatted = updateTotalPrice(guests.length);

      if (submitBtn) submitBtn.disabled = true;
      if (submitBtnText) submitBtnText.textContent = 'Формируем билет...';

      setTimeout(function () {
        const uuid = generateDemoUUID();
        const qrUrl = getQrCodeUrl(uuid);

        currentTicketData = { uuid, email, guests, totalFormatted, qrUrl };

        if (summaryGuests) summaryGuests.textContent = guests.join(', ');
        if (summaryEmail) summaryEmail.textContent = email;
        if (summaryTotal) summaryTotal.textContent = totalFormatted;
        if (noticeEmail) noticeEmail.textContent = email;
        if (ticketUuidEl) ticketUuidEl.textContent = uuid;
        if (qrImage) qrImage.src = qrUrl;

        if (formView) formView.hidden = true;
        if (successView) successView.hidden = false;

        if (submitBtn) submitBtn.disabled = false;
        if (submitBtnText) submitBtnText.textContent = 'Оплатить и получить QR';
      }, 1000);
    });

    form.addEventListener('reset', function () {
      requestAnimationFrame(function () {
        if (emailInput) emailInput.classList.remove('is-invalid');
        if (emailError) emailError.hidden = true;
        clearGuestsError();
        resetGuestsToSingle();
      });
    });
  }

  if (downloadQrBtn) {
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
  }

  if (resetTicketBtn) {
    resetTicketBtn.addEventListener('click', function () {
      if (form) form.reset();
      if (emailInput) emailInput.classList.remove('is-invalid');
      if (emailError) emailError.hidden = true;
      clearGuestsError();
      resetGuestsToSingle();
      currentTicketData = null;

      if (successView) successView.hidden = true;
      if (formView) formView.hidden = false;
      if (emailInput && typeof emailInput.focus === 'function') {
        emailInput.focus();
      }
    });
  }

  syncGuestsState();
})();
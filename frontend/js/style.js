/**
 * Минимальный клиентский скрипт для страницы мероприятия.
 *
 * ПРИМЕЧАНИЕ ДЛЯ БЭКЕНД-РАЗРАБОТЧИКА (Python / Jinja2 / HTMX):
 * Весь функционал ниже работает автономно для локального предпросмотра.
 * При интеграции с сервером:
 * 1. Отправку формы можно заменить на классический POST с ререндером Jinja2-шаблона
 *    или на HTMX (hx-post="/api/tickets" hx-target=".ticket-card").
 * 2. Вместо клиентской генерации UUID и публичного API QR-кода подставляйте
 *    реальный URL картинки QR (например, /media/qr/<uuid>.png или base64 data URI) из ответа API.
 */

(function () {
  'use strict';

  /**
   * Динамически меняет акцентный цвет страницы через CSS-переменную --accent.
   * Может вызываться извне или при переключении мероприятий на клиенте.
   * @param {string} hex - Цвет в формате HEX (например, '#0055ff')
   */
  window.setAccentColor = function (hex) {
    if (!hex) return;
    document.body.style.setProperty('--accent', hex);
  };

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
    const rows = guestsList.querySelectorAll('[data-guest-row]');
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

    // Автофокус на новое поле
    const newInput = row.querySelector('.guest-input');
    if (newInput) {
      newInput.focus();
    }
  }

  // Обработчик добавления гостя
  addGuestBtn.addEventListener('click', addGuestRow);

  // Делегирование удаления гостя и очистки ошибок при вводе
  guestsList.addEventListener('click', function (event) {
    const removeBtn = event.target.closest('.btn-remove-guest');
    if (!removeBtn) return;

    const rows = guestsList.querySelectorAll('[data-guest-row]');
    if (rows.length <= 1) return;

    const rowToRemove = removeBtn.closest('[data-guest-row]');
    if (rowToRemove) {
      rowToRemove.remove();
      syncGuestsState();
      clearGuestsError();
    }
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

    // 1. Проверка email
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

    // 2. Проверка списка гостей
    const guestInputs = Array.from(guestsList.querySelectorAll('.guest-input'));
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

  /**
   * Обработка отправки формы (демо-имитация запроса к серверу).
   */
  form.addEventListener('submit', function (event) {
    event.preventDefault();

    if (!validateForm()) {
      const firstInvalid = form.querySelector('.is-invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const email = emailInput.value.trim();
    const guests = Array.from(guestsList.querySelectorAll('.guest-input')).map((input) =>
      input.value.trim()
    );

    // Состояние загрузки
    submitBtn.disabled = true;
    submitBtnText.textContent = 'Формируем билет...';

    // Имитация сетевого запроса (1 сек)
    // НА ПРОДЕ: замените setTimeout на fetch('/api/tickets', { method: 'POST', ... })
    setTimeout(function () {
      const uuid = generateDemoUUID();
      const qrUrl = getQrCodeUrl(uuid);

      currentTicketData = { uuid, email, guests, qrUrl };

      // Заполняем экран готового билета
      summaryGuests.textContent = guests.join(', ');
      summaryEmail.textContent = email;
      noticeEmail.textContent = email;
      ticketUuidEl.textContent = uuid;
      qrImage.src = qrUrl;

      // Переключаем вид карточки
      formView.hidden = true;
      successView.hidden = false;

      // Возвращаем кнопку в исходное состояние для будущих покупок
      submitBtn.disabled = false;
      submitBtnText.textContent = 'Оплатить и получить QR';
    }, 1000);
  });

  /**
   * Скачивание QR-кода (с fallback-открытием в новой вкладке при CORS-ограничениях).
   */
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
      // Если внешний домен запрещает fetch blob по CORS, открываем картинку напрямую
      window.open(currentTicketData.qrUrl, '_blank', 'noopener');
    }
  });

  /**
   * Сброс виджета к покупке нового билета.
   */
  resetTicketBtn.addEventListener('click', function () {
    form.reset();
    emailInput.classList.remove('is-invalid');
    emailError.hidden = true;
    clearGuestsError();

    // Оставляем только одну пустую строку гостя
    const rows = guestsList.querySelectorAll('[data-guest-row]');
    rows.forEach((row, index) => {
      if (index > 0) {
        row.remove();
      } else {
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

  // Инициализация начального состояния
  syncGuestsState();
})();
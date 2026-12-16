/**
 * Клиентский скрипт для страницы мероприятия (event.html).
 * При data-ssr-event="true" использует серверную разметку и отправляет
 * оформленный заказ на POST /api/tickets с массивом names.
 */
(function () {
  'use strict';

  const mainEl = document.querySelector('main.page-layout');
  const isSsrEvent = Boolean(mainEl && mainEl.getAttribute('data-ssr-event') === 'true');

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
  const totalAmountEl = document.getElementById('ticket-total-amount');

  const summaryGuests = document.getElementById('summary-guests');
  const summaryEmail = document.getElementById('summary-email');
  const summaryTotal = document.getElementById('summary-total');
  const noticeEmail = document.getElementById('notice-email');
  const ticketNoticeEl = successView ? successView.querySelector('.ticket-notice') : null;
  const ticketUuidEl = document.getElementById('ticket-uuid');
  const qrImage = document.getElementById('qr-image');
  const downloadQrBtn = document.getElementById('download-qr-btn');
  const resetTicketBtn = document.getElementById('reset-ticket-btn');

  let guestRowCounter = 1;
  let currentTicketData = null;

  function resolveEventId() {
    if (mainEl) {
      const attrId = mainEl.getAttribute('data-event-id');
      if (attrId && /^\d+$/.test(attrId.trim())) {
        return Number(attrId.trim());
      }
    }
    const params = new URLSearchParams(window.location.search);
    const queryId = params.get('id');
    if (queryId && /^\d+$/.test(queryId.trim())) {
      return Number(queryId.trim());
    }
    return 1;
  }

  function getActiveGuestRows() {
    if (!guestsList) return [];
    return Array.from(guestsList.querySelectorAll('[data-guest-row]:not(.is-removing)'));
  }

  function formatGuestCountLabel(count) {
    const n = Math.max(1, Number(count) || 1);
    const mod100 = n % 100;
    const mod10 = n % 10;

    let word = 'гостей';
    if (mod100 < 11 || mod100 > 14) {
      if (mod10 === 1) {
        word = 'гость';
      } else if (mod10 >= 2 && mod10 <= 4) {
        word = 'гостя';
      }
    }
    return `${n} ${word}`;
  }

  function updateGuestCounterDisplay(count) {
    const label = formatGuestCountLabel(count);
    if (totalAmountEl) {
      totalAmountEl.textContent = label;
    }
    return label;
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

    updateGuestCounterDisplay(count);
  }

  function clearGuestsError() {
    if (!guestsError) return;
    guestsError.hidden = true;
    guestsError.textContent = '';
  }

  function clearEmailError() {
    if (emailInput) emailInput.classList.remove('is-invalid');
    if (emailError) {
      emailError.hidden = true;
      emailError.textContent = '';
    }
  }

  function buildGuestRowElement(rowIndex, hideRemove) {
    const inputId = `guest-input-${rowIndex}`;

    const row = document.createElement('div');
    row.className = 'guest-row';
    row.setAttribute('data-guest-row', '');

    const label = document.createElement('label');
    label.className = 'sr-only';
    label.setAttribute('for', inputId);
    label.textContent = `Имя и фамилия гостя ${rowIndex}`;

    const input = document.createElement('input');
    input.type = 'text';
    input.id = inputId;
    input.name = 'guests[]';
    input.className = 'form-input guest-input';
    input.placeholder = 'Имя и фамилия гостя';
    input.required = true;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-remove-guest';
    removeBtn.setAttribute('aria-label', 'Удалить гостя');
    removeBtn.setAttribute('title', 'Удалить гостя');
    removeBtn.textContent = '×';
    if (hideRemove) {
      removeBtn.hidden = true;
    }

    row.appendChild(label);
    row.appendChild(input);
    row.appendChild(removeBtn);
    return row;
  }

  function addGuestRow() {
    if (!guestsList) return;
    guestRowCounter += 1;
    const row = buildGuestRowElement(guestRowCounter, false);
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

  function resetGuestsToSingle() {
    guestRowCounter = 1;
    if (!guestsList) {
      updateGuestCounterDisplay(1);
      return;
    }

    const rows = Array.from(guestsList.querySelectorAll('[data-guest-row]'));
    if (rows.length === 0) {
      guestsList.appendChild(buildGuestRowElement(1, true));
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

  function validateForm() {
    let isValid = true;
    clearEmailError();
    clearGuestsError();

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

  function setDefaultNotice(emailValue) {
    if (!ticketNoticeEl) return;
    ticketNoticeEl.textContent = '';
    const prefix = document.createTextNode('QR-код также отправлен на ');
    const strong = document.createElement('strong');
    strong.id = 'notice-email';
    strong.textContent = emailValue || '—';
    ticketNoticeEl.appendChild(prefix);
    ticketNoticeEl.appendChild(strong);
  }

  function updateEmailNotice(emailValue, emailSent) {
    if (!ticketNoticeEl) return;
    if (emailSent === false) {
      ticketNoticeEl.textContent = '';
      ticketNoticeEl.appendChild(document.createTextNode('QR-код сформирован, но письмо на '));
      const strong = document.createElement('strong');
      strong.textContent = emailValue;
      ticketNoticeEl.appendChild(strong);
      ticketNoticeEl.appendChild(
        document.createTextNode(' не отправлено (SMTP не настроен). Скачайте QR выше.')
      );
    } else {
      setDefaultNotice(emailValue);
    }
  }

  function isSafeQrDataUrl(src) {
    return typeof src === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src);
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
    emailInput.addEventListener('input', clearEmailError);
  }

  if (form) {
    form.addEventListener('submit', async function (event) {
      event.preventDefault();

      if (!validateForm()) {
        const firstInvalid = form.querySelector('.is-invalid');
        if (firstInvalid && typeof firstInvalid.focus === 'function') {
          firstInvalid.focus();
        }
        return;
      }

      const email = emailInput ? emailInput.value.trim() : '';
      const names = getActiveGuestRows()
        .map((row) => row.querySelector('.guest-input'))
        .filter(Boolean)
        .map((input) => input.value.trim())
        .filter(Boolean);

      const eventId = resolveEventId();

      if (submitBtn) submitBtn.disabled = true;
      if (submitBtnText) submitBtnText.textContent = 'Формируем билет...';

      try {
        const response = await fetch('/api/tickets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            event_id: eventId,
            email: email,
            names: names
          })
        });

        const data = await response.json().catch(function () {
          return {};
        });

        if (!response.ok) {
          const detailText =
            typeof data.detail === 'string'
              ? data.detail
              : 'Не удалось оформить билет. Проверьте введённые данные.';
          if (emailError) {
            emailError.textContent = detailText;
            emailError.hidden = false;
          }
          if (emailInput) emailInput.classList.add('is-invalid');
          return;
        }

        const resolvedNames = Array.isArray(data.names) && data.names.length ? data.names : names;
        const resolvedEmail = data.email || email;
        const resolvedUuid = data.uuid || '';
        const resolvedQr = isSafeQrDataUrl(data.qr_image_base64) ? data.qr_image_base64 : '';
        const resolvedEmailSent = data.email_sent;

        currentTicketData = {
          uuid: resolvedUuid,
          email: resolvedEmail,
          names: resolvedNames,
          qrImageBase64: resolvedQr,
          emailSent: resolvedEmailSent
        };

        if (summaryGuests) summaryGuests.textContent = resolvedNames.join(', ');
        if (summaryEmail) summaryEmail.textContent = resolvedEmail;
        if (summaryTotal) summaryTotal.textContent = formatGuestCountLabel(resolvedNames.length);
        if (noticeEmail) noticeEmail.textContent = resolvedEmail;
        if (ticketUuidEl) ticketUuidEl.textContent = resolvedUuid;
        if (qrImage && resolvedQr) qrImage.src = resolvedQr;

        updateEmailNotice(resolvedEmail, resolvedEmailSent);

        if (formView) formView.hidden = true;
        if (successView) successView.hidden = false;
      } catch (err) {
        const fallbackMsg = isSsrEvent
          ? 'Ошибка соединения с сервером при оформлении билета.'
          : 'Не удалось связаться с сервером оформления билетов.';
        if (guestsError) {
          guestsError.textContent = fallbackMsg;
          guestsError.hidden = false;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitBtnText) submitBtnText.textContent = 'Оплатить и получить QR';
      }
    });

    form.addEventListener('reset', function () {
      requestAnimationFrame(function () {
        clearEmailError();
        clearGuestsError();
        resetGuestsToSingle();
      });
    });
  }

  if (downloadQrBtn) {
    downloadQrBtn.addEventListener('click', function () {
      const src = (currentTicketData && currentTicketData.qrImageBase64) || (qrImage && qrImage.src) || '';
      if (!isSafeQrDataUrl(src)) return;

      const uuidPart = ((currentTicketData && currentTicketData.uuid) || 'ticket')
        .replace(/[^a-zA-Z0-9-]/g, '')
        .slice(0, 8) || 'ticket';
      const link = document.createElement('a');
      link.href = src;
      link.download = `ticket-${uuidPart}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    });
  }

  if (resetTicketBtn) {
    resetTicketBtn.addEventListener('click', function () {
      if (form) form.reset();
      clearEmailError();
      clearGuestsError();
      resetGuestsToSingle();
      currentTicketData = null;

      setDefaultNotice('—');
      if (qrImage) {
        qrImage.removeAttribute('src');
      }

      if (successView) successView.hidden = true;
      if (formView) formView.hidden = false;
      if (emailInput && typeof emailInput.focus === 'function') {
        emailInput.focus();
      }
    });
  }

  syncGuestsState();
})();
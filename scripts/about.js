import { storage } from './storage.js';
import { initCommonUI } from './ui.js';

function initAccordion() {
  document.querySelectorAll('.accordion__trigger').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const expanded = trigger.getAttribute('aria-expanded') === 'true';
      const panelId = trigger.getAttribute('aria-controls');
      const panel = document.getElementById(panelId);
      trigger.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
      const icon = trigger.querySelector('[data-icon]');
      if (icon) icon.textContent = expanded ? '+' : '−';
    });
  });
}

function setError(fieldId, errId, msg) {
  const input = document.getElementById(fieldId);
  const err = document.getElementById(errId);
  if (msg) {
    input.classList.add('form__control_invalid');
    input.setAttribute('aria-invalid', 'true');
    err.textContent = msg;
  } else {
    input.classList.remove('form__control_invalid');
    input.setAttribute('aria-invalid', 'false');
    err.textContent = '';
  }
}

function initFeedbackForm() {
  const form = document.getElementById('feedback-form');
  const statusEl = document.getElementById('feedback-status');
  const fields = ['fb-name', 'fb-email', 'fb-topic', 'fb-message'];

  // Восстановление черновика из localStorage
  const draft = storage.getFeedbackDraft();
  if (draft) {
    fields.forEach((id) => {
      if (draft[id]) document.getElementById(id).value = draft[id];
    });
  }

  fields.forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      const nextDraft = {};
      fields.forEach((f) => {
        nextDraft[f] = document.getElementById(f).value;
      });
      storage.setFeedbackDraft(nextDraft);
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    statusEl.classList.remove('form__status_visible');

    const name = document.getElementById('fb-name').value.trim();
    const email = document.getElementById('fb-email').value.trim();
    const message = document.getElementById('fb-message').value.trim();
    const consent = document.getElementById('fb-consent').checked;

    let ok = true;
    if (name.length < 2) {
      setError('fb-name', 'err-name', 'Укажите имя (не менее 2 символов).');
      ok = false;
    } else {
      setError('fb-name', 'err-name', '');
    }

    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRe.test(email)) {
      setError('fb-email', 'err-email', 'Введите корректный адрес электронной почты.');
      ok = false;
    } else {
      setError('fb-email', 'err-email', '');
    }

    if (message.length < 15) {
      setError('fb-message', 'err-message', 'Сообщение должно содержать не менее 15 символов.');
      ok = false;
    } else {
      setError('fb-message', 'err-message', '');
    }

    const errConsent = document.getElementById('err-consent');
    if (!consent) {
      errConsent.textContent = 'Необходимо подтвердить согласие на обработку обращения.';
      ok = false;
    } else {
      errConsent.textContent = '';
    }

    if (!ok) return;

    storage.clearFeedbackDraft();
    form.reset();
    statusEl.textContent = `Спасибо, ${name}! Ваше обращение успешно прошло валидацию и зарегистрировано.`;
    statusEl.classList.add('form__status_visible');
  });
}

export function mount() {
  initAccordion();
  initFeedbackForm();
}

if (!window.__energyscopeBooted) {
  window.__energyscopeBooted = true;
  initCommonUI(mount);
}

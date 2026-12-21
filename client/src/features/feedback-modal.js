import { feedbackService as defaultFeedbackService } from '../services/feedback.js';
import { showFloatingToast } from './motion.js';

export function initFeedbackModal({
  doc = document,
  feedback = defaultFeedbackService,
  notify = (message, type = 'success') => showFloatingToast(message, { type, doc }),
} = {}) {
  const container = doc.querySelector('[data-feedback-container]');
  const form = doc.querySelector('[data-feedback-form]');
  if (!container || !form) {
    return;
  }

  const course = container.getAttribute('data-feedback-course') || 'python';

  function open() {
    container.classList.remove('hidden');
  }

  function close() {
    container.classList.add('hidden');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const ratingEl = form.querySelector('#avaliacao-geral');
    const commentsEl = form.querySelector('#comentarios');

    const result = feedback.submit({
      course,
      rating: ratingEl?.value,
      comments: commentsEl?.value ?? '',
    });

    if (!result.ok) {
      notify(result.error, 'error');
      return;
    }

    notify('Obrigado pelo seu feedback!', 'success');
    form.reset();
    close();
  });

  container.addEventListener('click', (event) => {
    if (event.target === container) {
      close();
    }
  });

  open();
}

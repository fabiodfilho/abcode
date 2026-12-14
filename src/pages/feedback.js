import { initAccessibility } from '../features/accessibility.js';
import { initFeedbackModal } from '../features/feedback-modal.js';
import { initFooter } from '../features/footer.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initFeedbackModal();
});

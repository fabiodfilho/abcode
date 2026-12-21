import { initAccessibility } from '../features/accessibility.js';
import { initFeedbackModal } from '../features/feedback-modal.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
import { initMotion } from '../features/motion.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initMotion();
  initFeedbackModal();
});

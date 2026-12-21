import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
import { initMotion } from '../features/motion.js';
import { initPageTransition } from '../features/page-transition.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initPageTransition();
  initMotion();
});

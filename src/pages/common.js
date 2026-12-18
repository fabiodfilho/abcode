import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
});

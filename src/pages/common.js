import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
});

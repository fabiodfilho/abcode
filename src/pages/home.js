import { initAccessibility } from '../features/accessibility.js';
import { initDotMatrixHands } from '../features/dot-matrix-hands.js';
import { initFooter } from '../features/footer.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initDotMatrixHands();
});

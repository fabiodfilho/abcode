import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';

export function bootCommon() {
  initAccessibility();
  initFooter();
}

document.addEventListener('DOMContentLoaded', bootCommon);

import { initAccessibility } from '../features/accessibility.js';
import { initAuthForm } from '../features/auth-form.js';
import { initFooter } from '../features/footer.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initAuthForm();
});

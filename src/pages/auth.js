import { initAccessibility } from '../features/accessibility.js';
import { initAuthForm } from '../features/auth-form.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initAuthForm();
});

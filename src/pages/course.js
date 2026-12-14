import { initAccessibility } from '../features/accessibility.js';
import { initCoursePage } from '../features/course-renderer.js';
import { initFooter } from '../features/footer.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initCoursePage();
});

import { initAccessibility } from '../features/accessibility.js';
import { initCoursePage } from '../features/course-renderer.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  const course = initCoursePage();
  if (course) {
    const watchLink = document.querySelector('[data-course-watch]');
    if (watchLink) {
      watchLink.setAttribute('href', `/aula?curso=${course.slug}`);
    }
  }
});

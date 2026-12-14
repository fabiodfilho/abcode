import { STORAGE_KEYS, VALIDATION } from '../config/constants.js';
import { localStore } from './storage.js';

/**
 * Serviço de avaliação/feedback de cursos.
 * Valida nota e comentários e persiste localmente para não descartar
 * as submissões do usuário.
 */
export function createFeedbackService(storage = localStore) {
  function list() {
    const items = storage.getJson(STORAGE_KEYS.FEEDBACKS, []);
    return Array.isArray(items) ? items : [];
  }

  function submit({ course = 'python', rating, comments = '' }) {
    const parsedRating = Number.parseInt(String(rating), 10);
    if (
      !Number.isInteger(parsedRating) ||
      parsedRating < VALIDATION.MIN_RATING ||
      parsedRating > VALIDATION.MAX_RATING
    ) {
      return { ok: false, error: 'Selecione uma avaliação válida entre 1 e 5.' };
    }

    const sanitizedComments = String(comments).trim().slice(0, VALIDATION.MAX_COMMENT_LENGTH);
    const entry = {
      course: String(course).trim() || 'python',
      rating: parsedRating,
      comments: sanitizedComments,
      submittedAt: new Date().toISOString(),
    };

    const items = list();
    items.push(entry);
    storage.setJson(STORAGE_KEYS.FEEDBACKS, items);

    return { ok: true, entry };
  }

  return Object.freeze({ list, submit });
}

export const feedbackService = createFeedbackService();

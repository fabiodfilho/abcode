// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createCourseProgressService } from '../../client/src/services/course-progress.js';
import { createFeedbackService } from '../../client/src/services/feedback.js';
import { createStorageAdapter } from '../../client/src/services/storage.js';

describe('courseProgressService', () => {
  it('alterna conclusão de módulos e persiste o estado', () => {
    const service = createCourseProgressService(createStorageAdapter(null));

    expect(service.isModuleCompleted('Python Developer', 0)).toBe(false);
    expect(service.toggleModule('Python Developer', 0)).toEqual({
      completed: true,
      completedModules: [0],
    });
    expect(service.isModuleCompleted('Python Developer', 0)).toBe(true);

    expect(service.toggleModule('Python Developer', 0)).toEqual({
      completed: false,
      completedModules: [],
    });
  });

  it('ignora dados inválidos armazenados na chave do curso', () => {
    const storage = createStorageAdapter(null);
    storage.setJson('Python Developer', ['x', -1, 2, null]);
    const service = createCourseProgressService(storage);
    expect(service.getCompletedModules('Python Developer')).toEqual([2]);
  });
});

describe('feedbackService', () => {
  it('valida avaliação e persiste feedback sanitizado', () => {
    const service = createFeedbackService(createStorageAdapter(null));

    expect(service.submit({ rating: 9 }).ok).toBe(false);
    expect(service.submit({ rating: 0 }).ok).toBe(false);

    const result = service.submit({ course: 'python', rating: '5', comments: '  Excelente curso!  ' });
    expect(result.ok).toBe(true);
    expect(result.entry.rating).toBe(5);
    expect(result.entry.comments).toBe('Excelente curso!');
    expect(service.list()).toHaveLength(1);
  });
});

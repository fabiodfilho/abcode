import { localStore } from './storage.js';

export function createCourseProgressService(storage = localStore) {
  function getCompletedModules(courseTitle) {
    const stored = storage.getJson(courseTitle, []);
    if (!Array.isArray(stored)) {
      return [];
    }
    return stored.filter((idx) => Number.isInteger(idx) && idx >= 0);
  }

  function isModuleCompleted(courseTitle, moduleIndex) {
    return getCompletedModules(courseTitle).includes(moduleIndex);
  }

  function toggleModule(courseTitle, moduleIndex) {
    const current = getCompletedModules(courseTitle);
    const alreadyDone = current.includes(moduleIndex);
    const updated = alreadyDone ? current.filter((idx) => idx !== moduleIndex) : [...current, moduleIndex];
    storage.setJson(courseTitle, updated);
    return { completed: !alreadyDone, completedModules: updated };
  }

  return Object.freeze({ getCompletedModules, isModuleCompleted, toggleModule });
}

export const courseProgressService = createCourseProgressService();

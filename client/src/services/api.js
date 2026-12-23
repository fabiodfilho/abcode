/**
 * Cliente HTTP centralizado para a API REST da ABCode (/api/*).
 * Envia automaticamente cookies HttpOnly (`credentials: 'include'`).
 */

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(path, { method = 'GET', body, headers = {} } = {}) {
  const options = {
    method,
    credentials: 'include',
    headers: { ...headers },
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data?.error || 'Não foi possível concluir a solicitação.', response.status);
  }

  return data;
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const api = Object.freeze({
  auth: {
    me: () => apiRequest('/api/auth/me'),
    login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
    register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload }),
    logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
  },
  users: {
    list: (filters = {}) => apiRequest(`/api/users${buildQuery(filters)}`),
    create: (payload) => apiRequest('/api/users', { method: 'POST', body: payload }),
    update: (id, payload) => apiRequest(`/api/users/${id}`, { method: 'PATCH', body: payload }),
    remove: (id) => apiRequest(`/api/users/${id}`, { method: 'DELETE' }),
  },
  courses: {
    list: ({ includeHidden = false } = {}) =>
      apiRequest(`/api/courses${buildQuery({ includeHidden: includeHidden ? 'true' : '' })}`),
    getBySlug: (slug, { includeHidden = false } = {}) =>
      apiRequest(
        `/api/courses/${encodeURIComponent(slug)}${buildQuery({ includeHidden: includeHidden ? 'true' : '' })}`,
      ),
    create: (payload) => apiRequest('/api/courses', { method: 'POST', body: payload }),
    update: (id, payload) => apiRequest(`/api/courses/${id}`, { method: 'PUT', body: payload }),
    toggleVisibility: (id, isPublished) =>
      apiRequest(`/api/courses/${id}/visibility`, {
        method: 'PATCH',
        body: isPublished !== undefined ? { is_published: isPublished } : {},
      }),
    remove: (id) => apiRequest(`/api/courses/${id}`, { method: 'DELETE' }),
  },
  lessons: {
    list: (filters = {}) => {
      if (typeof filters === 'string') {
        return apiRequest(`/api/lessons${filters}`);
      }
      return apiRequest(
        `/api/lessons${buildQuery({
          courseId: filters.courseId,
          slug: filters.slug,
          includeHidden: filters.includeHidden ? 'true' : '',
        })}`,
      );
    },
    create: (payload) => apiRequest('/api/lessons', { method: 'POST', body: payload }),
    update: (id, payload) => apiRequest(`/api/lessons/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => apiRequest(`/api/lessons/${id}`, { method: 'DELETE' }),
  },
  progress: {
    get: () => apiRequest('/api/progress'),
    complete: (lessonId, evidence = null) =>
      apiRequest(`/api/progress/${lessonId}`, {
        method: 'POST',
        body: evidence ? { evidence } : undefined,
      }),
    saveStep: (lessonId, payload) =>
      apiRequest(`/api/progress/${lessonId}/step`, { method: 'POST', body: payload }),
    updateGoal: (weeklySessionsTarget) =>
      apiRequest('/api/progress/goal', {
        method: 'PUT',
        body: { weekly_sessions_target: weeklySessionsTarget },
      }),
    submitModuleValidation: (payload) =>
      apiRequest('/api/progress/module-validation', { method: 'POST', body: payload }),
    migrateGuest: (entries) =>
      apiRequest('/api/progress/migrate-guest', { method: 'POST', body: { entries } }),
  },
  learning: {
    glossary: (q = '') => apiRequest(`/api/learning/glossary${buildQuery({ q })}`),
    createGlossaryTerm: (payload) => apiRequest('/api/learning/glossary', { method: 'POST', body: payload }),
    updateGlossaryTerm: (id, payload) =>
      apiRequest(`/api/learning/glossary/${id}`, { method: 'PUT', body: payload }),
    deleteGlossaryTerm: (id) => apiRequest(`/api/learning/glossary/${id}`, { method: 'DELETE' }),
    moduleValidations: () => apiRequest('/api/learning/module-validations'),
    markWeekStoryRead: (payload) => apiRequest('/api/learning/week-story', { method: 'POST', body: payload }),
    submitWeekQuiz: (payload) => apiRequest('/api/learning/week-quiz', { method: 'POST', body: payload }),
    submitPulse: (payload) => apiRequest('/api/learning/pulse', { method: 'POST', body: payload }),
    submitAccessibilityReport: (payload) =>
      apiRequest('/api/learning/accessibility-report', { method: 'POST', body: payload }),
    recordD0Event: (payload) => apiRequest('/api/learning/d0-event', { method: 'POST', body: payload }),
    adminMetrics: () => apiRequest('/api/learning/admin/metrics'),
    updateAccessibilityReport: (id, status) =>
      apiRequest(`/api/learning/admin/accessibility-reports/${id}`, { method: 'PATCH', body: { status } }),
  },
});

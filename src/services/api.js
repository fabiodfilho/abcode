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
    complete: (lessonId) => apiRequest(`/api/progress/${lessonId}`, { method: 'POST' }),
  },
});

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const REQUEST_TIMEOUT_MS = 20000; // 20s timeout for slow 3G networks

let onUnauthorizedCallback = null;

export function registerUnauthorizedHandler(cb) {
  onUnauthorizedCallback = cb;
}

export function getStoredToken() {
  return localStorage.getItem('asha_awaaz_token');
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('asha_awaaz_token', token);
  else localStorage.removeItem('asha_awaaz_token');
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || REQUEST_TIMEOUT_MS);

  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({
      success: false,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected response from server'
    }));

    if (!res.ok) {
      if (res.status === 401 && onUnauthorizedCallback && !path.startsWith('/auth/')) {
        onUnauthorizedCallback(data.message || 'Session expired');
      }
      const err = new Error(data.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = data.code || 'API_ERROR';
      err.data = data;
      throw err;
    }

    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Network slow or timed out (20s). Please check connection and retry.');
      timeoutErr.code = 'NETWORK_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: () => request('/health'),
  login: (phone, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) }),
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),

  processAudio: (formData) => request('/voice/process', { method: 'POST', body: formData }),
  parseText: (text, preferredLanguage) =>
    request('/voice/parse-text', { method: 'POST', body: JSON.stringify({ text, preferredLanguage }) }),
  correctDraft: (payloadOrFormData) =>
    request('/voice/correct', {
      method: 'POST',
      body: payloadOrFormData instanceof FormData ? payloadOrFormData : JSON.stringify(payloadOrFormData)
    }),

  listBeneficiaries: (type) => request(`/beneficiaries${type ? `?type=${encodeURIComponent(type)}` : ''}`),
  searchBeneficiaries: (q) => request(`/beneficiaries/search?q=${encodeURIComponent(q || '')}`),
  createBeneficiary: (payload) => request('/beneficiaries', { method: 'POST', body: JSON.stringify(payload) }),
  updateBeneficiary: (id, payload) => request(`/beneficiaries/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  createVisit: (payload) => request('/visits', { method: 'POST', body: JSON.stringify(payload) }),
  bulkSyncVisits: (visits) => request('/visits/bulk-sync', { method: 'POST', body: JSON.stringify({ visits }) }),
  listVisits: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    ).toString();
    return request(`/visits${qs ? `?${qs}` : ''}`);
  },
  updateVisit: (id, payload) => request(`/visits/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteVisit: (id) => request(`/visits/${id}`, { method: 'DELETE' }),

  dashboardStats: () => request('/dashboard/stats')
};

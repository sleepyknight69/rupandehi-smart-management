import { getFriendlyErrorMessage, showPopupAlert } from './alert';

export { getFriendlyErrorMessage, showPopupAlert };

const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  requiresPasswordChange?: boolean;
  constructor(message: string, status: number, requiresPasswordChange?: boolean) {
    super(message);
    this.status = status;
    this.requiresPasswordChange = requiresPasswordChange;
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {},
  retryCount = 0
): Promise<T> {
  const isMasterEndpoint = endpoint.startsWith('/master');
  const token = isMasterEndpoint
    ? localStorage.getItem('rsm_master_admin_token')
    : localStorage.getItem('rsm_token');
  const activeBusinessId = localStorage.getItem('rsm_active_business_id');
  const supportToken = localStorage.getItem('rsm_support_token');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {})
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (!isMasterEndpoint && activeBusinessId) {
    headers['x-business-id'] = activeBusinessId;
  }

  if (!isMasterEndpoint && supportToken) {
    headers['x-support-token'] = supportToken;
  }

  let response: Response;
  const isGet = !options.method || options.method === 'GET';

  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    });
  } catch (netErr: any) {
    if (isGet && retryCount < 3) {
      window.dispatchEvent(new CustomEvent('rsm_server_connecting', { detail: { retry: retryCount + 1 } }));
      await new Promise(r => setTimeout(r, 2000 * (retryCount + 1)));
      return apiRequest<T>(endpoint, options, retryCount + 1);
    }
    const friendlyMsg = getFriendlyErrorMessage(netErr);
    showPopupAlert(friendlyMsg, 'Connection Error');
    throw new ApiError(friendlyMsg, 0);
  }

  // Handle binary downloads (e.g. CSV, XLSX, JSON backup)
  const contentType = response.headers.get('content-type');
  if (
    contentType &&
    (contentType.includes('csv') ||
      contentType.includes('spreadsheet') ||
      contentType.includes('application/octet-stream') ||
      contentType.includes('application/gzip'))
  ) {
    if (!response.ok) {
      showPopupAlert('Export failed. Please try again.', 'Export Notice');
      throw new ApiError('Export failed', response.status);
    }
    const blob = await response.blob();
    return blob as unknown as T;
  }

  // Auto-retry cold starts: Render free tier returns 502/503/504 while spinning up
  if ((response.status === 502 || response.status === 503 || response.status === 504) && isGet) {
    if (retryCount < 4) {
      window.dispatchEvent(new CustomEvent('rsm_server_connecting', { detail: { retry: retryCount + 1, status: response.status } }));
      await new Promise(r => setTimeout(r, 2500));
      return apiRequest<T>(endpoint, options, retryCount + 1);
    }
  }

  window.dispatchEvent(new Event('rsm_server_connected'));

  let data: any = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const rawError = data.error || data.message || `Server is temporarily starting up (Status ${response.status}). Please wait a few seconds and retry.`;
    const friendlyMsg = getFriendlyErrorMessage(rawError);

    if (response.status === 401) {
      if (isMasterEndpoint && !endpoint.includes('/master/auth/login')) {
        localStorage.removeItem('rsm_master_admin_token');
        window.dispatchEvent(new Event('rsm_master_unauthorized'));
      } else if (!isMasterEndpoint && !endpoint.includes('/auth/login')) {
        localStorage.removeItem('rsm_token');
        window.dispatchEvent(new Event('rsm_unauthorized'));
      }
    }

    // Immediately pop up alert for mutations (POST, PUT, DELETE) so user sees operation errors
    if (options.method && options.method !== 'GET') {
      showPopupAlert(friendlyMsg, 'Notice');
    }

    throw new ApiError(friendlyMsg, response.status, data.requiresPasswordChange);
  }

  return data;
}

export const api = {
  get: <T = any>(endpoint: string) => apiRequest<T>(endpoint, { method: 'GET' }),
  post: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: <T = any>(endpoint: string, body?: any) =>
    apiRequest<T>(endpoint, { method: 'DELETE', body: body ? JSON.stringify(body) : undefined }),
  download: async (endpoint: string, defaultFilename: string) => {
    try {
      const isMasterEndpoint = endpoint.startsWith('/master');
      const token = isMasterEndpoint
        ? localStorage.getItem('rsm_master_admin_token')
        : localStorage.getItem('rsm_token');
      const activeBusinessId = localStorage.getItem('rsm_active_business_id');
      const supportToken = localStorage.getItem('rsm_support_token');

      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (!isMasterEndpoint && activeBusinessId) headers['x-business-id'] = activeBusinessId;
      if (!isMasterEndpoint && supportToken) headers['x-support-token'] = supportToken;

      const res = await fetch(`${API_BASE}${endpoint}`, { headers });
      if (!res.ok) {
        showPopupAlert('Download failed. Please try again.', 'Export Notice');
        throw new Error('Download failed');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      const friendlyMsg = getFriendlyErrorMessage(err);
      showPopupAlert(friendlyMsg, 'Export Error');
      throw err;
    }
  },

  // AI Assistant API
  ai: {
    chat: async (messages: { role: string; content: string }[], conversationId?: string, overrideToken?: string) => {
      return api.post('/ai/chat', { messages, conversationId, overrideToken });
    },
    verifyOverride: async (password: string) => api.post('/ai/verify-override', { password }),
    getConversations: async () => api.get('/ai/conversations'),
    getMessages: async (conversationId: string) => api.get(`/ai/conversations/${conversationId}/messages`),
    deleteConversation: async (conversationId: string) => api.delete(`/ai/conversations/${conversationId}`),
    renameConversation: async (conversationId: string, title: string) => api.put(`/ai/conversations/${conversationId}`, { title }),
    getConfig: async () => api.get('/ai/config'),
    updateConfig: async (config: any) => api.put('/ai/config', config),
    testConnection: async () => api.post('/ai/test-connection'),
    getAvailableTools: async () => api.get('/ai/available-tools'),
    getSuggestions: async (page?: string) => api.get(`/ai/suggestions${page ? `?page=${page}` : ''}`),
    getActivityLogs: async (params?: { limit?: number; offset?: number; userId?: number; businessId?: string }) => {
      const query = new URLSearchParams();
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.offset) query.set('offset', String(params.offset));
      if (params?.userId) query.set('userId', String(params.userId));
      if (params?.businessId) query.set('businessId', params.businessId);
      return api.get(`/ai/activity-logs?${query.toString()}`);
    },
    getUsageStats: async (periodDays?: number) => api.get(`/ai/usage-stats${periodDays ? `?periodDays=${periodDays}` : ''}`),
  }
};

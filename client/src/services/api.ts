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
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('rsm_token');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {})
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    });
  } catch (netErr: any) {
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
      contentType.includes('application/octet-stream'))
  ) {
    if (!response.ok) {
      showPopupAlert('Export failed. Please try again.', 'Export Notice');
      throw new ApiError('Export failed', response.status);
    }
    const blob = await response.blob();
    return blob as unknown as T;
  }

  let data: any = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const rawError = data.error || data.message || `Request failed with status ${response.status}`;
    const friendlyMsg = getFriendlyErrorMessage(rawError);

    if (response.status === 401 && !endpoint.includes('/auth/login')) {
      localStorage.removeItem('rsm_token');
      window.dispatchEvent(new Event('rsm_unauthorized'));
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
  delete: <T = any>(endpoint: string) => apiRequest<T>(endpoint, { method: 'DELETE' }),
  download: async (endpoint: string, defaultFilename: string) => {
    try {
      const token = localStorage.getItem('rsm_token');
      const res = await fetch(`${API_BASE}${endpoint}`, {
        headers: {
          Authorization: token ? `Bearer ${token}` : ''
        }
      });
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
  }
};

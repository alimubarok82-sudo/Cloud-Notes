import { getAccessToken } from './firebase';

const API_URL = (import.meta as any).env.VITE_APP_URL || '';

async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const token = getAccessToken();
  if (!token) throw new Error("No access token available");

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type') && options.method !== 'GET' && options.method !== 'DELETE') {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_URL}${url}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || response.statusText);
  }

  return response.json();
}

export const getFiles = (folderId?: string, query?: string) => {
  let url = '/api/files';
  const params = new URLSearchParams();
  if (folderId) params.append('folderId', folderId);
  if (query) params.append('q', query);
  const qs = params.toString();
  if (qs) url += `?${qs}`;
  return fetchWithAuth(url);
};

export const getStarredFiles = () => fetchWithAuth('/api/files/starred');
export const getTrashFiles = () => fetchWithAuth('/api/files/trash');

export const getFileMeta = (id: string) => fetchWithAuth(`/api/files/${id}/meta`);

export const getFileContent = async (id: string) => {
  const token = getAccessToken();
  const response = await fetch(`${API_URL}/api/files/${id}/content`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) throw new Error("Failed to fetch content");
  
  // Could be plain text or JSON
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return response.json();
  }
  return response.text();
};

export const getFileStreamUrl = (id: string) => {
  const token = getAccessToken();
  if (!token) return '';
  return `${API_URL}/api/files/${id}/stream?token=${token}`;
};

export const createFile = (name: string, isFolder: boolean = false, folderId?: string, content?: any) => {
  return fetchWithAuth('/api/files', {
    method: 'POST',
    body: JSON.stringify({ name, isFolder, folderId, content })
  });
};

export const updateFile = (id: string, updates: { name?: string; content?: any; starred?: boolean; trashed?: boolean; addParents?: string; removeParents?: string }) => {
  return fetchWithAuth(`/api/files/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates)
  });
};

export const deleteFile = (id: string) => {
  return fetchWithAuth(`/api/files/${id}`, { method: 'DELETE' });
};

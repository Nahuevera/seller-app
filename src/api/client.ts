import * as SecureStore from 'expo-secure-store';

export const GATEWAY_URL =
  (process.env.EXPO_PUBLIC_API_URL as string) || 'http://localhost:3000';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let token: string | null = null;
  try {
    token = await SecureStore.getItemAsync('token');
  } catch (_) {}

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) headers['Authorization'] = `Bearer ${token}`;

  // Romper caché agregando timestamp en GETs
  const isGet = !options.method || options.method === 'GET';
  const separator = path.includes('?') ? '&' : '?';
  const finalPath = isGet ? `${path}${separator}_t=${Date.now()}` : path;

  const response = await fetch(`${GATEWAY_URL}${finalPath}`, { ...options, headers });

  if (response.status === 401) {
    await SecureStore.deleteItemAsync('token').catch(() => {});
    await SecureStore.deleteItemAsync('user').catch(() => {});
  }

  const data = await response.json();

  if (!response.ok) throw { response: { status: response.status, data } };

  return data as T;
}

export const api = {
  get:    <T>(path: string)                 => request<T>(path, { method: 'GET' }),
  post:   <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST',   body: body ? JSON.stringify(body) : undefined }),
  put:    <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT',    body: body ? JSON.stringify(body) : undefined }),
  patch:  <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH',  body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string)                 => request<T>(path, { method: 'DELETE' }),
};

export default api;
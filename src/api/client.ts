import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// ─── URL del backend ──────────────────────────────────────────────────────────
//
//  Cómo funciona según el entorno:
//
//  1. EXPO_PUBLIC_API_URL definida en .env  →  usa ese valor (recomendado para APK)
//  2. Emulador Android sin .env             →  10.0.2.2:3000 (alias de localhost del host)
//  3. Expo Go / Dev client en celular       →  necesita la IP local del host (ver abajo)
//
//  Para APK instalada en celular físico:
//  - El celular y la PC deben estar en la misma red WiFi
//  - Averiguá tu IP local: en Windows → ipconfig | en Mac/Linux → ifconfig
//  - Poné en .env:  EXPO_PUBLIC_API_URL=http://192.168.X.X:3000
//  - Rebuild: eas build --platform android --profile preview
//
// ─────────────────────────────────────────────────────────────────────────────

function resolveApiUrl(): string {
  // Prioridad 1: variable de entorno explícita (set en .env antes del build)
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // Prioridad 2: emulador Android → 10.0.2.2 es el host desde el emulador
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000';
  }

  // Prioridad 3: iOS simulator → localhost funciona directo
  return 'http://localhost:3000';
}

export const GATEWAY_URL = resolveApiUrl();

// console.log('[API] Using gateway:', GATEWAY_URL);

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

  // Romper caché en GETs
  const isGet = !options.method || options.method === 'GET';
  const separator = path.includes('?') ? '&' : '?';
  const finalPath = isGet ? `${path}${separator}_t=${Date.now()}` : path;

  let response: Response;
  try {
    response = await fetch(`${GATEWAY_URL}${finalPath}`, { ...options, headers });
  } catch (err: any) {
    // Error de red: dar mensaje claro con la URL que falló
    console.error('[API] Network error →', GATEWAY_URL, err?.message);
    throw {
      response: {
        status: 0,
        data: {
          error: `No se pudo conectar al servidor (${GATEWAY_URL}). ` +
                 `Verificá que el backend esté corriendo y que la IP sea correcta.`,
        },
      },
    };
  }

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
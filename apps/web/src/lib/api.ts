import type { ApiErrorBody } from '@lovesync/shared';

let csrfToken: string | null = null;

export function setCsrfToken(token: string) {
  csrfToken = token;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = /(?:^|;\s*)ls_csrf=([^;]+)/.exec(document.cookie);
  return match ? decodeURIComponent(match[1]!) : null;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { isFormData?: boolean } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const token = csrfToken || readCsrfCookie();
    if (token) {
      headers.set('X-CSRF-Token', token);
    }
  }

  if (options.body && !options.isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let errCode = 'REQUEST_FAILED';
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as ApiErrorBody;
      if (data?.error?.code) errCode = data.error.code;
      if (data?.error?.message) errMsg = data.error.message;
    } catch {
      // non-JSON error body
    }
    throw new ApiClientError(res.status, errCode, errMsg);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function uploadPrivateImage(
  blob: Blob,
  purpose: 'sealed' | 'chat' | 'voice' | 'memory' | 'capsule' | 'puzzle' | 'drawing',
  filename = 'image.png',
  durationSec?: number,
) {
  const form = new FormData();
  form.append('file', blob, filename);
  const durQuery = durationSec && Number.isFinite(durationSec) ? `&durationSec=${encodeURIComponent(String(durationSec))}` : '';
  return apiFetch<{
    attachment: {
      id: string;
      mimeType: string;
      sizeBytes: number;
      width: number | null;
      height: number | null;
      durationSec: number | null;
      url: string;
      createdAt: string;
    };
  }>(`/api/attachments?purpose=${encodeURIComponent(purpose)}${durQuery}`, {
    method: 'POST',
    body: form,
    isFormData: true,
  });
}

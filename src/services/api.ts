import axios, { AxiosError, AxiosRequestConfig } from "axios";
import { AuthSession } from "../types/api";

export type { AuthSession };

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export function getStoredSession(): AuthSession | null {
  try {
    if (typeof window === "undefined") return null;
    const raw =
      window.localStorage?.getItem("medivance_session") ||
      window.sessionStorage?.getItem("medivance_session") ||
      window.localStorage?.getItem("riskwise_session");
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function storeSession(session: AuthSession | null, remember = true): void {
  try {
    if (typeof window === "undefined") return;
    if (!session) {
      window.localStorage?.removeItem("medivance_session");
      window.sessionStorage?.removeItem("medivance_session");
      window.localStorage?.removeItem("riskwise_session");
    } else if (remember) {
      window.sessionStorage?.removeItem("medivance_session");
      window.localStorage?.setItem("medivance_session", JSON.stringify(session));
    } else {
      window.localStorage?.removeItem("medivance_session");
      window.localStorage?.removeItem("riskwise_session");
      window.sessionStorage?.setItem("medivance_session", JSON.stringify(session));
    }
  } catch {
    // ignore storage restrictions
  }
}

export const httpClient = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

httpClient.interceptors.request.use((config) => {
  const session = getStoredSession();
  if (session?.access_token) {
    config.headers.set("Authorization", `Bearer ${session.access_token}`);
  }
  return config;
});

let refreshPromise: Promise<AuthSession | null> | null = null;

async function refreshAccessToken(): Promise<AuthSession | null> {
  if (refreshPromise) return refreshPromise;
  const current = getStoredSession();
  if (!current?.refresh_token) return null;

  refreshPromise = (async () => {
    try {
      const res = await axios.post<AuthSession>(`${API_BASE}/api/v1/auth/refresh`, {
        refresh_token: current.refresh_token,
      });
      storeSession(res.data);
      return res.data;
    } catch {
      storeSession(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function extractAxiosErrorMessage(err: unknown): string {
  if (axios.isCancel(err)) return "Request cancelled.";
  const axErr = err as AxiosError<{ detail?: unknown }>;
  if (!axErr.response) {
    return "Cannot reach the MediVance AI backend server on http://127.0.0.1:8000. Start the backend server first.";
  }
  const detail = axErr.response.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((d: any) => d?.msg || JSON.stringify(d)).join("; ");
  }
  if (detail) return JSON.stringify(detail);
  return `Request failed (${axErr.response.status})`;
}

async function request<T>(config: AxiosRequestConfig, allowRefresh = true): Promise<T> {
  try {
    const res = await httpClient.request<T>(config);
    return res.data;
  } catch (err) {
    const axErr = err as AxiosError;
    if (
      axErr.response?.status === 401 &&
      allowRefresh &&
      typeof config.url === "string" &&
      !config.url.includes("/auth/")
    ) {
      const refreshed = await refreshAccessToken();
      if (refreshed?.access_token) {
        return request<T>(config, false);
      }
    }
    throw new Error(extractAxiosErrorMessage(err));
  }
}

export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig) => request<T>({ ...config, method: "GET", url }),
  post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "POST", url, data }),
  put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "PUT", url, data }),
  patch: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "PATCH", url, data }),
  download: async (url: string, filename: string) => {
    const blob = await request<Blob>({ method: "GET", url, responseType: "blob" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  },
};

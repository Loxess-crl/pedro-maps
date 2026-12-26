import axios, { isAxiosError } from "axios";
import { API_BASE_URL } from "@/config/config";
import SecureStoreService from "./secureStoreService";

export type SessionProblem = "expired" | "inactive";

// What the API answers (403) when an administrator deactivated the account.
const INACTIVE_ACCOUNT_MESSAGE = "Usuario no activo";

let showErrorCallback: ((problem: SessionProblem) => void) | null = null;

export function setErrorHandler(callback: (problem: SessionProblem) => void) {
  showErrorCallback = callback;
}

if (!API_BASE_URL) {
  throw new Error(
    "Missing EXPO_PUBLIC_API_URL. Configure the API URL including the /api prefix."
  );
}

const baseURL = API_BASE_URL;
const axiosClient = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
    "ngrok-skip-browser-warning": "pedromaps",
  },
});

axiosClient.interceptors.request.use(async (config) => {
  const token = await SecureStoreService.getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (res) => res,
  (err) => {
    console.log("API request failed:", err.response?.status ?? err.message);
    // Without a token it is a failed login, not an expired session. Closing an
    // expired session also fails, and the user already knows it expired.
    const hadSession =
      Boolean(err.config?.headers?.Authorization) &&
      err.config?.url !== "/auth/logout";
    if (hadSession && err.response?.status === 401) {
      showErrorCallback?.("expired");
    } else if (
      hadSession &&
      err.response?.status === 403 &&
      err.response.data?.message === INACTIVE_ACCOUNT_MESSAGE
    ) {
      showErrorCallback?.("inactive");
    }
    return Promise.reject(err);
  }
);

export default axiosClient;

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : fallback;
  }
  if (!error.response) {
    return "No se pudo conectar con el servidor. Revisa tu conexión a Internet.";
  }
  if (error.response.status === 429) {
    return "Demasiados intentos. Espera un minuto y vuelve a probar.";
  }
  const { errors, message } = error.response.data ?? {};
  const [firstError] = Object.values<string[]>(errors ?? {}).flat();
  return firstError || message || fallback;
}

export const axiosClientWithoutToken = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
});

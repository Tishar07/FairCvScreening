import axios from "axios";
import { getStoredLanguage } from "../i18n/translations";

const TOKEN_STORAGE_KEY = "access_token";

const api = axios.create({
    baseURL: import.meta.env.VITE_SERVER_URL,
    headers: {
        "Content-Type": "application/json",
    },
});

api.interceptors.request.use((config) => {
    let token = null;
    try {
        token = localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
        token = null;
    }

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    const language = getStoredLanguage();
    config.headers["X-App-Language"] = language;
    config.headers["Accept-Language"] = language;
    if (config.data instanceof FormData) {
        if (typeof config.headers.delete === "function") {
            config.headers.delete("Content-Type");
        } else {
            delete config.headers["Content-Type"];
        }
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error?.response?.status;
        const requestUrl = error?.config?.url || "";
        const isAuthEndpoint = requestUrl.includes("/auth/");
        const driveAuthHeader = error?.response?.headers?.["x-drive-auth-error"];
        const errorDetail = String(error?.response?.data?.detail || "").toLowerCase();
        const isDriveAuthError =
            driveAuthHeader === "true" ||
            (requestUrl.includes("/drive/") && errorDetail.includes("google"));

        if (status === 401 && !isAuthEndpoint && !isDriveAuthError) {
            try {
                localStorage.removeItem(TOKEN_STORAGE_KEY);
            } catch {
                // Ignore storage errors when site data is restricted.
            }
            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event("auth:unauthorized"));
            }
        }

        return Promise.reject(error);
    }
);

export default api;
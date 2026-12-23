import api from "../API/axios";

const TOKEN_STORAGE_KEY = "access_token";

export const GOOGLE_DRIVE_SCOPES =
    "openid email profile https://www.googleapis.com/auth/drive.file";

export const getStoredToken = () => {
    try {
        return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
        return null;
    }
};

export const setStoredToken = (token) => {
    try {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } catch {
        // Ignore storage errors when site data is restricted.
    }
};

export const clearStoredToken = () => {
    try {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
        // Ignore storage errors when site data is restricted.
    }
};

export const getSafeRedirectPath = (from) => {
    if (!from || typeof from.pathname !== "string") {
        return "/";
    }
    const path = `${from.pathname}${from.search || ""}${from.hash || ""}`;
    if (
        !path.startsWith("/") ||
        path.startsWith("//") ||
        path === "/Auth" ||
        path === "/Unauthorised" ||
        path === "/Unauthorized"
    ) {
        return "/";
    }
    return path;
};

export const googleLogin = async (googlePayload) => {
    const body =
        typeof googlePayload === "string"
            ? { token: googlePayload }
            : googlePayload;
    const res = await api.post("/auth/google", body);
    return res.data;
};

export const getCurrentUser = async () => {
    const token = getStoredToken();
    if (!token) {
        return null;
    }

    try {
        const res = await api.get("/users/me");
        if (res.data && res.data.id) {
            return res.data;
        }
        clearStoredToken();
        return null;
    } catch (error) {
        if (error?.response?.status === 401 || error?.response?.status === 403) {
            clearStoredToken();
        }
        console.warn("Cannot fetch current User ", error?.message || error);
        return null;
    }
};
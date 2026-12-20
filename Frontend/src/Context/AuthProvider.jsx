import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthContext } from "./AuthContext";
import {
    clearStoredToken,
    getCurrentUser,
    getStoredToken,
    setStoredToken,
} from "../Services/authServices";

const TOKEN_STORAGE_KEY = "access_token";

/**
 * Provides application-wide authentication state, token persistence,
 * cross-tab synchronization, and automatic session invalidation on 401s.
 */
export function AuthProvider({ children }) {
    const queryClient = useQueryClient();
    const [token, setToken] = useState(getStoredToken);

    const { data: user = null, isLoading: isUserQueryLoading } = useQuery({
        queryKey: ["currentUser", token],
        queryFn: getCurrentUser,
        enabled: Boolean(token),
        retry: false,
        staleTime: 5 * 60 * 1000,
    });

    const isLoading = Boolean(token) && isUserQueryLoading;
    const isAuthenticated = Boolean(token && user && user.id);

    const loginWithSession = useCallback(
        (authData) => {
            if (!authData?.access_token) {
                return;
            }
            setStoredToken(authData.access_token);
            if (authData.user?.id) {
                queryClient.setQueryData(
                    ["currentUser", authData.access_token],
                    authData.user
                );
            }
            setToken(authData.access_token);
        },
        [queryClient]
    );

    const logout = useCallback(() => {
        clearStoredToken();
        setToken(null);
        queryClient.clear();
    }, [queryClient]);

    useEffect(() => {
        const handleUnauthorized = () => {
            clearStoredToken();
            setToken(null);
            queryClient.clear();
        };

        const handleStorage = (event) => {
            if (event.key !== TOKEN_STORAGE_KEY && event.key !== null) {
                return;
            }
            const nextToken = event.key === null ? null : event.newValue;
            setToken(nextToken || null);
            if (!nextToken) {
                queryClient.clear();
            }
        };

        window.addEventListener("auth:unauthorized", handleUnauthorized);
        window.addEventListener("storage", handleStorage);

        return () => {
            window.removeEventListener("auth:unauthorized", handleUnauthorized);
            window.removeEventListener("storage", handleStorage);
        };
    }, [queryClient]);

    const value = useMemo(
        () => ({
            token,
            user: isAuthenticated ? user : null,
            isAuthenticated,
            isLoading,
            loginWithSession,
            logout,
        }),
        [token, user, isAuthenticated, isLoading, loginWithSession, logout]
    );

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

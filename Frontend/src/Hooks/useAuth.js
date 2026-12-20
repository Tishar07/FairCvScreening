import { useContext } from "react";
import { AuthContext } from "../Context/AuthContext";

/**
 * Hook for reading authentication state (`user`, `isAuthenticated`, `isLoading`)
 * and triggering session login/logout updates.
 */
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}

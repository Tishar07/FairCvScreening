import { Spinner } from "react-bootstrap";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../Hooks/useAuth";
import { useLanguage } from "../Hooks/useLanguage";

/**
 * Enforces UI authorization on protected routes.
 * Redirects unauthenticated users to `/Unauthorised` while preserving
 * the attempted location so they can return after signing in.
 */
export default function ProtectedRoute({ children }) {
    const { isAuthenticated, isLoading } = useAuth();
    const { t } = useLanguage();
    const location = useLocation();

    if (isLoading) {
        return (
            <main
                className="min-vh-100 d-flex flex-column align-items-center justify-content-center text-body gap-3"
                aria-busy="true"
            >
                <Spinner animation="border" role="status">
                    <span className="visually-hidden">
                        {t("protected.verifyingAuth")}
                    </span>
                </Spinner>
                <p className="text-body-secondary mb-0">
                    {t("protected.verifyingSession")}
                </p>
            </main>
        );
    }

    if (!isAuthenticated) {
        return (
            <Navigate
                to="/Unauthorised"
                state={{ from: location }}
                replace
            />
        );
    }

    return children ?? <Outlet />;
}

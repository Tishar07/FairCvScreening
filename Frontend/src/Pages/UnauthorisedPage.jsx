import { useEffect } from "react";
import { Button, Card, Container } from "react-bootstrap";
import { Link, Navigate, useLocation } from "react-router-dom";
import ThemisLogo from "../Assets/ThemisLogo.png";
import { useAuth } from "../Hooks/useAuth";
import { useTheme } from "../Hooks/useTheme";
import { getSafeRedirectPath } from "../Services/authServices";

export default function UnauthorisedPage() {
    const { isAuthenticated, isLoading } = useAuth();
    const { isDark } = useTheme();
    const location = useLocation();
    const fromLocation = location.state?.from;
    const redirectPath = getSafeRedirectPath(fromLocation);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = "Unauthorised | ThemisCV";
        return () => {
            document.title = previousTitle;
        };
    }, []);

    if (!isLoading && isAuthenticated) {
        return <Navigate to={redirectPath} replace />;
    }

    return (
        <div className="unauthorised-page min-vh-100 d-flex flex-column text-body">
            <main className="flex-grow-1 d-flex align-items-center justify-content-center py-5">
                <Container className="d-flex justify-content-center">
                    <Card
                        className="themis-card border-secondary shadow rounded-4 w-100 bg-body-tertiary"
                        style={{ maxWidth: "460px" }}
                    >
                        <Card.Body className="p-4 p-md-5 text-center">
                            <div className="d-inline-flex align-items-center justify-content-center mb-3">
                                <img
                                    src={ThemisLogo}
                                    alt="ThemisCV logo"
                                    width={56}
                                    height={56}
                                />
                            </div>

                            <div className="mb-3">
                                <span
                                    className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill small fw-semibold"
                                    style={{
                                        backgroundColor: "var(--status-danger-bg)",
                                        color: "var(--status-danger-text)",
                                        border: "1px solid var(--status-danger-border)",
                                    }}
                                >
                                    <i className="bi bi-shield-lock-fill" aria-hidden="true"></i>
                                    401 · Unauthorised
                                </span>
                            </div>

                            <h1 className="h2 fw-bold mb-2">Unauthorised Access</h1>

                            <p className="text-body-secondary mb-4">
                                You need to sign in to access ThemisCV recruitment
                                tools and candidate data.
                            </p>

                            {fromLocation?.pathname && fromLocation.pathname !== "/" && (
                                <p className="small text-body-secondary mb-4">
                                    Requested page:{" "}
                                    <code>{fromLocation.pathname}</code>
                                </p>
                            )}

                            <Button
                                as={Link}
                                to="/Auth"
                                state={{ from: fromLocation }}
                                variant={isDark ? "light" : "dark"}
                                size="lg"
                                className="w-100 fw-semibold d-inline-flex align-items-center justify-content-center gap-2"
                            >
                                <i className="bi bi-box-arrow-in-right" aria-hidden="true"></i>
                                Go to Sign In
                            </Button>

                            <div className="d-flex align-items-center gap-3 my-4">
                                <hr className="flex-grow-1" />
                                <span className="text-body-secondary small">
                                    SECURE ACCESS
                                </span>
                                <hr className="flex-grow-1" />
                            </div>

                            <p className="text-body-secondary small mb-0">
                                <i className="bi bi-lock me-2" aria-hidden="true"></i>
                                Access requires an authenticated Google account.
                            </p>
                        </Card.Body>
                    </Card>
                </Container>
            </main>

            <footer className="text-center py-3 text-body-secondary small">
                © {new Date().getFullYear()} ThemisCV · Fairer recruitment through
                technology
            </footer>
        </div>
    );
}

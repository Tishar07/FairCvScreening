import { useEffect } from "react";
import { Button, Card, Container } from "react-bootstrap";
import { Link, Navigate, useLocation } from "react-router-dom";
import ThemisLogo from "../Assets/ThemisLogo.png";
import { useAuth } from "../Hooks/useAuth";
import { useTheme } from "../Hooks/useTheme";
import { useLanguage } from "../Hooks/useLanguage";
import { getSafeRedirectPath } from "../Services/authServices";

export default function UnauthorisedPage() {
    const { isAuthenticated, isLoading } = useAuth();
    const { isDark } = useTheme();
    const { t } = useLanguage();
    const location = useLocation();
    const fromLocation = location.state?.from;
    const redirectPath = getSafeRedirectPath(fromLocation);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = t("unauth.pageTitle");
        return () => {
            document.title = previousTitle;
        };
    }, [t]);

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
                                    {t("unauth.badge")}
                                </span>
                            </div>

                            <h1 className="h2 fw-bold mb-2">{t("unauth.title")}</h1>

                            <p className="text-body-secondary mb-4">
                                {t("unauth.subtitle")}
                            </p>

                            {fromLocation?.pathname && fromLocation.pathname !== "/" && (
                                <p className="small text-body-secondary mb-4">
                                    {t("unauth.requestedPage")}{" "}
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
                                {t("unauth.goToSignIn")}
                            </Button>

                            <div className="d-flex align-items-center gap-3 my-4">
                                <hr className="flex-grow-1" />
                                <span className="text-body-secondary small">
                                    {t("auth.secureAccess")}
                                </span>
                                <hr className="flex-grow-1" />
                            </div>

                            <p className="text-body-secondary small mb-0">
                                <i className="bi bi-lock me-2" aria-hidden="true"></i>
                                {t("unauth.requiresGoogle")}
                            </p>
                        </Card.Body>
                    </Card>
                </Container>
            </main>

            <footer className="text-center py-3 text-body-secondary small">
                © {new Date().getFullYear()} ThemisCV · {t("auth.footer")}
            </footer>
        </div>
    );
}

import { useEffect, useState } from "react";
import { Alert, Card, Container, Spinner } from "react-bootstrap";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import ThemisLogo from "../Assets/ThemisLogo.png";
import GoogleLoginButton from "../Components/GoogleLoginButton";
import { useAuth } from "../Hooks/useAuth";
import { useLanguage } from "../Hooks/useLanguage";
import { getSafeRedirectPath } from "../Services/authServices";

export default function AuthPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const { language, languages, setLanguage, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [authError, setAuthError] = useState("");
  const [isPending, setIsPending] = useState(false);

  const redirectPath = getSafeRedirectPath(location.state?.from);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = t("auth.pageTitle");
    return () => {
      document.title = previousTitle;
    };
  }, [t]);

  if (!isLoading && isAuthenticated) {
    return <Navigate to={redirectPath} replace />;
  }

  return (
    <div className="auth-page min-vh-100 d-flex flex-column text-body">
      <main className="flex-grow-1 d-flex align-items-center justify-content-center py-5">
        <Container className="d-flex justify-content-center">
          <Card
            className="auth-card border-secondary shadow rounded-4 w-100 bg-body-tertiary"
            style={{ maxWidth: "440px" }}
          >
            <Card.Body className="p-4 p-md-5 text-center">
              <div className="d-inline-flex align-items-center justify-content-center mb-4">
                <img
                  src={ThemisLogo}
                  alt="ThemisCV logo"
                  width={56}
                  height={56}
                />
              </div>

              <h1 className="h2 fw-bold mb-2">{t("auth.welcomeTitle")}</h1>

              <p className="text-body-secondary mb-4">
                {t("auth.welcomeSubtitle")}
              </p>

              <div className="d-flex justify-content-center gap-2 mb-4" role="group" aria-label={t("nav.selectLanguage")}>
                {languages.map((langOption) => (
                  <button
                    key={langOption.code}
                    type="button"
                    onClick={() => setLanguage(langOption.code)}
                    className={`btn btn-sm rounded-pill px-3 ${
                      language === langOption.code ? "btn-primary" : "btn-outline-secondary"
                    }`}
                  >
                    {langOption.nativeName}
                  </button>
                ))}
              </div>

              {authError && (
                <Alert variant="danger" role="alert" className="text-start small">
                  {authError}
                </Alert>
              )}

              <div className="text-start mb-2">
                <p className="form-label fw-semibold mb-0" id="google-signin-label">
                  {t("auth.signInLabel")}
                </p>
              </div>

              <div
                className="d-flex justify-content-center"
                aria-labelledby="google-signin-label"
              >
                <GoogleLoginButton
                  onLoginSuccess={() => {
                    setAuthError("");
                    navigate(redirectPath, { replace: true });
                  }}
                  onLoginError={(message) => setAuthError(message)}
                  onMutationStateChange={setIsPending}
                />
              </div>

              {isPending && (
                <div
                  className="d-flex align-items-center justify-content-center gap-2 mt-3 text-body-secondary small"
                  role="status"
                >
                  <Spinner animation="border" size="sm" aria-hidden="true" />
                  <span>{t("auth.signingIn")}</span>
                </div>
              )}

              <div className="d-flex align-items-center gap-3 my-4">
                <hr className="flex-grow-1" />
                <span className="text-body-secondary small">
                  {t("auth.secureAccess")}
                </span>
                <hr className="flex-grow-1" />
              </div>

              <p className="text-body-secondary small mb-0">
                <i className="bi bi-lock me-2" aria-hidden="true"></i>
                {t("auth.protectedByGoogle")}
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
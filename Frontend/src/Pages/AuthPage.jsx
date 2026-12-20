import { useEffect, useState } from "react";
import { Alert, Card, Container, Spinner } from "react-bootstrap";
import { GoogleLogin } from "@react-oauth/google";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import ThemisLogo from "../Assets/ThemisLogo.png";
import { useAuth } from "../Hooks/useAuth";
import { useGoogleLogin } from "../Hooks/useGoogleLogin";
import { useTheme } from "../Hooks/useTheme";
import { getSafeRedirectPath } from "../Services/authServices";

export default function AuthPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const { isDark } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [authError, setAuthError] = useState("");

  const redirectPath = getSafeRedirectPath(location.state?.from);

  const { mutate: login, isPending } = useGoogleLogin({
    onSuccess: () => {
      setAuthError("");
      navigate(redirectPath, { replace: true });
    },
    onError: (error) => {
      setAuthError(
        error?.response?.data?.detail ||
          error?.message ||
          "Sign-in failed. Please try again."
      );
    },
  });

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Sign In | ThemisCV";
    return () => {
      document.title = previousTitle;
    };
  }, []);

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

              <h1 className="h2 fw-bold mb-2">Welcome to ThemisCV</h1>

              <p className="text-body-secondary mb-4">
                Sign in to manage job applications and make fairer,
                more transparent recruitment decisions.
              </p>

              {authError && (
                <Alert variant="danger" role="alert" className="text-start small">
                  {authError}
                </Alert>
              )}

              <div className="text-start mb-2">
                <p className="form-label fw-semibold mb-0" id="google-signin-label">
                  Sign in to your account
                </p>
              </div>

              <div
                className="d-flex justify-content-center"
                aria-labelledby="google-signin-label"
              >
                <GoogleLogin
                  onSuccess={(credentialResponse) => {
                    setAuthError("");
                    login(credentialResponse.credential);
                  }}
                  onError={() => {
                    setAuthError("Google sign-in failed. Please try again.");
                  }}
                  theme={isDark ? "filled_black" : "outline"}
                  size="large"
                  shape="rectangular"
                  text="signin_with"
                  width="340"
                />
              </div>

              {isPending && (
                <div
                  className="d-flex align-items-center justify-content-center gap-2 mt-3 text-body-secondary small"
                  role="status"
                >
                  <Spinner animation="border" size="sm" aria-hidden="true" />
                  <span>Signing in...</span>
                </div>
              )}

              <div className="d-flex align-items-center gap-3 my-4">
                <hr className="flex-grow-1" />
                <span className="text-body-secondary small">
                  SECURE ACCESS
                </span>
                <hr className="flex-grow-1" />
              </div>

              <p className="text-body-secondary small mb-0">
                <i className="bi bi-lock me-2" aria-hidden="true"></i>
                Your account is protected by Google authentication.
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
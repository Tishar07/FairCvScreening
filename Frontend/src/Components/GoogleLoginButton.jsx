import { Button } from "react-bootstrap";
import { useGoogleLogin as useGoogleOAuthLogin } from "@react-oauth/google";
import { useGoogleLogin } from "../Hooks/useGoogleLogin";
import { useTheme } from "../Hooks/useTheme";

const GOOGLE_DRIVE_SCOPES =
  "openid email profile https://www.googleapis.com/auth/drive.file";

export default function GoogleLoginButton({
  onLoginSuccess,
  onLoginError,
  onMutationStateChange,
  width = "340px",
}) {
  const { isDark } = useTheme();

  const googleMutation = useGoogleLogin({
    onSuccess: (data) => {
      onMutationStateChange?.(false);
      onLoginSuccess?.(data);
    },
    onError: (error) => {
      onMutationStateChange?.(false);
      onLoginError?.(
        error?.response?.data?.detail ||
          error?.message ||
          "Sign-in failed. Please try again."
      );
    },
  });

  const startGoogleOAuth = useGoogleOAuthLogin({
    flow: "implicit",
    scope: GOOGLE_DRIVE_SCOPES,
    onSuccess: (tokenResponse) => {
      if (!tokenResponse?.access_token) {
        onLoginError?.("Google did not return an access token.");
        return;
      }
      onLoginError?.("");
      onMutationStateChange?.(true);
      googleMutation.mutate({ access_token: tokenResponse.access_token });
    },
    onError: (errorResponse) => {
      onLoginError?.(
        errorResponse?.error_description ||
          "Google sign-in failed. Please try again."
      );
    },
    onNonOAuthError: () => {
      onLoginError?.(
        "Google sign-in popup was closed or blocked. Please try again."
      );
    },
  });

  return (
    <Button
      type="button"
      variant={isDark ? "dark" : "outline-secondary"}
      className={`d-inline-flex align-items-center justify-content-center gap-2 py-2 px-3 fw-medium rounded-2 border ${
        isDark ? "border-secondary text-light" : "bg-white text-dark border-secondary-subtle"
      }`}
      style={{ width, maxWidth: "100%", height: "42px" }}
      onClick={() => startGoogleOAuth()}
      disabled={googleMutation.isPending}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.12A12 12 0 0 0 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.26A7.2 7.2 0 0 1 4.9 12c0-.78.14-1.54.38-2.26V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.12Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.12C6.23 6.89 8.88 4.78 12 4.78Z"
        />
      </svg>
      <span>Sign in with Google</span>
    </Button>
  );
}

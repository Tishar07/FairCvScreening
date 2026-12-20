import { GoogleLogin } from "@react-oauth/google";
import { useGoogleLogin } from "../Hooks/useGoogleLogin";

export default function GoogleLoginButton({ onLoginSuccess }) {
  const googleMutation = useGoogleLogin({
    onSuccess: (data) => {
      if (onLoginSuccess) {
        onLoginSuccess(data);
      }
    },
  });

  const handleSuccess = (credentialResponse) => {
    googleMutation.mutate(credentialResponse.credential);
  };

  return (
    <>
      <GoogleLogin
        onSuccess={handleSuccess}
        onError={() => console.error("Login Failed")}
      />

      {googleMutation.isPending && <p>Signing in...</p>}
    </>
  );
}
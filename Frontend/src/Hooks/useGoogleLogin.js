import { useMutation } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { googleLogin } from "../Services/authServices";
import { useAuth } from "./useAuth";

export const useGoogleLogin = (options = {}) => {
    const { loginWithSession } = useAuth();

    return useMutation({
        mutationFn: googleLogin,
        onSuccess: (data, variables, context) => {
            loginWithSession(data);
            toast.success("Signed in successfully");
            options.onSuccess?.(data, variables, context);
        },
        onError: (error, variables, context) => {
            const message =
                error?.response?.data?.detail ||
                error?.message ||
                "Google sign-in failed";
            console.error("Google Login Failed", message);
            toast.error(message);
            options.onError?.(error, variables, context);
        },
    });
};
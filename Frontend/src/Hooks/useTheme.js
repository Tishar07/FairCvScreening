import { useContext } from "react";
import { ThemeContext } from "../Context/ThemeContext";

/**
 * Hook for reading and toggling the application theme ("dark" | "light")
 * and accessing theme-aware Chart.js colors in current and future pages.
 */
export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error("useTheme must be used within a ThemeProvider");
    }
    return context;
}

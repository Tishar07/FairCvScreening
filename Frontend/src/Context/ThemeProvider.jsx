import { useCallback, useEffect, useMemo, useState } from "react";
import { ThemeContext } from "./ThemeContext";

const STORAGE_KEY = "color-scheme";
const DEFAULT_THEME = "dark";

const CHART_PALETTES = {
    dark: {
        title: "#F8FAFC",
        text: "#CBD5E1",
        grid: "rgba(148, 163, 184, 0.12)",
        tooltipBg: "#0F172A",
        tooltipTitle: "#F8FAFC",
        tooltipBody: "#CBD5E1",
        tooltipBorder: "#334155",
        pointBorder: "#1C1C1C",
        pointHoverBorder: "#FFFFFF",
        doughnutBorder: "#1C1C1C"
    },
    light: {
        title: "#0F172A",
        text: "#475569",
        grid: "rgba(15, 23, 42, 0.1)",
        tooltipBg: "#FFFFFF",
        tooltipTitle: "#0F172A",
        tooltipBody: "#334155",
        tooltipBorder: "#CBD5E1",
        pointBorder: "#FFFFFF",
        pointHoverBorder: "#0F172A",
        doughnutBorder: "#FFFFFF"
    }
};

function normalizeTheme(value) {
    return value === "light" || value === "dark" ? value : DEFAULT_THEME;
}

function readInitialTheme() {
    if (typeof document !== "undefined") {
        const attrTheme = document.documentElement.getAttribute("data-bs-theme");
        if (attrTheme === "light" || attrTheme === "dark") {
            return attrTheme;
        }
    }

    try {
        return normalizeTheme(window.localStorage.getItem(STORAGE_KEY));
    } catch {
        return DEFAULT_THEME;
    }
}

function applyThemeToDocument(theme) {
    if (typeof document === "undefined") {
        return;
    }

    document.documentElement.setAttribute("data-bs-theme", theme);

    let meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "color-scheme");
        document.head.appendChild(meta);
    }
    meta.setAttribute("content", theme);
}

/**
 * Provides global light/dark theme state, persistence, cross-tab sync,
 * and document attribute updates (`data-bs-theme` and `<meta name="color-scheme">`).
 */
export function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState(readInitialTheme);

    useEffect(() => {
        applyThemeToDocument(theme);
        try {
            window.localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            // Ignore storage errors when site data is restricted.
        }
    }, [theme]);

    useEffect(() => {
        const handleStorage = (event) => {
            if (event.key === STORAGE_KEY) {
                setThemeState(normalizeTheme(event.newValue));
            }
        };

        window.addEventListener("storage", handleStorage);
        return () => window.removeEventListener("storage", handleStorage);
    }, []);

    const setTheme = useCallback((nextTheme) => {
        setThemeState(normalizeTheme(nextTheme));
    }, []);

    const toggleTheme = useCallback(() => {
        setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
    }, []);

    const value = useMemo(
        () => ({
            theme,
            isDark: theme === "dark",
            setTheme,
            toggleTheme,
            chartColors: CHART_PALETTES[theme]
        }),
        [theme, setTheme, toggleTheme]
    );

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
}

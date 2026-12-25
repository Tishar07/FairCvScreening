import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LanguageContext } from "./LanguageContext";
import {
    LANGUAGE_STORAGE_KEY,
    SUPPORTED_LANGUAGES,
    getLanguageInfo,
    getStoredLanguage,
    normalizeLanguage,
    translate,
} from "../i18n/translations";

function applyLanguageToDocument(language) {
    if (typeof document === "undefined") {
        return;
    }
    document.documentElement.setAttribute("lang", language);
}

/**
 * Provides global UI & AI response language state ('en' | 'fr' | 'mfe'),
 * persistence in localStorage, cross-tab sync, and React Query refresh
 * for backend-localized audit/explanation queries.
 */
export function LanguageProvider({ children }) {
    const queryClient = useQueryClient();
    const [language, setLanguageState] = useState(getStoredLanguage);

    useEffect(() => {
        applyLanguageToDocument(language);
        try {
            window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
        } catch {
            // Ignore storage errors when site data is restricted.
        }
    }, [language]);

    useEffect(() => {
        const handleStorage = (event) => {
            if (event.key === LANGUAGE_STORAGE_KEY) {
                setLanguageState(normalizeLanguage(event.newValue));
            }
        };

        window.addEventListener("storage", handleStorage);
        return () => window.removeEventListener("storage", handleStorage);
    }, []);

    const setLanguage = useCallback(
        (nextLang) => {
            const normalized = normalizeLanguage(nextLang);
            setLanguageState((prev) => {
                if (prev === normalized) {
                    return prev;
                }
                // Refresh backend-localized explanations & audit logs in the new language
                queryClient.invalidateQueries({ queryKey: ["auditLogs"] });
                queryClient.invalidateQueries({ queryKey: ["applicationAuditTrail"] });
                queryClient.invalidateQueries({ queryKey: ["fairnessEvaluation"] });
                queryClient.invalidateQueries({ queryKey: ["applicantDetails"] });
                queryClient.invalidateQueries({ queryKey: ["applicantDetail"] });
                return normalized;
            });
        },
        [queryClient]
    );

    const t = useCallback(
        (key, params) => translate(language, key, params),
        [language]
    );

    const statusLabel = useCallback(
        (status) => {
            const raw = String(status || "").trim();
            if (!raw) return "";
            const directKey = `status.${raw}`;
            const direct = translate(language, directKey);
            if (direct !== directKey) return direct;

            const canonicalMap = {
                shortlisted: "Shortlisted",
                pending: "Pending",
                rejected: "Rejected",
                open: "Open",
                closed: "Closed",
                draft: "Draft",
                active: "Active",
                inactive: "Inactive",
                matched: "Matched",
                "partial match": "Partial Match",
                missing: "Missing",
            };
            const canonical = canonicalMap[raw.toLowerCase()];
            if (canonical) {
                const key = `status.${canonical}`;
                const translated = translate(language, key);
                return translated === key ? raw : translated;
            }
            return raw;
        },
        [language]
    );

    const value = useMemo(
        () => ({
            language,
            languageInfo: getLanguageInfo(language),
            languages: SUPPORTED_LANGUAGES,
            setLanguage,
            t,
            statusLabel,
        }),
        [language, setLanguage, t, statusLabel]
    );

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
}

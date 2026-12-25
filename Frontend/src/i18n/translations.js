import { coreTranslations } from "./sections/core";
import { dashboardTranslations } from "./sections/dashboard";
import { auditTranslations } from "./sections/audit";
import { applicationsTranslations } from "./sections/applications";
import { jobsTranslations } from "./sections/jobs";
import { skillsDepartmentsTranslations } from "./sections/skillsDepartments";

export const LANGUAGE_STORAGE_KEY = "app-language";
export const DEFAULT_LANGUAGE = "en";

export const SUPPORTED_LANGUAGES = [
    {
        code: "en",
        name: "English",
        nativeName: "English",
        shortLabel: "EN",
    },
    {
        code: "fr",
        name: "French",
        nativeName: "Français",
        shortLabel: "FR",
    },
    {
        code: "mfe",
        name: "Mauritian Creole",
        nativeName: "Kreol Morisien",
        shortLabel: "MFE",
    },
];

const VALID_CODES = new Set(SUPPORTED_LANGUAGES.map((item) => item.code));

export function normalizeLanguage(value) {
    const cleaned = String(value || "").trim().toLowerCase();
    if (VALID_CODES.has(cleaned)) {
        return cleaned;
    }
    if (cleaned === "french" || cleaned === "français" || cleaned === "francais" || cleaned.startsWith("fr-")) {
        return "fr";
    }
    if (
        cleaned === "creole" ||
        cleaned === "kreol" ||
        cleaned === "morisien" ||
        cleaned === "mauritian creole" ||
        cleaned === "kreol morisien" ||
        cleaned.startsWith("mfe-")
    ) {
        return "mfe";
    }
    return DEFAULT_LANGUAGE;
}

export function getLanguageInfo(code) {
    const normalized = normalizeLanguage(code);
    return (
        SUPPORTED_LANGUAGES.find((item) => item.code === normalized) ||
        SUPPORTED_LANGUAGES[0]
    );
}

export function getStoredLanguage() {
    if (typeof window === "undefined") {
        return DEFAULT_LANGUAGE;
    }
    try {
        return normalizeLanguage(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
    } catch {
        return DEFAULT_LANGUAGE;
    }
}

export const TRANSLATIONS = {
    en: {
        ...coreTranslations.en,
        ...dashboardTranslations.en,
        ...auditTranslations.en,
        ...applicationsTranslations.en,
        ...jobsTranslations.en,
        ...skillsDepartmentsTranslations.en,
    },
    fr: {
        ...coreTranslations.fr,
        ...dashboardTranslations.fr,
        ...auditTranslations.fr,
        ...applicationsTranslations.fr,
        ...jobsTranslations.fr,
        ...skillsDepartmentsTranslations.fr,
    },
    mfe: {
        ...coreTranslations.mfe,
        ...dashboardTranslations.mfe,
        ...auditTranslations.mfe,
        ...applicationsTranslations.mfe,
        ...jobsTranslations.mfe,
        ...skillsDepartmentsTranslations.mfe,
    },
};

export function translate(lang, key, params = {}) {
    const code = normalizeLanguage(lang);
    const dict = TRANSLATIONS[code] || TRANSLATIONS.en;
    const fallbackDict = TRANSLATIONS.en;
    let template = dict[key] ?? fallbackDict[key] ?? key;

    if (params && typeof params === "object") {
        for (const [paramKey, paramValue] of Object.entries(params)) {
            template = template.replaceAll(`{${paramKey}}`, String(paramValue ?? ""));
        }
    }
    return template;
}

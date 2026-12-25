import { createContext } from "react";

export const LanguageContext = createContext({
    language: "en",
    languageInfo: { code: "en", name: "English", nativeName: "English", shortLabel: "EN" },
    languages: [],
    setLanguage: () => {},
    t: (key) => key,
    statusLabel: (status) => status,
});

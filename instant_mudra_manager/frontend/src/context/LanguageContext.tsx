import React, { createContext, useContext, useEffect } from "react";

export type Language = "en";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (_key: string, fallback?: string) => fallback || _key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    // Strictly enforce 100% English across the portal and clean any legacy language storage
    try {
      localStorage.removeItem("friendly_salary_manager_language");
      localStorage.removeItem("friendly_salary_admin_language");
      localStorage.removeItem("language");
      sessionStorage.removeItem("friendly_salary_manager_language");
      sessionStorage.removeItem("friendly_salary_admin_language");
      sessionStorage.removeItem("language");
    } catch {
      // ignore
    }
  }, []);

  const value: LanguageContextType = {
    language: "en",
    setLanguage: () => {},
    toggleLanguage: () => {},
    t: (key: string, fallback?: string) => fallback || key,
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  return context;
};

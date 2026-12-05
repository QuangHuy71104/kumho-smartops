"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { languageCookie, themeCookie, translator, type PublicLanguage, type PublicTheme } from "../_lib/language";
import styles from "../public.module.css";

const LanguageContext = createContext<PublicLanguage>("vi");
const ThemeContext = createContext<{ theme: PublicTheme; changeTheme: (value: PublicTheme) => void }>({
  theme: "light",
  changeTheme: () => undefined,
});

function savePreference(name: string, value: string) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export function usePublicLanguage() {
  return useContext(LanguageContext);
}

export function PublicAppearance({ language, initialTheme, children }: {
  language: PublicLanguage; initialTheme: PublicTheme; children: ReactNode;
}) {
  const [theme, setTheme] = useState(initialTheme);
  function changeTheme(next: PublicTheme) {
    savePreference(themeCookie, next);
    setTheme(next);
  }
  return <LanguageContext.Provider value={language}>
    <ThemeContext.Provider value={{ theme, changeTheme }}>
      <div className={styles.site} lang={language} data-theme={theme}>{children}</div>
    </ThemeContext.Provider>
  </LanguageContext.Provider>;
}

export function PreferenceControls() {
  const language = usePublicLanguage();
  const { theme, changeTheme } = useContext(ThemeContext);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = translator(language);
  const languageLabel = language === "vi" ? "Switch to English" : "Đổi sang Tiếng Việt";
  const themeLabel = t(theme === "dark" ? "Bật chế độ sáng" : "Bật chế độ tối");
  return <div className={styles.preferenceControls}>
    <button type="button" className={styles.preferenceButton} aria-label={languageLabel} title={languageLabel} disabled={pending} onClick={() => {
      savePreference(languageCookie, language === "vi" ? "en" : "vi");
      startTransition(() => router.refresh());
    }}>{language === "vi" ? "EN" : "VI"}</button>
    <button type="button" className={styles.preferenceButton} aria-label={themeLabel} title={themeLabel} onClick={() => changeTheme(theme === "dark" ? "light" : "dark")}>
      <span className={theme === "dark" ? styles.sunIcon : styles.moonIcon} aria-hidden="true" />
    </button>
  </div>;
}

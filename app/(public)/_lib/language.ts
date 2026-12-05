import { english } from "./english.ts";

export type PublicLanguage = "vi" | "en";
export const languageCookie = "kumhogo-language";
export const themeCookie = "kumhogo-theme";
export type PublicTheme = "light" | "dark";

function englishSegment(text: string) {
  if (Object.hasOwn(english, text)) return english[text];
  const counter = /^Quầy đón số (\d+)$/u.exec(text);
  if (counter) return `Boarding counter ${counter[1]}`;
  return text;
}

export function translator(language: PublicLanguage) {
  return (text: string, values?: Record<string, string | number>) => {
    const localized = language === "en"
      ? Object.hasOwn(english, text) ? english[text] : text.split(/( · | → )/u).map(englishSegment).join("")
      : text;
    return values
      ? localized.replace(/\{(\w+)\}/gu, (match, name: string) => Object.hasOwn(values, name) ? String(values[name]) : match)
      : localized;
  };
}

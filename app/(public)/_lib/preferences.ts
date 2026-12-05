import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Metadata } from "next";
import { languageCookie, themeCookie, translator, type PublicLanguage, type PublicTheme } from "./language";

export const publicPreferences = cache(async (): Promise<{ language: PublicLanguage; theme: PublicTheme }> => {
  const store = await cookies();
  return {
    language: store.get(languageCookie)?.value === "en" ? "en" : "vi",
    theme: store.get(themeCookie)?.value === "dark" ? "dark" : "light",
  };
});

export async function publicTranslator() {
  return translator((await publicPreferences()).language);
}

export async function localizedMetadata(metadata: Metadata): Promise<Metadata> {
  const t = await publicTranslator();
  const { title, description } = metadata;
  return {
    ...metadata,
    title: typeof title === "string" ? t(title) : title && "absolute" in title ? { absolute: t(title.absolute) } : title,
    description: description ? t(description) : description,
  };
}

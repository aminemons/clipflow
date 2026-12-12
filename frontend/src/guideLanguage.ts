import {browserWorkspace} from "./browser/mode";

const lang = new URLSearchParams(window.location.search).get("lang");
export const fr = browserWorkspace && (lang === "fr" || (!lang && navigator.language.startsWith("fr")));
export const text = (en: string, french: string) => fr ? french : en;
export function switchLanguage() {
  const target = new URL(window.location.href);
  target.searchParams.set("lang", fr ? "en" : "fr");
  window.location.assign(target.href);
}

import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco.ts";

type Link = { pattern: string; href: string };
const escape = (label: string) => label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const literal = (label: string) => `(?<![\\p{L}\\p{N}])${escape(label)}(?![\\p{L}\\p{N}])`;

const contacts: Link[] = [
  kumhoSamco.bookingLine, kumhoSamco.hotline, ...kumhoSamco.charterContacts, ...buonMaThuotService.stops.map(({ phone }) => phone),
].map(({ href }) => {
  const digits = href.slice(4);
  const separator = "[ .\\-\\u00a0]*";
  const prefix = digits.startsWith("0") ? `(?:0|\\+84${separator})` : "";
  const pattern = prefix + [...(prefix ? digits.slice(1) : digits)].join(separator);
  return { pattern: `(?<![\\p{L}\\p{N}+])${pattern}(?!\\d|${separator}\\d)`, href };
});
contacts.push({ pattern: literal(kumhoSamco.email), href: `mailto:${kumhoSamco.email}` });

for (const { address } of [kumhoSamco, ...buonMaThuotService.stops]) {
  contacts.push({
    pattern: literal(address),
    href: "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: address }),
  });
}

export function linkChatAnswer(text: string, sources: { label: string; href: string }[]) {
  const links = [
    ...contacts,
    ...sources.filter(({ label }) => label.length >= 4).sort((a, b) => b.label.length - a.label.length)
      .map(({ label, href }) => ({ pattern: literal(label), href })),
  ];
  const expression = new RegExp(links.map(({ pattern }) => `(${pattern})`).join("|"), "giu");
  const parts: { text: string; href?: string }[] = [];
  let offset = 0;
  for (const match of text.matchAll(expression)) {
    const index = match.index;
    if (index > offset) parts.push({ text: text.slice(offset, index) });
    parts.push({ text: match[0], href: links[match.slice(1).findIndex(Boolean)].href });
    offset = index + match[0].length;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset) });
  return parts;
}

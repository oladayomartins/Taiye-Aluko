// Builds the assistant's knowledge from the live site pages plus her LinkedIn notes.
// Read once per cold start, so the assistant always matches what the site says.
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PAGES = [
  ["Home", "index.html", "/"],
  ["About", "about.html", "/about"],
  ["Services", "services.html", "/services"],
  ["Videos", "videos.html", "/videos"],
  ["Gallery", "gallery.html", "/gallery"],
  ["Contact", "contact.html", "/contact"],
];

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", mdash: "—", ndash: "–", hellip: "…" };

export function htmlToText(html) {
  return html
    .replace(/<(script|style|svg|header|footer|dialog|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<a\b[^>]*href="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => `${text} (${href})`)
    .replace(/<\/(p|h[1-6]|li|div|section|article|details|summary|br|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<h([1-6])[^>]*>/gi, (_, n) => "\n" + "#".repeat(Number(n) + 1) + " ")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, e) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

let cached;
export function loadKnowledge() {
  if (cached) return cached;
  const parts = [];
  for (const [name, file, url] of PAGES) {
    try {
      const text = htmlToText(readFileSync(path.join(ROOT, file), "utf8"));
      parts.push(`<page name="${name}" url="https://www.taiyealuko.com${url}">\n${text}\n</page>`);
    } catch (err) {
      console.error(`knowledge: could not read ${file}`, err.message);
    }
  }
  try {
    parts.push(`<linkedin>\n${readFileSync(path.join(ROOT, "knowledge/linkedin.md"), "utf8").trim()}\n</linkedin>`);
  } catch (err) {
    console.error("knowledge: could not read linkedin.md", err.message);
  }
  cached = parts.join("\n\n");
  return cached;
}

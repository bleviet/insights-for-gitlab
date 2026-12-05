// Copy the Markdown from ../docs/variants into the Starlight content folder,
// so docs/variants stays the only source and still reads well on GitHub.
//
// Per page: the first "# Heading" becomes the frontmatter title (Starlight
// prints it), relative .md links become site paths, screenshots from
// docs/images/screenshots are copied to public/screenshots/, and links to
// other repo files point to GitHub. Fails on a link to a page or an image
// that does not exist. The fonts come from docs/fonts.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE } from "../site.config.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "..");
const repo = path.resolve(site, "..");
const source = path.join(repo, "docs", "variants");
const out = path.join(site, "src", "content", "docs");
const shots = path.join(site, "public", "screenshots");
const fonts = path.join(site, "src", "fonts");
const GITHUB = "https://github.com/bleviet/insights-for-gitlab";

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

// Repo path of a Markdown file -> URL path on the site, with the base.
function urlFor(abs) {
  let slug = path.relative(source, abs).replace(/\\/g, "/").replace(/\.md$/i, "");
  if (slug === "README") slug = "";
  else slug = slug.replace(/\/README$/, "");
  return `${BASE}/${slug ? slug.toLowerCase() + "/" : ""}`;
}

const pages = walk(source).filter((f) => f.endsWith(".md"));
const known = new Set(pages.map((p) => path.resolve(p)));

for (const dir of [out, shots, fonts]) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}
for (const f of fs.readdirSync(path.join(repo, "docs", "fonts"))) {
  if (f.endsWith(".woff2")) fs.copyFileSync(path.join(repo, "docs", "fonts", f), path.join(fonts, f));
}

const problems = [];

function convert(text, file) {
  // Images from docs/images/screenshots -> /screenshots/<name>, a click opens the full size.
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+\.png)\)/g, (all, alt, src) => {
    if (/^[a-z]+:/i.test(src)) return all;
    const abs = path.resolve(path.dirname(file), src);
    if (!fs.existsSync(abs)) {
      problems.push(`${path.relative(repo, file)}: missing image ${src}`);
      return alt;
    }
    fs.copyFileSync(abs, path.join(shots, path.basename(abs)));
    const url = `${BASE}/screenshots/${path.basename(abs)}`;
    return `[![${alt}](${url})](${url})`;
  });

  // Links: relative .md in docs/variants -> site path; other repo files -> GitHub.
  text = text.replace(/(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label, target) => {
    if (/^[a-z]+:/i.test(target) || target.startsWith("#") || target.startsWith("/")) return all;
    const [p, frag] = target.split("#");
    const abs = path.resolve(path.dirname(file), p);
    if (known.has(abs)) return `[${label}](${urlFor(abs)}${frag ? "#" + frag : ""})`;
    if (!fs.existsSync(abs)) {
      problems.push(`${path.relative(repo, file)}: link to missing file ${target}`);
      return label;
    }
    const rel = path.relative(repo, abs).replace(/\\/g, "/");
    const kind = fs.statSync(abs).isDirectory() ? "tree" : "blob";
    return `[${label}](${GITHUB}/${kind}/main/${rel}${frag ? "#" + frag : ""})`;
  });

  return text;
}

for (const file of pages) {
  let text = fs.readFileSync(file, "utf8");
  const m = text.match(/^#\s+(.+)\s*$/m);
  const title = m ? m[1].trim() : path.basename(file, ".md");
  if (m) text = text.replace(m[0], "").replace(/^\s*\n/, "");

  // Code is left as it is: split it off, convert the prose, put it back.
  const parts = text.split(/(```[\s\S]*?```|`[^`\n]*`)/);
  text = parts.map((part, i) => (i % 2 === 1 ? part : convert(part, file))).join("");

  const url = urlFor(file).slice(BASE.length);
  const dest = path.join(out, url === "/" ? "index.md" : url.slice(1, -1) + ".md");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  // Short sidebar labels: "How to find issues" -> "Find issues", "Tutorial: use X" -> "Use X".
  const short = title.replace(/^(How to|Tutorial:)\s+/i, "");
  const label = short !== title ? `sidebar:\n  label: ${JSON.stringify(short.charAt(0).toUpperCase() + short.slice(1))}\n` : "";
  fs.writeFileSync(dest, `---\ntitle: ${JSON.stringify(title)}\n${label}---\n\n${text}`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`prepared ${pages.length} pages`);

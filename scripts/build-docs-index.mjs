import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src/content/docs/", import.meta.url));
const output = fileURLToPath(new URL("../public/", import.meta.url));
const localeDirectories = new Map([["he", "he"]]);
const forbiddenPublicReferences = [
  {
    pattern: /https?:\/\/github\.com\/fideslayer\/[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /\bfideslayer\/(?:assets|auth-service|docs-mcp|docs-website|email-management-service|infrastructure|mcp-gateway|registry|runtime|runtime-manager|user-facing-agent-runtime|web|workbench)\b/i,
    reason: "private FidesLayer repository name",
  },
];

function validatePublicContent(source, file) {
  for (const { pattern, reason } of forbiddenPublicReferences) {
    if (pattern.test(source)) {
      throw new Error(
        `${file} contains a ${reason}. Published docs must be user-facing.`,
      );
    }
  }
}

function parseFrontmatter(source) {
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { metadata: {}, body: source };

  const metadata = {};
  for (const line of match[1].split("\n")) {
    const item = line.match(/^([\w-]+):\s*(.*)$/);
    if (!item) continue;
    metadata[item[1]] = item[2].replace(/^['"]|['"]$/g, "");
  }
  return { metadata, body: match[2] };
}

function cleanMarkdown(body) {
  return body
    .replace(/^import .*$/gm, "")
    .replace(/^export .*$/gm, "")
    .replace(/<Card(?:Grid)?[^>]*>/g, "")
    .replace(/<\/Card(?:Grid)?>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (extname(entry.name) === ".mdx") files.push(path);
  }
  return files;
}

const documents = [];
for (const file of (await walk(root)).sort()) {
  const source = await readFile(file, "utf8");
  validatePublicContent(source, file);
  const { metadata, body } = parseFrontmatter(source);
  const relativePath = relative(root, file).split(sep).join("/");
  const slug = relativePath.replace(/\.mdx$/, "").replace(/(?:^|\/)index$/, "");
  const [firstSegment, ...rest] = slug.split("/");
  const locale = localeDirectories.get(firstSegment) || "en";
  const canonicalSlug = locale === "en" ? slug : rest.join("/");
  const url = slug ? `/${slug}/` : "/";
  documents.push({
    slug: slug || "index",
    locale,
    canonicalSlug: canonicalSlug || "index",
    title: metadata.title || slug || "FidesLayer documentation",
    description: metadata.description || "",
    audience: metadata.audience || null,
    url: `https://docs.fideslayer.com${url}`,
    markdown: cleanMarkdown(body),
  });
}

const bundle = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: "https://docs.fideslayer.com/",
  documents,
};

await mkdir(output, { recursive: true });
await writeFile(
  join(output, "docs-index.json"),
  `${JSON.stringify(bundle, null, 2)}\n`,
);
await writeFile(
  join(output, "llms.txt"),
  `# FidesLayer documentation\n\n${documents.map((doc) => `- [${doc.title}](${doc.url}): ${doc.description}`).join("\n")}\n`,
);
await writeFile(
  join(output, "llms-full.txt"),
  `# FidesLayer documentation\n\n${documents.map((doc) => `## ${doc.title}\n\nSource: ${doc.url}\n\n${doc.markdown}`).join("\n\n---\n\n")}\n`,
);

console.log(`Generated documentation bundle for ${documents.length} pages.`);

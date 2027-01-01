import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { basename, extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePublicContent } from "./public-content-policy.mjs";

const root = fileURLToPath(new URL("../src/content/docs", import.meta.url));
const output = fileURLToPath(new URL("../public", import.meta.url));
const generatedOutputFiles = [
  "docs-index.json",
  "llms.txt",
  "llms-full.txt",
  "sitemap.xml",
];
const localeDirectories = new Map([["he", "he"]]);
const documentationSlugPattern = /^(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;

let sourceRootStats;
try {
  sourceRootStats = await lstat(root);
} catch (error) {
  if (error.code === "ENOENT") {
    throw new Error("Documentation source root must be a real directory.");
  }
  throw error;
}
if (!sourceRootStats.isDirectory()) {
  throw new Error("Documentation source root must be a real directory.");
}

function decodeDocumentationSource(source, file) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(source);
  } catch {
    throw new Error(`Documentation source must be valid UTF-8: ${file}.`);
  }
}

function parseFrontmatter(source) {
  const normalizedSource = source
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  const match = normalizedSource.match(
    /^---[\t ]*\n([\s\S]*?)\n---[\t ]*(?:\n|$)([\s\S]*)$/,
  );
  if (!match && /^---[\t ]*\n/.test(normalizedSource)) {
    throw new Error(
      "Documentation frontmatter must end with a closing delimiter.",
    );
  }
  if (!match) return { metadata: {}, body: normalizedSource };

  const metadata = {};
  for (const line of match[1].split("\n")) {
    const item = line.match(/^([\w-]+):\s*(.*)$/);
    if (!item) continue;
    metadata[item[1]] = item[2].replace(/^['"]|['"]$/g, "");
  }
  return { metadata, body: match[2] };
}

function cleanMarkdown(body) {
  const protectedSegments = [];
  const markdown = body.replace(
    /^ {0,3}(?<fence>(?<marker>`|~)\k<marker>{2,})[^\n]*(?:\n[\s\S]*?^ {0,3}\k<fence>\k<marker>*[\t ]*$|[\s\S]*$(?![\s\S]))/gm,
    (codeBlock) => `\u0000${protectedSegments.push(codeBlock) - 1}\u0000`,
  );
  const protectedInlineCode = markdown.replace(
    /(?<!\\)(?<prefix>(?:\\\\)*)(?<delimiter>`+)[\s\S]*?(?<!\\)(?:\\\\)*\k<delimiter>/g,
    (inlineCodeSpan) =>
      `\u0000${protectedSegments.push(inlineCodeSpan) - 1}\u0000`,
  );
  const protectedUnterminatedInlineCode = protectedInlineCode.replace(
    /(?<!\\)(?<prefix>(?:\\\\)*)(?<delimiter>`+)[\s\S]*$/g,
    (inlineCodeSpan) =>
      `\u0000${protectedSegments.push(inlineCodeSpan) - 1}\u0000`,
  );

  return protectedUnterminatedInlineCode
    .replace(/^import\s+(?:(?:[^\n]+\s+from\s+)?["'][^"']+["'])\s*;?\s*$/gm, "")
    .replace(
      /^export\s+(?:(?:type\s+)?(?:\*|\{[^}\n]*\})\s+from\s+["'][^"']+["']\s*;?\s*|(?:default\s+)?(?:async\s+)?(?:const|let|var|function|class)\b.*)$/gm,
      "",
    )
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(
      /<(?!Card(?:Grid)?\b)(?<tag>[a-z][\w:-]*)(?:\s+(?:[^>"']+|"[^"]*"|'[^']*')*)?(?<!\/)>(?:[\s\S]*?<\/\k<tag>\s*>|[\s\S]*$)/gi,
      "",
    )
    .replace(
      /<Card\b(?=(?:[^>"']+|"[^"]*"|'[^']*')*\btitle=(?:"([^"]+)"|'([^']+)'|\{"([^"]+)"\}|\{'([^']+)'\}|\{\u0000(\d+)\u0000\}))(?:[^>"']+|"[^"]*"|'[^']*')*>\s*([\s\S]*?)\s*<\/Card>/g,
      (
        _,
        doubleQuotedTitle,
        singleQuotedTitle,
        doubleStaticExpressionTitle,
        singleStaticExpressionTitle,
        staticTemplateIndex,
        content,
      ) => {
        const staticTemplateTitle =
          staticTemplateIndex === undefined
            ? undefined
            : protectedSegments[Number(staticTemplateIndex)].slice(1, -1);
        const title =
          doubleQuotedTitle ||
          singleQuotedTitle ||
          doubleStaticExpressionTitle ||
          singleStaticExpressionTitle ||
          (staticTemplateTitle?.includes("${")
            ? undefined
            : staticTemplateTitle);
        const markdown = content.replace(/^ {4}/gm, "").trim();
        return title
          ? `\n\n## ${title}\n\n${markdown}\n\n`
          : `\n\n${markdown}\n\n`;
      },
    )
    .replace(/<Card(?:Grid)?[^>]*>/g, "")
    .replace(/<\/Card(?:Grid)?>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\n[\t ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(
      /\u0000(\d+)\u0000/g,
      (placeholder, index) => protectedSegments[Number(index)] ?? placeholder,
    )
    .trim();
}

async function ensureGeneratedOutputDirectory(directory) {
  try {
    await mkdir(directory, { recursive: true });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  if (!(await lstat(directory)).isDirectory()) {
    throw new Error(
      `Generated documentation output must be a real directory: ${directory}.`,
    );
  }
}

async function ensureGeneratedOutputFile(file) {
  try {
    const stats = await lstat(file);
    if (!stats.isFile() || stats.nlink > 1) {
      throw new Error(
        `Generated documentation output must be an unlinked regular file: ${relative(output, file)}.`,
      );
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

async function writeGeneratedOutput(file, contents) {
  const temporaryDirectory = await mkdtemp(
    join(output, ".fideslayer-docs-index-"),
  );
  const temporaryFile = join(temporaryDirectory, basename(file));
  try {
    await writeFile(temporaryFile, contents);
    await rename(temporaryFile, file);
  } catch (error) {
    throw Object.assign(
      new Error(`Generated output could not be written: ${file}.`, {
        cause: error,
      }),
      { name: "GeneratedOutputError" },
    );
  } finally {
    await rm(temporaryDirectory, { force: true, recursive: true });
  }
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    const extension = extname(entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(
        `Documentation source must not contain symbolic links: ${relative(root, path)}.`,
      );
    }
    if ([".md", ".mdx"].includes(extension)) {
      const stats = await lstat(path);
      if (!stats.isFile()) {
        throw new Error(
          `Documentation source must be a regular file: ${relative(root, path)}.`,
        );
      }
      if (stats.nlink > 1) {
        throw new Error(
          `Documentation source must be an unlinked regular file: ${relative(root, path)}.`,
        );
      }
      files.push(path);
    } else if (
      entry.isFile() &&
      [".md", ".mdx"].includes(extension.toLowerCase())
    ) {
      throw new Error(
        `Documentation source uses an unsupported Markdown extension: ${relative(root, path)}.`,
      );
    } else if (entry.isDirectory()) {
      files.push(...(await walk(path)));
    } else if (!entry.isFile()) {
      throw new Error(
        `Documentation source must be a regular file or directory: ${relative(root, path)}.`,
      );
    }
  }
  return files;
}

const documents = [];
const documentFilesBySlug = new Map();
for (const file of (await walk(root)).sort()) {
  const relativePath = relative(root, file).split(sep).join("/");
  const source = decodeDocumentationSource(await readFile(file), relativePath);
  validatePublicContent(source, file);
  const { metadata, body } = parseFrontmatter(source);
  const slug = relativePath
    .replace(/\.(?:md|mdx)$/, "")
    .replace(/(?:^|\/)index$/, "");
  if (!documentationSlugPattern.test(slug)) {
    throw new Error(
      `Documentation path must resolve to a URL-safe slug: ${relativePath}.`,
    );
  }
  const existingFile = documentFilesBySlug.get(slug);
  if (existingFile) {
    throw new Error(
      `Documentation files ${existingFile} and ${relativePath} resolve to the same slug: ${slug || "index"}.`,
    );
  }
  documentFilesBySlug.set(slug, relativePath);
  const [firstSegment, ...rest] = slug.split("/");
  const locale = localeDirectories.get(firstSegment) || "en";
  const canonicalSlug = locale === "en" ? slug : rest.join("/");
  const url = slug ? `/${slug}/` : "/";
  const markdown = cleanMarkdown(body);
  if (!markdown) {
    throw new Error(
      `Documentation source must contain exportable Markdown: ${relativePath}.`,
    );
  }
  documents.push({
    slug: slug || "index",
    locale,
    canonicalSlug: canonicalSlug || "index",
    title: metadata.title || slug || "FidesLayer documentation",
    description: metadata.description || "",
    audience: metadata.audience || null,
    url: `https://docs.fideslayer.com${url}`,
    markdown,
  });
}

if (documents.length === 0) {
  throw new Error(
    "Documentation source root must contain at least one Markdown page.",
  );
}

const orderedDocuments = documents.toSorted((first, second) =>
  first.slug < second.slug ? -1 : Number(first.slug > second.slug),
);

const hasSourceDateEpoch = Object.hasOwn(process.env, "SOURCE_DATE_EPOCH");
const sourceDateEpoch = process.env.SOURCE_DATE_EPOCH;
const sourceDateSeconds = hasSourceDateEpoch ? Number(sourceDateEpoch) : null;
const sourceDateMilliseconds = sourceDateSeconds * 1_000;
if (
  hasSourceDateEpoch &&
  (!/^-?\d+$/.test(sourceDateEpoch) ||
    !Number.isInteger(sourceDateSeconds) ||
    !Number.isFinite(sourceDateMilliseconds) ||
    Math.abs(sourceDateMilliseconds) > 8_640_000_000_000_000)
) {
  throw new Error(
    "SOURCE_DATE_EPOCH must be a valid Unix timestamp in seconds.",
  );
}
const generatedAt = hasSourceDateEpoch
  ? new Date(sourceDateMilliseconds).toISOString()
  : new Date().toISOString();

const bundle = {
  schemaVersion: 1,
  generatedAt,
  source: "https://docs.fideslayer.com/",
  documents: orderedDocuments,
};

await ensureGeneratedOutputDirectory(output);
const generatedOutputPaths = generatedOutputFiles.map((fileName) =>
  join(output, fileName),
);
await Promise.all(generatedOutputPaths.map(ensureGeneratedOutputFile));
await writeGeneratedOutput(
  generatedOutputPaths[0],
  `${JSON.stringify(bundle, null, 2)}\n`,
);
await writeGeneratedOutput(
  generatedOutputPaths[1],
  `# FidesLayer documentation\n\n${orderedDocuments.map((doc) => `- [${doc.title}](${doc.url}): ${doc.description}`).join("\n")}\n`,
);
await writeGeneratedOutput(
  generatedOutputPaths[2],
  `# FidesLayer documentation\n\n${orderedDocuments.map((doc) => `## ${doc.title}\n\nSource: ${doc.url}\n\n${doc.markdown}`).join("\n\n---\n\n")}\n`,
);
const sitemapEntries = orderedDocuments
  .map(
    (doc) =>
      `  <url>\n    <loc>${doc.url.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</loc>\n  </url>`,
  )
  .join("\n");
await writeGeneratedOutput(
  generatedOutputPaths[3],
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`,
);

console.log(`Generated documentation bundle for ${documents.length} pages.`);

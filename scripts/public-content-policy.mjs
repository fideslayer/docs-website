import { parseFragment } from "parse5";

const maxNormalizationPasses = 8;
const unresolvedEncodingPattern =
  /&(amp|colon|period|sol);|&#(?:0*47|x0*2f);?|&#(?:x[0-9a-f]+|[0-9]+);?|%(?:[0-9a-f]{2}|[0-9a-f](?![0-9a-f]))/i;
const namedUrlEntities = {
  amp: "&",
  colon: ":",
  period: ".",
  sol: "/",
  newline: "\n",
  tab: "\t",
};

// Only these literal public references may bypass private-reference detection.
// Mask each complete occurrence before normalization. Do not accept URL suffixes,
// trailing repository-name punctuation, or encoded/obscured copies. Markdown/HTML
// delimiters allow normal links and code spans without granting prefix matches.
const approvedPublicReferencePattern =
  /(?<![^ \t\r\n\f`"'(<[{])(?:https:\/\/raw\.githubusercontent\.com\/fideslayer\/onboarding\/main\/SKILL\.md|https:\/\/github\.com\/fideslayer\/onboarding|fideslayer\/onboarding|https:\/\/github\.com\/fideslayer\/merge-hook\/releases\/latest)(?=$|[ \t\r\n\f`"')>\]}])/g;

export const forbiddenPublicReferences = [
  {
    pattern:
      /https?:\/\/(?:[^/@\s]+@)?(?:www\.)?raw\.githubusercontent\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /https?:\/\/(?:[^/@\s]+@)?(?:www\.)?github\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /git:\/\/(?:[^/@\s]+@)?(?:www\.)?github\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /(?:[^@\s]+@)?github\.com\.?:fideslayer\/+[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /ssh:\/\/(?:[^/@\s]+@)?(?:www\.)?github\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /(?<![/:.\w-])\bfideslayer\/[\w.-]+\b/i,
    reason: "FidesLayer repository name",
  },
];

function assertNoForbiddenReference(source, file) {
  for (const { pattern, reason } of forbiddenPublicReferences) {
    if (pattern.test(source)) {
      throw new Error(
        `${file} contains a ${reason}. Published docs must be user-facing.`,
      );
    }
  }
}

function validateReferenceText(source, file, allowPublicReferences = true) {
  let normalizedSource = allowPublicReferences
    ? source.replaceAll(
        approvedPublicReferencePattern,
        "APPROVED_PUBLIC_REFERENCE",
      )
    : source;
  for (let pass = 0; pass < maxNormalizationPasses; pass += 1) {
    const decodedSource = normalizedSource
      .replaceAll("\\", "/")
      .replace(
        /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060\u2063\u2066-\u2069\uFEFF]/g,
        "",
      )
      .replace(
        /&(amp|colon|newline|period|sol|tab);/gi,
        (_, entity) => namedUrlEntities[entity.toLowerCase()],
      )
      .replace(/&#(?:0*47|x0*2f);?/gi, "/")
      .replace(
        /&#(?:x([0-9a-f]+)|([0-9]+));?/gi,
        (entity, hexadecimal, decimal) => {
          const codePoint = Number.parseInt(
            hexadecimal || decimal,
            hexadecimal ? 16 : 10,
          );
          return Number.isInteger(codePoint) &&
            codePoint >= 0 &&
            codePoint <= 0x10ffff &&
            !(codePoint >= 0xd800 && codePoint <= 0xdfff)
            ? String.fromCodePoint(codePoint)
            : entity;
        },
      )
      .replace(/(?<=github\.com)[\t\n\f\r ]+(?=\/)/gi, "")
      .replace(/(?:%[0-9a-f]{2})+/gi, (encoded) => {
        try {
          return decodeURIComponent(encoded);
        } catch {
          return encoded;
        }
      });
    assertNoForbiddenReference(decodedSource, file);
    const strippedSource = decodedSource.replace(
      /<!--[\s\S]*?-->|<\/?[a-z][^>"']*(?:"[^"]*"|'[^']*')[^>"']*>|<\/?[a-z][^>]*>/gi,
      "",
    );
    if (strippedSource === normalizedSource) break;
    normalizedSource = strippedSource;
  }
  if (unresolvedEncodingPattern.test(normalizedSource)) {
    throw new Error(
      `${file} contains unresolved encoded content. Published docs must be user-facing.`,
    );
  }
  assertNoForbiddenReference(normalizedSource, file);
}

export function validatePublicContent(source, file) {
  // HTML attribute whitespace is not a prose boundary: browsers strip tabs and
  // line breaks from URLs and resolve dot segments. Validate parsed destinations
  // before masking prose references, using HTML and URL parsers rather than
  // attempting to reproduce their normalization rules with regular expressions.
  const pending = [parseFragment(source)];
  while (pending.length > 0) {
    const node = pending.pop();
    for (const attribute of node.attrs || []) {
      const destination = URL.parse(
        attribute.value,
        "https://public-content.invalid",
      );
      if (
        destination &&
        attribute.value.replaceAll(approvedPublicReferencePattern, "") !== ""
      ) {
        validateReferenceText(destination.href, file, false);
      }
      if (attribute.name === "srcdoc")
        pending.push(parseFragment(attribute.value));
    }
    pending.push(...(node.childNodes || []));
    if (node.content) pending.push(node.content);
  }
  validateReferenceText(source, file);
}

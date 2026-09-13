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

export const forbiddenPublicReferences = [
  {
    pattern:
      /https?:\/\/(?:[^/@\s]+@)?(?:www\.)?github\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+\b/gi,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /https?:\/\/(?:[^/@\s]+@)?(?:www\.)?raw\.githubusercontent\.com\.?(?::\d+)?\/+fideslayer\/+[\w./-]+\b/gi,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /git:\/\/(?:[^/@\s]+@)?(?:www\.)?github\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+\b/gi,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /(?:[^@\s]+@)?github\.com\.?:fideslayer\/+[\w.-]+\b/gi,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern:
      /ssh:\/\/(?:[^/@\s]+@)?(?:www\.)?github\.com\.?(?::\d+)?\/+fideslayer\/+[\w.-]+\b/gi,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /(?<![/:.\w-])\bfideslayer\/[\w.-]+\b/gi,
    reason: "FidesLayer repository name",
  },
];

// EXPLICIT allowlist for the verified public fideslayer/onboarding skill repository.
// Exact-match only (no prefix/substring matching) so traversal, extra path segments,
// userinfo, or lookalike repo names never ride through as an approved reference.
const approvedPublicReferences = new Set(
  [
    "fideslayer/onboarding",
    "https://github.com/fideslayer/onboarding",
    "https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md",
  ].map((reference) => reference.toLowerCase()),
);

function isApprovedReference(source, rawSource, match) {
  const normalized = match[0].toLowerCase();
  if (!approvedPublicReferences.has(normalized)) return false;
  const nextChar = source[match.index + match[0].length];
  if (nextChar === "/") return false;
  // Only the verbatim, unobscured reference is approved: obscured or encoded
  // forms must still be rejected, so require the exact text in the raw input.
  return rawSource.toLowerCase().includes(normalized);
}

function assertNoForbiddenReference(source, rawSource, file) {
  for (const { pattern, reason } of forbiddenPublicReferences) {
    for (const match of source.matchAll(pattern)) {
      if (isApprovedReference(source, rawSource, match)) continue;
      throw new Error(
        `${file} contains a ${reason}. Published docs must be user-facing.`,
      );
    }
  }
}

export function validatePublicContent(source, file) {
  let normalizedSource = source;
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
    assertNoForbiddenReference(decodedSource, source, file);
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
  assertNoForbiddenReference(normalizedSource, source, file);
}

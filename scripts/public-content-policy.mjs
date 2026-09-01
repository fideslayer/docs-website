const maxNormalizationPasses = 8;
const unresolvedEncodingPattern =
  /&amp;|&#(?:0*47|x0*2f);?|&sol;|&#(?:x[0-9a-f]+|[0-9]+);?|%(?:[0-9a-f]{2}|[0-9a-f](?![0-9a-f]))/i;

export const forbiddenPublicReferences = [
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

export function validatePublicContent(source, file) {
  let normalizedSource = source;
  for (let pass = 0; pass < maxNormalizationPasses; pass += 1) {
    const decodedSource = normalizedSource
      .replaceAll("\\", "/")
      .replace(/[\u034F\u200B-\u200D\u2060\uFEFF]/g, "")
      .replace(
        /<!--[\s\S]*?-->|<\/?[a-z][^>"']*(?:"[^"]*"|'[^']*')[^>"']*>|<\/?[a-z][^>]*>/gi,
        "",
      )
      .replace(/&amp;/gi, "&")
      .replace(/&#(?:0*47|x0*2f);?|&sol;/gi, "/")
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
      .replace(/(?:%[0-9a-f]{2})+/gi, (encoded) => {
        try {
          return decodeURIComponent(encoded);
        } catch {
          return encoded;
        }
      });
    if (decodedSource === normalizedSource) break;
    normalizedSource = decodedSource;
  }
  if (unresolvedEncodingPattern.test(normalizedSource)) {
    throw new Error(
      `${file} contains unresolved encoded content. Published docs must be user-facing.`,
    );
  }
  for (const { pattern, reason } of forbiddenPublicReferences) {
    if (pattern.test(normalizedSource)) {
      throw new Error(
        `${file} contains a ${reason}. Published docs must be user-facing.`,
      );
    }
  }
}

export const forbiddenPublicReferences = [
  {
    pattern: /https?:\/\/(?:www\.)?github\.com(?::\d+)?\/fideslayer\/[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /git:\/\/github\.com(?::\d+)?\/fideslayer\/[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /(?:[^@\s]+@)?github\.com:fideslayer\/[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /ssh:\/\/(?:[^/@\s]+@)?github\.com(?::\d+)?\/fideslayer\/[\w.-]+/i,
    reason: "private FidesLayer repository URL",
  },
  {
    pattern: /\bfideslayer\/[\w.-]+\b/i,
    reason: "FidesLayer repository name",
  },
];

export function validatePublicContent(source, file) {
  for (const { pattern, reason } of forbiddenPublicReferences) {
    if (pattern.test(source)) {
      throw new Error(
        `${file} contains a ${reason}. Published docs must be user-facing.`,
      );
    }
  }
}

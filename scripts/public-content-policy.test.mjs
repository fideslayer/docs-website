import assert from "node:assert/strict";
import test from "node:test";
import { validatePublicContent } from "./public-content-policy.mjs";

test("rejects every qualified FidesLayer repository reference", () => {
  for (const reference of [
    "fideslayer/docs-website",
    "fideslayer/.github",
    "fideslayer/.centy",
    "fideslayer/moadim",
    "fideslayer/arbitrary-private-repository",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects qualified FidesLayer repository URLs", () => {
  assert.throws(
    () =>
      validatePublicContent(
        `See ${["https:", "//github.com/", "fideslayer/docs-website"].join("")}.`,
        "guide.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

test("rejects repository references obscured by inline markup", () => {
  for (const reference of [
    "fides<span>layer/</span>docs-website",
    "fides<!-- hidden -->layer/docs-website",
    'fides<span title=">"><!-- hidden -->layer/docs-website',
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects repository references obscured by non-text HTML elements", () => {
  for (const reference of [
    "fides<em>layer</em>/docs-website",
    'fides<svg aria-hidden="true"><path /></svg>layer/docs-website',
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects repository URLs obscured by named URL entities", () => {
  assert.throws(
    () =>
      validatePublicContent(
        "See https&colon;&sol;&sol;github&period;com&sol;fideslayer&sol;docs-website.",
        "guide.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

test("rejects repository URLs obscured by HTML whitespace entities", () => {
  for (const reference of [
    "https://github.com&#9;/fideslayer/docs-website",
    "https://github.com&#x09;/fideslayer/docs-website",
    "https://github.com&#10;/fideslayer/docs-website",
    "https://github.com&#x0A;/fideslayer/docs-website",
    "https://github.com&#12;/fideslayer/docs-website",
    "https://github.com&#x0C;/fideslayer/docs-website",
    "https://github.com&Tab;/fideslayer/docs-website",
    "https://github.com&NewLine;/fideslayer/docs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects repository URLs in HTML attributes", () => {
  assert.throws(
    () =>
      validatePublicContent(
        '<a href="https://github.com/fideslayer/docs-website">Read the guide</a>',
        "guide.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

test("rejects repository references obscured by invisible Unicode characters", () => {
  for (const character of [
    "\u034F",
    "\u200B",
    "\u200C",
    "\u200D",
    "\u200E",
    "\u200F",
    "\u202E",
    "\u2060",
    "\u2063",
    "\u2066",
    "\u2069",
    "\uFEFF",
  ]) {
    assert.throws(
      () =>
        validatePublicContent(
          `See fides${character}layer/docs-website.`,
          "guide.mdx",
        ),
      /FidesLayer repository name/,
    );
  }
});

test("rejects repository references obscured by soft hyphens", () => {
  assert.throws(
    () =>
      validatePublicContent("See fides\u00ADlayer/docs-website.", "guide.mdx"),
    /FidesLayer repository name/,
  );
});

test("rejects FidesLayer repository URLs with HTTP user info", () => {
  for (const reference of [
    "https://token@github.com/fideslayer/docs-website",
    "https://user:token@www.github.com/fideslayer/docs-website",
    "git://token@github.com/fideslayer/docs-website.git",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects percent-encoded FidesLayer repository URLs", () => {
  for (const reference of [
    "https%3A%2F%2Fgithub.com%2Ffideslayer%2Fdocs-website",
    "https://github.com/%66ideslayer/docs-website",
    "https://github%2Ecom/fideslayer/docs-website",
    "https%3A%2F%2Fgithub.com%5Cfideslayer%5Cdocs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects malformed percent-encoded public content", () => {
  for (const reference of [
    "fideslayer%2/docs-website",
    "fideslayer%c3%28/docs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /contains unresolved encoded content/,
    );
  }
});

test("rejects FidesLayer repository URLs with duplicate path separators", () => {
  for (const reference of [
    "https://github.com/fideslayer//docs-website",
    "git://github.com//fideslayer//docs-website.git",
    "git@github.com:fideslayer//docs-website.git",
    "ssh://git@github.com//fideslayer//docs-website.git",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects www-qualified FidesLayer repository URLs", () => {
  assert.throws(
    () =>
      validatePublicContent(
        `See ${["https:", "//www.github.com/", "fideslayer/docs-website"].join("")}.`,
        "guide.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

test("rejects FidesLayer repository URLs with explicit GitHub ports", () => {
  for (const reference of [
    "https://github.com:443/fideslayer/docs-website",
    "git://github.com:9418/fideslayer/docs-website.git",
    "ssh://git@github.com:22/fideslayer/docs-website.git",
    "ssh://github.com:22/fideslayer/docs-website.git",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects FidesLayer repository URLs with trailing-dot GitHub hosts", () => {
  for (const reference of [
    "https://github.com./fideslayer/docs-website",
    "https://www.github.com./fideslayer/docs-website",
    "git://github.com./fideslayer/docs-website.git",
    "git@github.com.:fideslayer/docs-website.git",
    "ssh://git@github.com./fideslayer/docs-website.git",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects Git-protocol FidesLayer repository URLs", () => {
  assert.throws(
    () =>
      validatePublicContent(
        `Clone ${["git:", "//github.com/", "fideslayer/docs-website.git"].join("")}.`,
        "guide.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

test("rejects git-plus-SSH FidesLayer repository URLs", () => {
  for (const reference of [
    "git+ssh://git@github.com/fideslayer/docs-website.git",
    "git+ssh://github.com/fideslayer/docs-website.git",
  ]) {
    assert.throws(
      () => validatePublicContent(`Clone ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects HTML-escaped FidesLayer repository references", () => {
  for (const escapedSlash of ["&#47;", "&#47", "&#x2f;", "&#x2f", "&sol;"]) {
    assert.throws(
      () =>
        validatePublicContent(
          `See fideslayer${escapedSlash}docs-website.`,
          "guide.mdx",
        ),
      /FidesLayer repository name/,
    );
  }
});

test("rejects character-escaped FidesLayer repository references", () => {
  for (const reference of [
    "fidesl&#97;yer/docs-website",
    "fidesl&#x61;yer/docs-website",
    "fidesl&#97yer/docs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects zero-padded character-escaped repository references", () => {
  for (const reference of [
    "fidesl&#000097yer&#000047docs-website",
    "fidesl&#x000061yer&#x00002fdocs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects percent-escaped FidesLayer repository references", () => {
  for (const escapedSlash of ["%2F", "%2f"]) {
    assert.throws(
      () =>
        validatePublicContent(
          `See fideslayer${escapedSlash}docs-website.`,
          "guide.mdx",
        ),
      /FidesLayer repository name/,
    );
  }
});

test("rejects backslash-separated FidesLayer repository references", () => {
  for (const reference of [
    String.raw`fideslayer\docs-website`,
    String.raw`https://github.com\fideslayer\docs-website`,
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name|private FidesLayer repository URL/,
    );
  }
});

test("rejects percent-encoded repository name characters", () => {
  for (const reference of [
    "fides%6cayer/docs-website",
    "fideslayer%2fdocs-website",
    "fides%6cayer%2fdocs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects nested percent-encoded repository references", () => {
  for (const reference of [
    "fides%256cayer/docs-website",
    "fideslayer%252fdocs-website",
    "fides%25256cayer%25252fdocs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects nested HTML-entity repository references", () => {
  for (const reference of [
    "fideslayer&#38;#x2f;docs-website",
    "fidesl&#38;#97;yer/docs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects ampersand-escaped HTML-entity repository references", () => {
  for (const reference of [
    "fideslayer&amp;#x2f;docs-website",
    "fidesl&amp;#97;yer/docs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects deeply nested encoded repository references", () => {
  const reference = "fides%252525256cayer%252525252fdocs-website";

  assert.throws(
    () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
    /FidesLayer repository name/,
  );
});

test("rejects references encoded through every normalization pass", () => {
  const reference = Array.from({ length: 8 }, () => null).reduce(
    (encoded) => encodeURIComponent(encoded),
    "fideslayer/docs-website",
  );

  assert.throws(
    () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
    /FidesLayer repository name/,
  );
});

test("rejects references that exceed the normalization pass limit", () => {
  const reference = Array.from({ length: 9 }, () => null).reduce(
    (encoded) => encodeURIComponent(encoded),
    "fideslayer/docs-website",
  );

  assert.throws(
    () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
    /contains unresolved encoded content/,
  );
});

test("rejects ampersand-encoded references that exceed the normalization pass limit", () => {
  const reference = Array.from({ length: 9 }, () => null).reduce(
    (encoded) => encoded.replace(/^&/, "&amp;"),
    "&#x2f;",
  );

  assert.throws(
    () =>
      validatePublicContent(
        `See fideslayer${reference}docs-website.`,
        "guide.mdx",
      ),
    /contains unresolved encoded content/,
  );
});

test("rejects SSH FidesLayer repository URLs", () => {
  for (const reference of [
    `Clone ${["git@github.com:", "fideslayer/docs-website.git"].join("")}.`,
    `Clone ${["deploy@github.com:", "fideslayer/docs-website.git"].join("")}.`,
    `Clone ${["ssh://git@github.com/", "fideslayer/docs-website.git"].join("")}.`,
    `Clone ${["ssh://deploy@github.com/", "fideslayer/docs-website.git"].join("")}.`,
    `Clone ${["ssh://github.com/", "fideslayer/docs-website.git"].join("")}.`,
    `Clone ${["ssh://git@www.github.com/", "fideslayer/docs-website.git"].join("")}.`,
    `Clone ${["git:", "//www.github.com/", "fideslayer/docs-website.git"].join("")}.`,
  ]) {
    assert.throws(
      () => validatePublicContent(reference, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("allows external URL paths that are not repository references", () => {
  assert.doesNotThrow(() =>
    validatePublicContent(
      "Read https://example.com/fideslayer/getting-started for the external guide.",
      "guide.mdx",
    ),
  );
});

test("allows public product URLs", () => {
  assert.doesNotThrow(() =>
    validatePublicContent(
      `Connect at ${["https://", "docs.fideslayer.com/mcp"].join("")}.`,
      "guide.mdx",
    ),
  );
});

test("allows the approved public onboarding repository references", () => {
  for (const reference of [
    "fideslayer/onboarding",
    "https://github.com/fideslayer/onboarding",
    "https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md",
  ]) {
    assert.doesNotThrow(() =>
      validatePublicContent(`See \`${reference}\`.`, "guide.mdx"),
    );
  }
});

test("rejects repository names that share a prefix or suffix with the approved onboarding repository", () => {
  for (const reference of [
    "fideslayer/onboarding-tools",
    "fideslayer/onboardings",
    "fideslayer/pre-onboarding",
    "fideslayer/onboarding2",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects private repository references adjacent to the approved onboarding repository", () => {
  assert.throws(
    () =>
      validatePublicContent(
        "See fideslayer/onboarding and fideslayer/docs-website.",
        "guide.mdx",
      ),
    /FidesLayer repository name/,
  );
});

test("rejects private repository URLs adjacent to the approved onboarding repository URL", () => {
  assert.throws(
    () =>
      validatePublicContent(
        `See https://github.com/fideslayer/onboarding and ${["https:", "//github.com/", "fideslayer/docs-website"].join("")}.`,
        "guide.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

test("rejects obscured or encoded references to the approved onboarding repository name", () => {
  for (const reference of [
    "fides<span>layer/</span>onboarding",
    "fides​layer/onboarding",
    "fideslayer%2fonboarding",
    "fidesl&#97;yer/onboarding",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name/,
    );
  }
});

test("rejects the approved onboarding repository URL obscured by HTTP userinfo", () => {
  for (const reference of [
    "https://token@github.com/fideslayer/onboarding",
    "https://user:token@github.com/fideslayer/onboarding",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /private FidesLayer repository URL/,
    );
  }
});

test("rejects path traversal or extra segments appended to the approved raw SKILL.md URL", () => {
  for (const reference of [
    "https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md/../../fideslayer/docs-website/main/secret.md",
    "https://raw.githubusercontent.com/fideslayer/onboarding/other-branch/SKILL.md",
    "https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md.extra",
  ]) {
    assert.throws(
      () => validatePublicContent(`See ${reference}.`, "guide.mdx"),
      /FidesLayer repository name|private FidesLayer repository URL/,
    );
  }
});

test("rejects punctuation and URL continuations after an approved reference", () => {
  for (const reference of [
    "fideslayer/onboarding",
    "https://github.com/fideslayer/onboarding",
    "https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md",
  ]) {
    for (const suffix of [
      "-",
      ".",
      "--",
      "..",
      "?ref=private",
      "#section",
      "/../private",
      "%2d",
      "&#45;",
      "\\private",
    ]) {
      assert.throws(() =>
        validatePublicContent(`${reference}${suffix}`, "guide.mdx"),
      );
    }
  }
});

test("HTML URL parsing cannot turn an approved prefix into a private destination", () => {
  for (const whitespace of ["\t", "\n", "\r", " ", " \t"]) {
    for (const suffix of [
      "-private",
      "/../docs-website",
      "foo/../docs-website",
    ]) {
      const value = `https://github.com/fideslayer/onboarding${whitespace}${suffix}`;
      assert.throws(() =>
        validatePublicContent(`<a href="${value}">Repository</a>`, "guide.mdx"),
      );
    }
  }
});

test("checks browser destinations in templates and nested HTML", () => {
  for (const source of [
    '<template><a href="https://github.com/fideslayer/onboarding\t/../docs-website">Link</a></template>',
    "<iframe srcdoc=\"&lt;a href='https://github.com/fideslayer/onboarding&#9;/../docs-website'&gt;Link&lt;/a&gt;\"></iframe>",
    '<a href="//github.com/fideslayer/onboarding\t/../docs-website">Link</a>',
  ]) {
    assert.throws(() => validatePublicContent(source, "guide.mdx"));
  }
});

test("normalization cannot join a hidden suffix onto an approved URL", () => {
  for (const suffix of [
    "\uFEFF-private",
    "\u200B-private",
    "<span>-private</span>",
    "<!-- gap -->-private",
    "&#45;private",
  ]) {
    assert.throws(() =>
      validatePublicContent(
        `https://github.com/fideslayer/onboarding${suffix}`,
        "guide.mdx",
      ),
    );
  }
});

test("one approved reference cannot authorize a separate obscured occurrence", () => {
  for (const obscured of [
    "https://github.com/fideslayer/onboard%69ng",
    "https://github.com/fideslayer/onboard&#105;ng",
    "https://github.com/fideslayer/onboard<span>i</span>ng",
    "fideslayer/onboarding&#45;",
  ]) {
    assert.throws(() =>
      validatePublicContent(
        `https://github.com/fideslayer/onboarding ${obscured}`,
        "guide.mdx",
      ),
    );
  }
});

test("allows exact references inside Markdown and HTML delimiters", () => {
  for (const source of [
    "https://github.com/fideslayer/onboarding",
    "[onboarding](https://github.com/fideslayer/onboarding).",
    '<a href="https://github.com/fideslayer/onboarding">Onboarding</a>',
    "`fideslayer/onboarding`.",
    "Read https://raw.githubusercontent.com/fideslayer/onboarding/main/SKILL.md and follow it.",
  ]) {
    assert.doesNotThrow(() => validatePublicContent(source, "guide.mdx"));
  }
});

test("rejects the approved onboarding repository name used with a disallowed protocol or path", () => {
  for (const reference of [
    "git@github.com:fideslayer/onboarding.git",
    "https://github.com/fideslayer/onboarding/../docs-website",
  ]) {
    assert.throws(
      () => validatePublicContent(`Clone ${reference}.`, "guide.mdx"),
      /FidesLayer repository name|private FidesLayer repository URL/,
    );
  }
});

test("allows the approved CLI releases link and still rejects other FidesLayer repositories", () => {
  assert.doesNotThrow(() =>
    validatePublicContent(
      "Download it from the [latest release](https://github.com/fideslayer/cli/releases/latest).",
      "merge-hook.mdx",
    ),
  );
  assert.throws(
    () =>
      validatePublicContent(
        "Download it from https://github.com/fideslayer/merge-hook/releases/latest now",
        "merge-hook.mdx",
      ),
    /private FidesLayer repository URL/,
  );
  assert.throws(
    () =>
      validatePublicContent(
        "See fideslayer/docs-website and https://github.com/fideslayer/cli/releases/latest now",
        "merge-hook.mdx",
      ),
    /FidesLayer repository name/,
  );
  assert.throws(
    () =>
      validatePublicContent(
        "Clone https://github.com/fideslayer/cli-private/releases/latest now",
        "merge-hook.mdx",
      ),
    /private FidesLayer repository URL/,
  );
});

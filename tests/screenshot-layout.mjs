// Shared by playwright.config.mjs and the baseline freshness test, so the
// project names and baseline file names are defined in one place.
export const DESKTOP = "desktop";
export const MOBILE = "mobile";
export const SCREENSHOT_PROJECTS = Object.freeze([DESKTOP, MOBILE]);
export const SCREENSHOT_DIRECTORY = "screenshots";
export const screenshotFileName = (project) => `${project}.png`;

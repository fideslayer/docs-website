// Records the public FidesLayer App page in a logged-out browser (1280x720).
// Usage: PW_DIR=<videos>/pw OUT_DIR=<dir> node record_browser.cjs
// Prints the path of the recorded .webm file. Never clicks Install.
const path = require('path');
const { chromium } = require(path.join(process.env.PW_DIR, 'node_modules/playwright'));

const OUT_DIR = process.env.OUT_DIR;
const APP_URL = 'https://github.com/apps/fideslayer';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 720 } },
    locale: 'en-US',
  });
  const page = await context.newPage();
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await pause(4000); // hold on the description and the install button
  // Scroll slowly so the description and permissions list enter the frame.
  for (let step = 0; step < 16; step += 1) {
    await page.mouse.wheel(0, 40);
    await pause(250);
  }
  await pause(2500);
  for (let step = 0; step < 16; step += 1) {
    await page.mouse.wheel(0, -40);
    await pause(200);
  }
  await pause(2000);
  const video = page.video();
  await context.close();
  const videoPath = await video.path();
  await browser.close();
  console.log(videoPath);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

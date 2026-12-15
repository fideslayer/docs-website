// Records a tmux session in a browser terminal (ttyd) with Playwright recordVideo, in real time.
// Usage: node record_terminal.cjs <out-dir> <url> <done-file>   Writes <out-dir>/terminal.webm and video_epoch.txt.
const { chromium } = require('playwright');
const fs = require('fs');
const [OUT, URL, DONE] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } } });
  const p = await ctx.newPage();
  fs.writeFileSync(`${OUT}/video_epoch.txt`, String(Date.now() / 1000));
  await p.goto(URL);
  await p.waitForSelector('.xterm-screen');
  await p.mouse.move(1900, 1070);
  while (!fs.existsSync(DONE)) await new Promise((r) => setTimeout(r, 1000));
  await new Promise((r) => setTimeout(r, 2000));
  const v = p.video();
  await ctx.close();
  fs.renameSync(await v.path(), `${OUT}/terminal.webm`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

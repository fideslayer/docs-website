// Records the web app after the agent created the System and Flows. Real UI only.
// Usage: node record_agentic_web.cjs <state.json> <out-dir>   Writes <out-dir>/web.webm and marks.json (scene start seconds).
const { chromium } = require('playwright');
const fs = require('fs');
const [STATE, OUT] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ZOOM = 1.25;
const INIT = `
(() => {
  const blur = (el) => el.style.setProperty('filter', 'blur(7px)', 'important');
  setInterval(() => {
    document.querySelectorAll('input').forEach((i) => { if ((i.value || '').includes('@')) blur(i); });
    const w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) if (/\\S+@\\S+\\.\\S+/.test(n.nodeValue) && n.parentElement) blur(n.parentElement);
  }, 100);
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.zoom = '${ZOOM}';
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;z-index:2147483647;width:22px;height:22px;border-radius:50%;background:rgba(37,99,235,.35);border:2px solid #2563eb;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%)';
    document.body.appendChild(c);
    document.addEventListener('mousemove', (e) => { c.style.left = e.clientX / ${ZOOM} + 'px'; c.style.top = e.clientY / ${ZOOM} + 'px'; }, true);
  });
})();`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ storageState: STATE, viewport: { width: 1920, height: 1080 }, locale: 'en-US', recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } } });
  await ctx.addInitScript(INIT);
  const p = await ctx.newPage();
  const t0 = Date.now();
  const marks = {};
  const mark = (k) => { marks[k] = (Date.now() - t0) / 1000; };
  const move = async (loc) => { await loc.waitFor({ state: 'visible', timeout: 60000 }); const b = await loc.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 }); await sleep(700); };

  mark('dashboard');
  await p.goto('https://app.fideslayer.com', { waitUntil: 'networkidle' });
  await sleep(3000);
  await move(p.getByText('Acme Shop', { exact: true }).first());
  await sleep(6000);
  mark('flows');
  const href = await p.getByRole('link', { name: /add an environment/i }).first().getAttribute('href');
  if (!href) throw new Error('no add-an-environment link: is the System created?');
  const flows = href.replace(/\/environments$/, '/flows');
  await p.goto('https://app.fideslayer.com' + flows, { waitUntil: 'networkidle' });
  await sleep(3500);
  await move(p.getByRole('link', { name: 'Open flow' }).first());
  await sleep(7000);
  mark('flow-detail');
  const first = p.getByRole('link', { name: 'Open flow' }).first();
  await move(first);
  await first.click();
  await sleep(2500);
  await p.waitForLoadState('networkidle');
  await sleep(8000);
  mark('end');
  fs.writeFileSync(`${OUT}/marks.json`, JSON.stringify(marks, null, 1));
  const v = p.video();
  await ctx.close();
  fs.renameSync(await v.path(), `${OUT}/web.webm`);
  await browser.close();
  console.log(marks);
})().catch((e) => { console.error(e); process.exit(1); });

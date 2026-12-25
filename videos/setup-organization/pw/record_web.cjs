// Records the real FidesLayer web app (app.fideslayer.com) for the browser steps. Real UI only.
// Usage: node record_web.cjs <email> <out-dir>   Env: DUR=<path to voice/durations.json>
// Writes <out-dir>/web.webm and <out-dir>/marks.json (step start/end seconds, click rectangles).
// Personal values (the email address) are blurred inside the page before they render on screen.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const [EMAIL, OUT] = process.argv.slice(2);
const B = 'https://app.fideslayer.com';
const ACCOUNT = process.env.HIMALAYA_ACCOUNT || 'personal'; // himalaya mailbox that receives the sign-in mail
const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`; // single-quote for the shell, so a name with spaces or metacharacters stays one argument
const DUR = process.env.DUR ? JSON.parse(fs.readFileSync(process.env.DUR, 'utf8')) : {};
const W = 1920, H = 1080, ZOOM = 1.5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lastMailId = () => Number(execSync(`himalaya --account ${q(ACCOUNT)} envelope list --page-size 1 | grep -oE '^│ *[0-9]+' | grep -oE '[0-9]+'`, { shell: '/bin/bash' }).toString().trim());
const readMail = (min) => { try { return JSON.parse(execSync(`python3 "${__dirname}/../setup/read_signin_mail.py" ${q(ACCOUNT)} ${min}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (e) { return null; } };

const INIT = `
(() => {
  const blur = (el) => { el.style.setProperty('filter', 'blur(7px)', 'important'); };
  const scan = () => {
    const root = document.body || document.documentElement;
    if (!root) return; // init script runs before the DOM exists; without this guard createTreeWalker(null) throws
    document.querySelectorAll('input').forEach((i) => { if ((i.value || '').includes('@') || /mail/i.test(i.type + i.name + i.id + (i.autocomplete || ''))) blur(i); });
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; while ((n = walker.nextNode())) { if (/\\S+@\\S+\\.\\S+/.test(n.nodeValue) && n.parentElement) blur(n.parentElement); }
  };
  // Blur before paint: the observer callback schedules the scan on the next frame, so an email
  // never shows unblurred. All mutation batches of one frame share a single scan, so a busy page
  // does not run a full-document scan per batch and drop frames.
  let queued = false;
  const scheduleScan = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; scan(); }); };
  new MutationObserver(scheduleScan).observe(document, { subtree: true, childList: true, characterData: true });
  document.addEventListener('input', scan, true);
  // Backstop: input.value set by script or autofill fires no DOM mutation and no input event, so a
  // slow periodic scan still blurs those. Typed and added emails are blurred before paint below.
  setInterval(scan, 250);
  scan();
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.zoom = '${ZOOM}';
    const c = document.createElement('div');
    c.id = '__cursor';
    c.style.cssText = 'position:fixed;z-index:2147483647;width:22px;height:22px;border-radius:50%;background:rgba(37,99,235,.35);border:2px solid #2563eb;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%)';
    document.body.appendChild(c);
    document.addEventListener('mousemove', (e) => { c.style.left = e.clientX / ${ZOOM} + 'px'; c.style.top = e.clientY / ${ZOOM} + 'px'; }, true);
  });
})();`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const before = lastMailId();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, locale: 'en-US', recordVideo: { dir: OUT, size: { width: W, height: H } } });
  await ctx.addInitScript(INIT);
  const p = await ctx.newPage();
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  const marks = { steps: {}, clicks: [] };
  let cur = null;
  const begin = (id) => { cur = id; marks.steps[id] = { start: now() }; };
  const end = async (id) => {
    const need = (DUR[id] || 0) + 1.8;
    const spent = now() - marks.steps[id].start;
    if (spent < need) await sleep((need - spent) * 1000);
    marks.steps[id].end = now();
  };
  const rectOf = async (loc) => { const b = await loc.boundingBox(); return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; };
  const click = async (loc, label) => {
    await loc.waitFor({ state: 'visible', timeout: 60000 });
    const r = await rectOf(loc);
    if (r) {
      await p.mouse.move(r.x + r.w / 2, r.y + r.h / 2, { steps: 18 });
      marks.clicks.push({ step: cur, t: now(), label, rect: r });
      await sleep(700);
    }
    await loc.click();
  };
  const type = async (loc, text, label) => {
    await loc.waitFor({ state: 'visible', timeout: 60000 });
    const r = await rectOf(loc);
    if (r) marks.clicks.push({ step: cur, t: now(), label, rect: r });
    await loc.click();
    await loc.pressSequentially(text, { delay: 85 });
  };
  const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
  const profile = () => click(p.getByRole('button', { name: /open profile menu/i }), 'profile menu');
  const userSettings = () => click(p.getByRole('menuitem', { name: /user settings/i }).or(p.getByRole('link', { name: /user settings/i })).first(), 'user settings');

  // Sign in
  begin('sign-in');
  await p.goto(B, { waitUntil: 'networkidle' });
  await sleep(1500);
  await p.getByLabel(/email/i).evaluate((e) => e.style.setProperty('filter', 'blur(7px)', 'important'));
  await type(p.getByLabel(/email/i), EMAIL, 'email');
  await sleep(1200);
  await p.keyboard.press('Enter');
  await sleep(3000);
  let mail;
  for (let i = 0; i < 20 && !mail; i++) { await sleep(3000); mail = readMail(before); }
  if (!mail || !mail.link) throw new Error('no sign-in mail');
  await end('sign-in');
  await p.goto(mail.link, { waitUntil: 'networkidle' });
  await sleep(4000);
  await shot('s1-home');

  // Workspace
  begin('workspace');
  await sleep(1200);
  await profile(); await sleep(1500);
  await userSettings(); await sleep(2500);
  await click(p.getByRole('link', { name: /create workspace/i }).or(p.getByRole('button', { name: /create workspace/i })).first(), 'create workspace');
  await sleep(2500);
  await type(p.getByLabel(/workspace name/i).first(), 'Acme Engineering', 'workspace name');
  await sleep(1500);
  await click(p.getByRole('button', { name: /create workspace/i }).last(), 'create workspace button');
  await p.waitForURL(/acme-engineering\/settings/, { timeout: 60000 });
  await sleep(3500);
  await click(p.getByRole('button', { name: 'Acme Engineering' }), 'select workspace');
  await sleep(2000);
  await shot('s2-workspace');
  await end('workspace');

  // System
  begin('system');
  await click(p.getByRole('button', { name: 'Create', exact: true }), 'create menu');
  await sleep(1200);
  await click(p.getByRole('menuitem', { name: /create system/i }), 'create system');
  await sleep(2500);
  await type(p.getByLabel(/system display name/i), 'Acme Shop', 'system name');
  await sleep(1500);
  await shot('s3-form');
  await click(p.getByRole('button', { name: 'Create system' }), 'create system button');
  await p.waitForURL(/systems\/new\/done/, { timeout: 60000 });
  await sleep(2500);
  await shot('s3-done');
  const sysId = new URL(p.url()).searchParams.get('systemId');
  await end('system');

  // Environment
  begin('environment');
  await click(p.getByRole('link', { name: 'View System' }).or(p.getByRole('button', { name: 'View System' })).first(), 'view system');
  await sleep(5000);
  await click(p.getByRole('link', { name: /edit systems and environments/i }).or(p.getByRole('button', { name: /edit systems and environments/i })).first(), 'edit environments');
  await sleep(7000);
  await shot('s4-a');
  await click(p.getByRole('button', { name: 'Add environment' }).first(), 'add environment');
  await sleep(1500);
  await type(p.getByLabel('Environment name'), 'Staging', 'environment name');
  await sleep(800);
  await type(p.getByTestId('markdown-editor-content'), 'Open https://shop.example.com and sign in with the test account.', 'initial prompt');
  await sleep(1200);
  await shot('s4-b');
  await click(p.getByRole('button', { name: 'Create system environment' }), 'create environment');
  await sleep(2500);
  await p.keyboard.press('Escape');
  await sleep(800);
  await click(p.getByRole('button', { name: 'Save system environments' }), 'save environments');
  await sleep(3500);
  await shot('s4-c');
  await end('environment');

  // Flow
  begin('flow');
  await click(p.getByRole('link', { name: 'System Flows' }).first(), 'system flows');
  await sleep(5000);
  await shot('s5-a');
  await click(p.getByRole('link', { name: 'New flow' }).or(p.getByRole('button', { name: 'New flow' })).first(), 'new flow');
  await sleep(7000);
  await type(p.locator('textarea[name=flow-prompt],#flow-prompt').first(), 'Sign in with the test account, add a product to the cart, and check out. The order confirmation page must show the order number.', 'flow prompt');
  await sleep(1500);
  await shot('s5-b');
  await click(p.getByRole('button', { name: 'Create flow' }), 'create flow');
  await p.waitForURL(/\/flows$/, { timeout: 60000 });
  await sleep(5000);
  await shot('s5-c');
  await end('flow');

  // Run
  begin('run');
  await click(p.getByRole('button', { name: 'Start run' }).or(p.getByRole('link', { name: 'Start run' })).first(), 'start run');
  await sleep(9000);
  await shot('s6-a');
  await end('run');

  // Token access
  begin('token');
  await profile(); await sleep(1200);
  await userSettings(); await sleep(2500);
  await click(p.getByRole('link', { name: /manage token access/i }).or(p.getByRole('button', { name: /manage token access/i })).first(), 'manage token access');
  await sleep(3500);
  await shot('s8-a');
  await end('token');

  // Public GitHub App page
  begin('github');
  await p.goto('https://github.com/apps/fideslayer', { waitUntil: 'domcontentloaded' });
  await sleep(4000);
  await shot('s7-a');
  await end('github');

  marks.total = now();
  fs.writeFileSync(`${OUT}/marks.json`, JSON.stringify(marks, null, 1));
  const v = p.video();
  await ctx.close();
  fs.renameSync(await v.path(), `${OUT}/web.webm`);
  await browser.close();
  console.log('done', marks.total);
})().catch((e) => { console.error(e); process.exit(1); });

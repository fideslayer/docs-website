// Signs in a throwaway account, approves the MCP sign-in URL, saves the browser state.
// Usage: node auth_mcp.cjs <email> <state.json> [authorize-url]
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const [EMAIL, STATE, AUTH] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const INBOX = process.env.INBOX;
if (!INBOX || !fs.existsSync(INBOX)) throw new Error("set INBOX to the inbox.json file");
const readMail = () => { try { return JSON.parse(execFileSync('python3', [`${__dirname}/../setup/read_signin_mail_tm.py`, INBOX], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (e) { return null; } };
(async () => {
  const browser = await chromium.launch({ headless: false });
  const ctx = fs.existsSync(STATE) ? await browser.newContext({ storageState: STATE, viewport: { width: 1440, height: 900 } }) : await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto('https://app.fideslayer.com', { waitUntil: 'networkidle' });
  await sleep(2000);
  if (await p.getByLabel(/email/i).count()) {
    const before = readMail()?.id;
    await p.getByLabel(/email/i).fill(EMAIL);
    await p.keyboard.press('Enter');
    let mail;
    for (let i = 0; i < 25 && !mail; i++) { await sleep(3000); { const m = readMail(); if (m && m.id !== before) mail = m; } }
    if (!mail || !mail.link) throw new Error('no sign-in mail');
    await p.goto(mail.link, { waitUntil: 'networkidle' });
    await sleep(4000);
  }
  console.log('signed in at', new URL(p.url()).pathname);
  await ctx.storageState({ path: STATE });
  if (AUTH) {
    await p.goto(AUTH, { waitUntil: 'domcontentloaded' });
    await sleep(4000);
    console.log('consent page:', (await p.innerText('body')).replace(/\s+/g, ' ').slice(0, 400));
    await p.screenshot({ path: STATE + '.consent.png' });
    const btn = p.getByRole('button', { name: /approve|allow|authorize|continue/i }).first();
    p.on('framenavigated', (f) => { if (f === p.mainFrame()) console.log('nav', new URL(f.url()).origin); });
    await btn.click().catch((e) => console.log('click err', e.message.slice(0, 100)));
    await sleep(8000);
    console.log('after:', p.url().slice(0, 60));
  }
  await ctx.storageState({ path: STATE });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

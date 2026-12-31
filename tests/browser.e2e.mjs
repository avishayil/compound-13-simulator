/**
 * Drives the production build in Chromium: the three options, privacy (no requests, nothing stored), accessibility
 * and layout. Env: E2E_DIST, E2E_BASE (the path it is served under), CHROMIUM (a browser to use), SHOTS (a folder
 * for screenshots).
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

const dist = resolve(process.env.E2E_DIST ?? 'dist');
const base = process.env.E2E_BASE ?? '/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  try {
    if (!pathname.startsWith(base)) throw new Error('outside the base path');
    const file = normalize(pathname.slice(base.length)) || '.';
    const body = await readFile(join(dist, file === '.' ? 'index.html' : file));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/html' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

try {
  // Each width has its own browser context, so they run side by side.
  const run = async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const problems = [];
    const requests = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(String(e)));
    // The browser asks for the page's icon on its own, sometimes late.
    page.on('request', (r) => r.url() !== `${origin}${base}favicon.svg` && requests.push(r.url()));
    await page.goto(origin + base, { waitUntil: 'networkidle' });
    assert.ok(requests.every((u) => u.startsWith(origin)), 'a request left the site');
    requests.length = 0;

    const area = page.getByLabel('כמה מ״ר קרקע יש לכם?');
    const headline = page.getByTestId('headline');
    const check = async (name) => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `${name} at ${width}px overflows by ${overflow}px`);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes[0].html}`), [], `${name} at ${width}px`);
      if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}-${width}.png`), fullPage: true });
    };

    const money = page.getByTestId('money');
    assert.equal(await page.getByRole('img', { name: /החלק שלכם בבניין: 2 דירות ועוד 64% מדירה/ }).count(), 1);
    assert.equal(await headline.count(), 0, 'nothing is shown before an option is chosen');
    await check('start');

    // Keyboard: Tab from the area through the presets to the options, then choose with Space and the arrows.
    await area.focus();
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    assert.match(await headline.innerText(), /92% מדירה/);
    // The numbers and the assumptions stay closed until asked for.
    assert.equal(await page.locator('details').count(), 2);
    assert.equal(await page.locator('details[open]').count(), 0);
    await check('combination-closed');
    await page.getByText('כל המספרים, שורה אחר שורה').click();
    assert.match(await page.getByTestId('bottom-line').innerText(), /1,656,000/);
    const stage = (title) => page.getByRole('listitem').filter({ hasText: title });
    assert.match(await stage('חותמים עם היזם').innerText(), /130,000.*השבחה.*שנמכרת[^]*237,000.*מס שבח/);
    assert.match(await stage('מקבלים אישור לבנות').innerText(), /70,000.*השבחה.*שנשארת/);
    assert.doesNotMatch(await stage('התכנית לשכונה מאושרת').innerText(), /מס/);
    assert.equal(await page.getByText('אם תבחרו להשלים').count(), 1, 'the completion is one payment');
    assert.match(await money.innerText(), /נשאר לכם[^]*1\.66 מיליון[^]*72%[^]*מסים והוצאות[^]*28%/);
    await check('combination');

    await page.getByRole('radio', { name: /מזומן/ }).check();
    assert.match(await headline.innerText(), /742 אלף/);
    assert.match(await stage('חותמים עם היזם').innerText(), /188,000.*מס שבח/);
    await check('cash');

    await page.getByRole('radio', { name: /שירותי בנייה/ }).check();
    assert.match(await headline.innerText(), /עד 2 דירות/);
    assert.match(await page.getByTestId('reality').innerText(), /25 מתוך 102/);
    assert.match(await money.innerText(), /תשלום על הבנייה[^]*3\.39 מיליון/);
    assert.equal(await page.getByRole('img', { name: /כ-25 מתוך 102/ }).count(), 1);
    await page.locator('.assumptions summary').click();
    await check('services');

    // Every assumption can be changed, by slider or by typing, and the result follows at once.
    const live = page.getByTestId('live');
    const box = (name) => page.getByRole('textbox', { name, exact: true });
    const slider = (name) => page.getByRole('slider', { name: `${name}, סליידר` });
    assert.equal(await page.getByRole('slider').count(), 19);
    await page.getByRole('radio', { name: /קומבינציה/ }).check();
    await slider('החלק שלכם בדירות').focus();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowUp');
    assert.equal(await box('החלק שלכם בדירות').inputValue(), '40');
    assert.match(await headline.innerText(), /דירה אחת ועוד 5% מדירה/);
    assert.match(await live.innerText(), /דירה אחת ועוד 5% מדירה/);
    assert.ok(await live.evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight), 'the live result is in view');
    await box('מחיר דירה חדשה').fill('30,000');
    await page.getByRole('radio', { name: /מגרש 153/ }).check();
    await slider('אישור לבנות').fill('6');
    assert.equal(await box('מקבלים את הדירות').inputValue(), '6.5');
    await box('מע״מ').fill('abc');
    assert.match(await page.locator('.field .error').innerText(), /בינתיים חישבנו לפי 18/);
    await check('changed');
    await page.getByRole('button', { name: /החלק שלכם בדירות: חזרה/ }).click();
    assert.equal(await box('החלק שלכם בדירות').inputValue(), '35');
    await page.getByRole('button', { name: 'איפוס כל המספרים' }).click();
    assert.match(await headline.innerText(), /92% מדירה/);
    assert.equal(await box('מע״מ').inputValue(), '18');
    // Costs above everything received are said, not drawn as a broken bar.
    await box('עלות בנייה').fill('60,000');
    await page.getByRole('radio', { name: /שירותי בנייה/ }).check();
    assert.match(await money.innerText(), /חסרים/);
    await check('over');
    await page.getByRole('button', { name: 'איפוס כל המספרים' }).click();

    // This version explains the options: no recommendation and nothing about financing.
    assert.doesNotMatch(await page.locator('body').innerText(), /הכיוון שלכם|הלווא|משכנתא|ריבית|הון עצמי|מימון/);

    // Too little land for construction services; the result follows the input; mistakes are explained.
    await area.fill('50');
    await page.getByRole('heading', { name: /אין מספיק קרקע/ }).waitFor();
    await check('services-small');
    await area.fill('334');
    assert.match(await headline.innerText(), /עד 5 דירות/);
    await area.fill('7097');
    await check('services-large');
    await area.fill('83,5');
    await page.getByRole('alert').waitFor();
    assert.equal(await headline.count(), 0, 'no result for an invalid area');
    await check('error');

    assert.deepEqual(requests, [], 'the inputs caused network requests');
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length), 0, 'something was stored');
    assert.deepEqual(problems, []);
    await context.close();
    console.log(`✓ ${width}px`);
  };
  await Promise.all([360, 768, 1280].map(run));
} finally {
  await browser.close();
  server.close();
}

// Captures the entry's screenshots in a real desktop Chromium: loads each staged scene from the
// local static server, waits for the page to say it has painted, and writes a JPEG.
// Prints every console message and page error so a broken frame fails loudly.
// usage: node tools/capture.mjs [baseUrl] [seed]
import { chromium } from 'playwright';
import { mkdirSync, statSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:8080/';
const seed = process.argv[3] ?? '7';

const scenes = [
  { file: 'screenshots/1-title.jpg', shot: 'title' },
  { file: 'screenshots/2-play.jpg', shot: 'play' },
  { file: 'screenshots/3-turn.jpg', shot: 'turn' },
  { file: 'screenshots/4-heart.jpg', shot: 'heart' },
  { file: 'shots-extra-lose.jpg', shot: 'lose' },
];

mkdirSync('screenshots', { recursive: true });

const browser = await chromium.launch({
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

let failures = 0;
for (const scene of scenes) {
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const url = `${base}?shot=${scene.shot}&seed=${seed}`;
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 180000 });
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${scene.file}: never became ready (${err.message})`);
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: scene.file, type: 'jpeg', quality: 82 });
  const size = statSync(scene.file).size;
  const gl = await page.evaluate(() => {
    const c = document.getElementById('world');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    return g ? String(g.getParameter(g.VERSION)) : 'no webgl';
  });
  console.log(`${scene.file} ${size} bytes, ${gl}`);
  for (const line of logs) console.log(`  ${line}`);
  await page.close();
}

await browser.close();
if (failures > 0) process.exit(1);

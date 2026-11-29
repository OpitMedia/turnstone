// Captures the entry's screenshots in a real desktop Chromium: loads each staged scene from the
// local static server, waits for the page to say it has painted, and writes a JPEG.
// Prints every console message, page error and a diagnostic dump so a broken frame fails fast.
// usage: node tools/capture.mjs [baseUrl] [seed]
import { chromium } from 'playwright';
import { mkdirSync, statSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:8080/';
const seed = process.argv[3] ?? '7';

// The four the entry ships, plus one spare fail-state frame for the maker to look at.
const finals = [
  { file: 'screenshots/1-title.jpg', shot: 'title', view: 0 },
  { file: 'screenshots/2-play.jpg', shot: 'play', view: 0 },
  { file: 'screenshots/3-turn.jpg', shot: 'turn', view: 0 },
  { file: 'screenshots/4-heart.jpg', shot: 'heart', view: 0 },
  { file: 'shots-extra-lose.jpg', shot: 'lose', view: 0 },
];

// Camera set-ups to compare before the final framing is chosen.
const candidates = [
  { file: 'candidates/play-1.jpg', shot: 'play', view: 1 },
  { file: 'candidates/play-2.jpg', shot: 'play', view: 2 },
  { file: 'candidates/play-3.jpg', shot: 'play', view: 3 },
  { file: 'candidates/turn-1.jpg', shot: 'turn', view: 1 },
  { file: 'candidates/heart-1.jpg', shot: 'heart', view: 1 },
  { file: 'candidates/heart-2.jpg', shot: 'heart', view: 2 },
];

for (const dir of ['screenshots', 'candidates']) mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

let failures = 0;
async function capture(scene) {
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
  const url = `${base}?shot=${scene.shot}&seed=${seed}&view=${scene.view ?? 0}`;
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2000);
  const diag = await page.evaluate(() => {
    const c = document.getElementById('world');
    const g = c && (c.getContext('webgl2') || c.getContext('webgl'));
    const state = window.__turnstone?.run?.state;
    const player = window.__turnstone?.run?.player;
    return {
      ready: window.__shotReady === true,
      mode: state?.mode ?? null,
      gl: g ? String(g.getParameter(g.VERSION)) : 'no webgl',
      canvas: c ? `${c.width}x${c.height}` : 'none',
      pos: player ? player.pos.map((v) => Math.round(v)) : null,
      inRock: player ? player.overlaps(player.pos, player.extents(player.gUp)) : null,
    };
  });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 45000 });
  } catch {
    failures += 1;
    console.log(`FAIL ${scene.file}: never became ready`);
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: scene.file, type: 'jpeg', quality: 82 });
  const size = statSync(scene.file).size;
  console.log(`${scene.file} ${size} bytes ${JSON.stringify(diag)}`);
  if (!diag.ready) failures += 1;
  for (const line of logs) console.log(`  ${line}`);
  await page.close();
}

for (const scene of finals) await capture(scene);
for (const scene of candidates) await capture(scene);

await browser.close();
if (failures > 0) process.exit(1);

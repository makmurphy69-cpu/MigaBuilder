#!/usr/bin/env node
/* Checks pages on the LIVE site (https://migabuilder.com) after a change has
 * been merged, the way visitors see them: once on a computer screen
 * (1366×850) and once on a phone (Pixel 7).
 *
 *   node scripts/check-live.mjs talk-forge visits          # these pages
 *   node scripts/check-live.mjs talk-forge --wait sampleBtn # first wait until
 *                                                           # the deploy shows this text
 *   node scripts/check-live.mjs es/talk-forge index        # language pages work too
 *
 * For every page and screen size it fails on: JavaScript errors, files of the
 * site that do not load (4xx/5xx), and a page wider than the screen (sideways
 * scrolling). Screenshots (top of the page, and the whole page) are saved in
 * .cache/live-check/ so you can look at them. Service workers are blocked so
 * the newest files are checked, not a cached copy.
 *
 * This does not replace checking the feature itself: also click through the
 * new feature at both sizes (see "After merging" in CLAUDE.md).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = (process.env.LIVE_SITE || 'https://migabuilder.com').replace(/\/$/, '');
const OUT = path.join(ROOT, '.cache', 'live-check');

async function loadPlaywright() {
  try { return await import('playwright'); } catch (e) { /* fall back to a global install */ }
  const g = execFileSync('npm', ['root', '-g']).toString().trim();
  return import(path.join(g, 'playwright', 'index.mjs'));
}

const args = process.argv.slice(2);
let waitFor = null;
const pages = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--wait') waitFor = args[++i];
  else pages.push(args[i].replace(/\.html$/, '').replace(/^\//, ''));
}
if (!pages.length) {
  console.error('Usage: node scripts/check-live.mjs <page> [<page>...] [--wait <text in the first page>]');
  process.exit(2);
}
const urlOf = p => SITE + '/' + (p === 'index' ? '' : p.endsWith('/') ? p : p + '.html');

// GitHub Pages takes a minute or two to publish a merge: wait for it.
if (waitFor) {
  const url = urlOf(pages[0]);
  const until = Date.now() + 15 * 60 * 1000;
  process.stdout.write('Waiting until ' + url + ' contains "' + waitFor + '" ');
  for (;;) {
    const html = await fetch(url + '?nocache=' + Date.now()).then(r => r.text()).catch(() => '');
    if (html.includes(waitFor)) { console.log('✓'); break; }
    if (Date.now() > until) { console.log('\n✗ Not live after 15 minutes.'); process.exit(1); }
    process.stdout.write('.');
    await new Promise(r => setTimeout(r, 15000));
  }
}

const { chromium, devices } = await loadPlaywright();
const browser = await chromium.launch();
const SIZES = {
  computer: { viewport: { width: 1366, height: 850 }, deviceScaleFactor: 1 },
  phone: devices['Pixel 7']
};
fs.mkdirSync(OUT, { recursive: true });

let failed = 0;
for (const page of pages) {
  for (const [size, options] of Object.entries(SIZES)) {
    const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
    // Do not count the check itself in Site Visits.
    await ctx.addInitScript(() => { try { localStorage.setItem('migabuilderNoCount', '1'); } catch (e) { /* ignore */ } });
    const tab = await ctx.newPage();
    const problems = [];
    // Blocking service workers (below) makes Playwright read navigator.serviceWorker in every
    // frame, which throws inside sandboxed preview iframes. Visitors never see that error.
    tab.on('pageerror', e => { if (/Failed to read the 'serviceWorker' property/.test(e.message)) return; problems.push('JavaScript error: ' + e.message.split('\n')[0]); });
    tab.on('response', r => {
      const u = r.url();
      if (r.status() >= 400 && u.startsWith(SITE)) problems.push('HTTP ' + r.status() + ': ' + u);
    });
    try {
      await tab.goto(urlOf(page) + '?nocache=' + Date.now(), { waitUntil: 'load', timeout: 60000 });
      await tab.waitForTimeout(2500);
      const wide = await tab.evaluate(() => {
        const w = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth <= w + 1) return null;
        // Name the widest element, so the cause is easy to find.
        let worst = null;
        document.querySelectorAll('body *').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.right > w + 1 && getComputedStyle(el).position !== 'fixed' && (!worst || r.right > worst.right)) worst = { right: r.right, el };
        });
        const el = worst && worst.el;
        return el ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') : 'unknown element';
      });
      if (wide) problems.push('Page is wider than the screen (sideways scrolling), widest: ' + wide);
      const name = page.replace(/\//g, '_') + '-' + size;
      await tab.screenshot({ path: path.join(OUT, name + '-top.png') });
      await tab.screenshot({ path: path.join(OUT, name + '-full.png'), fullPage: true });
    } catch (e) {
      problems.push('Could not load: ' + e.message.split('\n')[0]);
    }
    if (problems.length) {
      failed++;
      console.log('✗ ' + page + ' (' + size + ')');
      [...new Set(problems)].forEach(p => console.log('    ' + p));
    } else {
      console.log('✓ ' + page + ' (' + size + ')');
    }
    await ctx.close();
  }
}
await browser.close();
console.log('\nScreenshots: ' + path.relative(ROOT, OUT) + '/');
if (failed) { console.log(failed + ' check(s) failed.'); process.exit(1); }
console.log('All pages look fine on a computer and on a phone.');

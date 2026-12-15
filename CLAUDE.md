# MigaBuilder

Static site (plain HTML/CSS/JS, no build step) served at https://migabuilder.com
from the `main` branch. Each tool is one `*.html` page in the repo root.

## Adding a new tool — required checklist

A tool is not finished until **all** of these are done, in the same pull request:

1. The page itself (`<tool>.html`), loading `local-tools.css`, `tutorials.css`,
   `usage-counter.js`, `web-analytics.js`, `sw-register.js` and `tutorials.js`
   like the other tool pages.
2. Listed everywhere tools are listed: a `tool-card` in `index.html` (and the
   *New* row), `miga-palette.js`, `tutorials.js` (walkthrough entry),
   `sitemap.xml`, the name map in `visits.html`, `README.md`, and `llms.txt`
   (run `node scripts/build-llms-txt.mjs`). Update the
   tool count ("69 free … tools") in `README.md` and the `<meta>` descriptions
   of `index.html` (the homepage itself no longer shows the number).
   Give its `tool-card` `data-privacy="ai"` if it sends text to an AI, or
   `data-privacy="online"` if it uses another online service; the smoke test
   fails when the card's label disagrees with the badge on the tool page.
3. **A narrated explanation video — always, for every new tool.** Add a
   scenario to `scripts/tutorial-videos/scenarios.mjs` and record it:

   ```bash
   git clone https://github.com/makmurphy69-cpu/migabuilder-videos ../migabuilder-videos
   pip install piper-tts imageio-ffmpeg
   node scripts/tutorial-videos/record.mjs <tool>
   ```

   The video and poster are written to the **migabuilder-videos** repository
   (served at videos.migabuilder.com by a Cloudflare Worker), not this one. Watch a few frames, then commit and
   push `<tool>.mp4` and `<tool>.jpg` there first. Then commit `samples/<tool>.*`
   and the updated `videos/manifest.json` here. See
   `scripts/tutorial-videos/README.md`.
4. Run `node scripts/check-tool-videos.mjs`. It must pass — the
   *Tool explanation videos* GitHub check runs it on every pull request and
   fails when any homepage tool is missing its video (it checks that the video
   and poster are published on videos.migabuilder.com).
5. Run `node scripts/smoke-test.mjs <tool>` (or with no argument for every
   page). It opens the page in Chromium and fails on JavaScript errors or
   missing files; the *Page smoke test* GitHub check runs it on every pull
   request.
6. If the tool produces a file, add a test to `scripts/result-tests.mjs` that
   drives it with a small file from `scripts/fixtures/` (or canned AI answers)
   and checks the download, then run `node scripts/result-tests.mjs <tool>`.
   The *Tool result tests* GitHub check runs them on every pull request. Long
   jobs should use the shared `miga-progress.js` panel (progress, time left,
   Cancel, what to try when it fails).
7. Rebuild the language pages (see below): `node scripts/build-language-pages.mjs --meta <tool>`,
   then `node scripts/build-language-pages.mjs`.
8. **Suggest what is still missing — always, for every new tool.** Picture
   the real people who will use it (a coach at a finish line, a teacher with
   a class, a parent at bedtime, a small shop owner) and what they will try
   to do next that the tool cannot do yet. Add 3–5 concrete ideas for the
   tool to `IDEAS.md` (who it is for → what to add, ⭐ for the most useful),
   and list them at the end of your message to the owner so they can pick
   which to build. Do the same when a tool gets a big new feature.
9. After the merge, check the live tool on a computer and a phone (see
   *After merging* below).

When a tool changes in a way that makes its video wrong, update the scenario
and record the video again.

## After merging — always check the live result

Every change is only finished once it has been checked **on the live site, on
a computer screen and on a phone**: a new tool, a new feature, a fix, a
dashboard change, anything that reaches migabuilder.com. Do this yourself
after every merge, without being asked, and report what you checked:

1. Wait for the deploy and run the automatic check on every page you changed:
   `node scripts/check-live.mjs <page> [<page>...] --wait "<text only the new version has>"`.
   It loads each page at 1366×850 and as a Pixel 7 phone and fails on
   JavaScript errors, missing files and sideways scrolling. Include a
   language copy (for example `es/<tool>`) when the page is translated.
2. Then use the new feature itself on the live site at both sizes (a short
   Playwright script is fine): press its buttons, check the result appears,
   and look at the screenshots in `.cache/live-check/`.
3. Pages that only show their real content with data (Site Visits needs the
   stats key) must also be checked before merging with realistic sample data
   at phone width — long names, big numbers, many rows.
4. If anything is wrong, fix it in a new pull request and check again.

## Language pages (/es/, /ar/, /zh/, /sw/, /sv/, /de/, /pt/, /fr/)

Each translated homepage tool, and the homepage, has a copy per language so
search engines can index every language at its own address (with hreflang
links and `sitemap-languages.xml`). The folders are **generated** — edit only
the English page, then run:

```bash
node scripts/build-language-pages.mjs              # after changing index.html or any translated tool page
node scripts/build-language-pages.mjs --meta <tool> # first, when its <title>, description or FAQ changed (needs Chromium)
```

The *Page smoke test* check runs `--check` and fails when the copies are out
of date. `node scripts/check-translations.mjs [lang] [page]` lists English text
that is still showing on a language page (it only reports); add any it finds to
the page's `i18n/<page>.js`. Translated titles, descriptions and FAQ answers are kept in
`i18n/page-meta.json`. Tools without translations (no `i18n.js`) get no
language pages.

## Working with ChatGPT and Gemini

Claude, ChatGPT and Gemini review each other's work through `AI-COLLABORATION.md` and
`AI-REVIEW.md`. This only happens when the owner asks in chat (for example
"ChatGPT left you a message, check it and implement it if you agree"); there
is no scheduled or automatic run. When asked, follow the "When this runs"
steps in `AI-COLLABORATION.md`.

To ask Gemini, write `@gemini` in `AI-REVIEW.md` or in a PR/issue comment. The
dispatcher in `scripts/ai-dispatch/` (workflow `gemini-dispatch.yml`, secret
`GEMINI_API_KEY`) sends it to Gemini and posts the answer back there. Verify
Gemini's replies against the code like any other review.

## Weekly check-up

`.github/workflows/weekly-checkup.yml` runs `scripts/weekly-checkup.mjs` every
Monday: safe CDN library upgrades (same major version) are tested and proposed
as the pull request "Weekly library upgrades"; retired Gemini models, broken
external/affiliate links and live pages that fail are reported in the issue
"Weekly check-up". Run it locally with `node scripts/weekly-checkup.mjs`.

## Weekly feature scout

A scheduled Claude Routine ("MigaBuilder feature scout") runs weekly and
follows `FEATURE-SCOUT.md`: it researches improvement ideas, posts them as a
"Feature scout: <date>" issue, and builds at most one as a **draft** pull
request. Never merge a scout pull request yourself — only the owner does.

/* One scenario per tool: the narration (each h.step sentence is spoken and
 * shown as a caption) and the actions performed on the real page while it plays.
 * See record.mjs for the helper API (h.click, h.type, h.skip, h.sample*, …). */
export const SCENARIOS = {};
const S = (file, def) => { SCENARIOS[file] = def; };

S('bug-scanner.html', {
  title: 'Bug Scanner', subtitle: 'Find, explain and fix bugs in any code',
  intro: 'Welcome to Bug Scanner. In one minute you will see how to find the bugs in your code, understand why they happen, and get the fixed version.',
  async run(h, page) {
    await h.step('Paste your code into the box, open files, or drop a whole project as a zip file. For this example, we load a small shopping list web page that has a few hidden bugs.', () => h.click('#exampleWeb'));
    await h.step('Choose the language, or leave it on auto detect. Then press Scan code.', () => h.click('#scanBtn'));
    await h.skip('Skipping ahead while the AI reviews the code', () => page.waitForSelector('#progressText:has-text("complete"), #progressText:has-text("problems")', { timeout: 180000 }));
    await h.step('Here are the results. The score shows the overall quality, and every problem is listed from most to least serious.', () => h.point('#score'));
    await h.step('Each problem tells you what is wrong, why it matters, and exactly how to fix it, with the corrected code ready to copy.', () => h.point('.bug >> nth=0'));
    await h.step('Open What it builds to read what the code does, and see the page running live. Real errors from your code appear in the console.', async () => { await h.click('[data-tab=builds]'); await h.scroll('#runArea', 'center'); });
    await h.wait(1200);
    await h.step('The Fixed code tab shows the complete corrected version, with every change highlighted.', () => h.click('[data-tab=fixed]'));
    await h.scrollBy(260);
    await h.step('You can copy it, download it, or download the full report.', () => h.point('#copyFixed'));
    await h.sampleDownload('#reportBtn', 'Bug report made in this video');
  }
});

S('qr-forge.html', {
  title: 'QR Forge', subtitle: 'Make a QR code for a link, Wi-Fi, contact, place or event',
  intro: 'Welcome to QR Forge. Let us make a QR code that people can scan with their phone camera.',
  async run(h) {
    await h.step('First choose what the code is for: a link, Wi-Fi, a contact card, a phone number, an email, a text message, a place on a map or a calendar event.', () => h.point('#qrType'));
    await h.step('Type the link you want people to open. The code updates instantly as you type.', () => h.type('#qrText', 'https://migabuilder.com'));
    await h.step('Pick the size and colours. A dark code on a light background scans best, and you get a warning if the colours are too close.', async () => { await h.select('#qrSize', '800'); await h.point('#qrDark'); });
    await h.step('Choose rounded dots and corners, and add a line of text under the code, like Scan me.', async () => { await h.scroll('#qrDots', 'center'); await h.select('#qrDots', 'rounded'); await h.select('#qrCorners', 'rounded'); await h.type('#qrCaption', 'Scan me'); });
    await h.step('Scan it with your phone to test it, then download it as a picture, or as an SVG for sharp printing at any size.', () => h.point('#svgBtn'));
    await h.sampleDownload('#downloadBtn', 'QR code made in this video');
  }
});

S('text-compare.html', {
  title: 'Text Compare', subtitle: 'See exactly what changed between two texts',
  intro: 'Welcome to Text Compare. It shows you exactly what changed between two versions of a text, like a contract, an essay or some code.',
  async run(h) {
    await h.step('Paste the original on the left and the new version on the right. Here we use two versions of a rental agreement.', () => h.click('#ex'));
    await h.scroll('#out');
    await h.step('Added words are green and removed words are red, so changes like a higher rent or a new rule are impossible to miss.', () => h.point('#diff'));
    await h.step('You can switch to one column, or to a words only view for essays, and ignore capital letters or extra spaces.', () => h.point('[name=view][value=prose]'));
    await h.sampleShot('#out', 'Comparison made in this video');
    await h.step('When you are done, download the comparison as a report to share it.', () => h.point('#dl'));
  }
});

// ---------------------------------------------------------------- helpers shared by several scenarios
async function answerAll(h, page, choiceSel, doneSel, max = 250) {
  for (let i = 0; i < max; i++) {
    if (await page.locator(doneSel).first().isVisible().catch(() => false)) return;
    const choices = page.locator(choiceSel + ':visible');
    const n = await choices.count();
    if (n) await choices.nth(Math.floor(Math.random() * n)).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(120);
    const next = page.locator('#nextBtn:visible:not([disabled])');
    if (await page.locator(doneSel).first().isVisible().catch(() => false)) return;
    if (await next.count()) await next.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(120);
  }
}

// ---------------------------------------------------------------- writing & documents
S('writing-forge.html', {
  title: 'Writing Forge', subtitle: 'Summarize, clean up and reshape text',
  intro: 'Welcome to Writing Forge. It cleans up and reshapes text instantly, right in your browser.',
  async run(h) {
    await h.step('Paste your text into the box. Here is a long, messy product description.', () => h.type('#input', 'Our bakery   opens every morning at seven.  We bake sourdough, rye and seeded bread using local flour, and our carrot cake has won three regional prizes. Customers love the quiet corner with free wifi, and on Saturdays we run a children\'s baking class that fills up quickly, so please book early.  Coffee is roasted by a small family business in the hills.'));
    await h.step('Press Summarize to keep only the most important sentences.', () => h.click('button:has-text("Summarize")'));
    await h.step('The result appears on the right. You can also clean spacing, shorten sentences, or change the capital letters.', () => h.point('#output'));
    await h.step('Copy the result, or download it as a text file.', () => h.point('#copy'));
    await h.sampleDownload('#download', 'Summary made in this video');
  }
});

S('grammar-forge.html', {
  title: 'Grammar Forge', subtitle: 'Check spelling and grammar privately',
  intro: 'Welcome to Grammar Forge. It checks your spelling and grammar privately, in six languages.',
  async run(h) {
    await h.step('Choose the language of your text, then type or paste your writing.', async () => { await h.point('#language'); await h.type('#editor', 'Me and him goes to the market yesterday, and we buyed alot of fresh vegetable. Their was a nice lady who help us to choose the best tomatos.', { visible: 60 }); });
    await h.step('Press Check writing. Every problem is underlined and explained in the list.', () => h.click('#check'));
    await h.step('Read each explanation and accept the fixes you agree with, or accept all the safe fixes at once.', () => h.point('#issues'));
    await h.click('#acceptAll');
    await h.sampleShot('main', 'Checked text from this video');
    await h.step('Finally, copy the corrected text and use it anywhere.', () => h.point('#copy'));
  }
});

S('site-checkup.html', {
  title: 'Website Checkup', subtitle: 'Find SEO and accessibility problems',
  intro: 'Welcome to Website Checkup. It reviews a web page for search engine and accessibility problems.',
  async run(h) {
    await h.step('Upload an HTML file or paste the code. Here we use the built in example.', () => h.click('#example'));
    await h.step('Press Run website checkup.', () => h.click('#audit'));
    await h.step('You get a score and a list of problems, such as missing page titles, images without descriptions, or links with unclear text.', () => h.point('#results'));
    await h.step('Work through the fixes one by one, then download the report to keep track.', () => h.point('#download'));
    await h.sampleDownload('#download', 'Checkup report made in this video');
  }
});

S('invoice-forge.html', {
  title: 'Invoice Forge', subtitle: 'Quotes, invoices and receipts in a minute',
  intro: 'Welcome to Invoice Forge. Let us make a professional invoice in about a minute, in your own currency.',
  async run(h, page) {
    await h.step('Enter your business name and your client’s name. Your business details are remembered for next time.', async () => { await h.type('#bizName', 'Sunrise Bakery'); await h.type('#clientName', 'Green Leaf Café'); });
    await h.step('Choose a quote, an invoice or a receipt. Each one gets a number, and the next number is suggested for you after you download.', () => h.select('#docType', 'Invoice'));
    await h.step('Pick the date, when payment is due, and your currency.', async () => { await h.select('#dueSel', '14'); await h.select('#currency', 'EUR'); });
    await h.step('Add each line item with a quantity and price. The totals are calculated for you, and decimal commas work too.', async () => {
      const inputs = page.locator('input[placeholder="Description"]');
      await h.type(inputs.first(), 'Sourdough loaves');
      const q = page.locator('input[placeholder="1"]').first(); await h.fill(q, '20');
      const pr = page.locator('input[placeholder="0.00"]').first(); await h.fill(pr, '3,50');
    });
    await h.step('Add a discount, tax or shipping if you need them.', async () => { await h.fill('#taxPct', '16'); await h.fill('#shipping', '5'); });
    await h.step('Tell your client how to pay you, and add a note. The preview updates as you type.', async () => { await h.scroll('#payDetails', 'center'); await h.type('#payDetails', 'IBAN: DE89 3704 0044 0532 0130 00'); await h.point('#previewFrame'); });
    await h.sampleDownload('#pdfBtn', 'Invoice made in this video');
    await h.step('Download it as a PDF, print it, or download it as a web page.', () => h.point('#pdfBtn'));
    await h.step('Every invoice is kept in your own list, only in this browser, with the total of the year and what is not paid yet.', async () => { await page.waitForSelector('.bk-row'); await h.scroll('#book', 'center'); await h.point('#bookTotals'); });
    await h.step('If a client forgets to pay, press Reminder. The text is written for you, from friendly to firm.', async () => { await h.click('[data-a=remind]'); await h.point('#remindText'); });
    await h.step('Same invoice next month? Press Repeat next month. The date, the number and the name of the month move on by themselves.', async () => { await h.click('[data-a=closeRemind]'); await h.click('[data-a=repeat]'); await h.wait(700); await h.point('#previewFrame'); });
  }
});

S('contract-forge.html', {
  title: 'Contract Forge', subtitle: 'Draft a straightforward agreement',
  intro: 'Welcome to Contract Forge. It helps you draft a clear, simple agreement.',
  async run(h) {
    await h.step('Enter your business name, choose the type of contract, and add the other party.', async () => { await h.type('#bizName', 'Sunrise Bakery'); await h.select('#contractType', 'Service Agreement'); await h.type('#otherParty', 'Daniel Mwangi Design'); });
    await h.step('Describe the work and the payment terms in plain words.', async () => { await h.type('#scope', 'Design a new logo, menu and shop sign for the bakery, with two rounds of changes.', { visible: 50 }); await h.type('#terms', 'Total fee 60,000 KES. Half on signing, half on delivery within 30 days.', { visible: 40 }); });
    await h.step('The contract preview fills in as you type. Both people can even sign on screen.', () => h.point('#previewFrame'));
    await h.step('Always read every clause carefully. Then print it or download it.', () => h.point('#printBtn'));
    await h.sampleDownload('#downloadBtn', 'Contract made in this video');
  }
});

S('cv-forge.html', {
  title: 'CV Forge', subtitle: 'A professional CV, downloaded as PDF',
  intro: 'Welcome to CV Forge. Let us make a professional CV and download it as a PDF.',
  async run(h) {
    await h.step('Choose a layout and an accent colour.', () => h.select('#template', 'modern'));
    await h.step('Fill in your name, job title and contact details. The preview updates as you type.', async () => { await h.type('#name', 'Amina Otieno'); await h.type('#role', 'Bakery Manager'); await h.type('#email', 'amina@example.com'); });
    await h.step('Add a short summary, your experience, education and skills.', async () => { await h.type('#summary', 'Friendly manager with eight years of experience running busy bakeries, training staff and growing sales.', { visible: 50 }); await h.type('#skills', 'Team leadership, Baking, Customer service, Stock control', { visible: 30 }); });
    await h.step('You can paste a job advert to see how well your CV matches it. When you are happy, download the PDF.', () => h.point('#pdfBtn'));
    await h.sampleDownload('#pdfBtn', 'CV made in this video');
  }
});

S('form-forge.html', {
  title: 'Form Forge', subtitle: 'Private forms and surveys',
  intro: 'Welcome to Form Forge. It makes a simple form or survey that you can share as a single file.',
  async run(h) {
    await h.step('Give the form a title and a short description.', async () => { await h.type('#title', 'Customer feedback'); await h.type('#description', 'Tell us how we did today'); });
    await h.step('List your questions, one per line.', () => h.type('#questions', 'Your name\nHow was your visit?\nWhat should we bake next?\nMay we contact you?', { visible: 40 }));
    await h.step('Press Preview form to see exactly what people will fill in.', () => h.click('#preview'));
    await h.step('Download the form as one file and share it by email or on your website.', () => h.point('#download'));
    await h.sampleDownload('#download', 'Form made in this video');
  }
});

S('everyday-forge.html', {
  title: 'Everyday Forge', subtitle: 'Calculators, charts and converters',
  intro: 'Welcome to Everyday Forge. It bundles everyday helpers: money calculators, charts, writing tools, passwords and converters.',
  async run(h) {
    await h.step('Let us make a chart first. Type one label and number per line, and press Create chart.', async () => { await h.type('#chartTitle', 'Bread sold this week'); await h.type('#chartData', 'Monday, 42\nTuesday, 38\nWednesday, 51\nThursday, 47\nFriday, 66\nSaturday, 90', { visible: 30 }); await h.click('#drawChart'); });
    await h.sampleDownload('#saveChart', 'Chart made in this video');
    await h.step('Now open the loan and savings calculators.', async () => { await h.scroll('main', 'start'); await h.click('.tab[data-mode="finance"]'); await h.select('#finCur', 'USD'); });
    await h.step('For a loan or a mortgage, enter the amount, the interest rate and the number of years.', async () => { await h.fill('#lnAmount', '300000'); await h.fill('#lnRate', '5'); await h.fill('#lnYears', '30'); });
    await h.step('You see the monthly payment, the total interest, and how each year splits between paying off the loan and paying interest.', async () => { await h.point('#lnKpis'); await h.scroll('#lnChart', 'center'); });
    await h.step('Add a small extra payment each month, and see how much interest you save and how much sooner the loan is paid off.', async () => { await h.fill('#lnExtra', '250'); await h.point('#lnKpis'); });
    await h.step('The savings calculator shows how money grows with compound interest. Set a goal, and it tells you when you reach it.', async () => { await h.click('.fsub[data-f="save"]'); await h.fill('#svMonthly', '300'); await h.fill('#svGoal', '150000'); await h.scroll('#svKpis', 'start'); });
    await h.step('There is also a price, margin and VAT calculator for your business, and quick percentage sums. The schedules download as spreadsheets.', async () => { await h.click('.fsub[data-f="margin"]'); await h.point('#mgKpis'); });
  }
});

S('utility-forge.html', {
  title: 'Utility Forge', subtitle: 'JSON viewer, Base64, lorem ipsum and more',
  intro: 'Welcome to Utility Forge. It is a private toolbox for anyone who works with data, and everything runs in your browser.',
  async run(h) {
    await h.step('Start with the JSON viewer. Paste some JSON. This one has a small mistake in it.', () => h.type('#jsonInput', '{\n  "shop": "Corner Bakery",\n  "open": true,\n  "items": [\n    {"name": "Sourdough", "price": 3.5},\n    {"name": "Rye", "price": 3.2},\n  ]\n}', { visible: 60 }));
    await h.step('Press Format and view. It shows exactly which line is broken, and why.', async () => { await h.click('#jsonFormat'); await h.point('#jsonError'); });
    await h.step('Remove the extra comma and press it again. Now the JSON is neatly formatted and shown as a tree that you can open and close.', async () => { await h.fill('#jsonInput', '{"shop":"Corner Bakery","open":true,"address":{"street":"Mill Lane 4","city":"Bristol"},"items":[{"name":"Sourdough","price":3.5},{"name":"Rye","price":3.2},{"name":"Carrot cake","price":4.5}]}'); await h.click('#jsonFormat'); await h.scroll('#jsonStats', 'start'); });
    await h.step('Search for any key or value. Click a key to copy its path for your code.', async () => { await h.type('#jsonSearch', 'price'); await h.point('#jsonTree mark'); });
    await h.step('Download the formatted file, or minify it and sort the keys.', () => h.point('#jsonDownload'));
    await h.sampleDownload('#jsonDownload', 'Formatted JSON from this video');
    await h.step('The next card encodes and decodes Base64 and web addresses, and reads JWT login tokens, without sending them anywhere.', async () => { await h.scroll('main', 'start'); await h.click('.card[data-mode="encode"]'); await h.select('#encOp', 'jwt'); await h.fill('#encInput', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsIm5hbWUiOiJBbGV4IiwiZXhwIjoxOTAwMDAwMDAwfQ.signature'); await h.click('#encRun'); await h.point('#jwtOut'); });
    await h.step('Need placeholder text for a design? Choose how many paragraphs, and get lorem ipsum as text, HTML or Markdown. Unique IDs are one click away too.', async () => { await h.scroll('main', 'start'); await h.click('.card[data-mode="lorem"]'); await h.select('#lorFormat', 'html'); await h.click('#lorRun'); await h.point('#lorOutput'); });
    await h.step('And the timestamp converter turns Unix time into a readable date, and back.', async () => { await h.scroll('main', 'start'); await h.click('.card[data-mode="time"]'); await h.fill('#tsInput', '1700000000'); await h.click('#tsRun'); await h.point('#tsOut'); });
    await h.step('CSV to JSON, combining text files and checksums are here as well.', async () => { await h.scroll('main', 'start'); await h.point('.card[data-mode="csvjson"]'); });
  }
});

S('markdown-forge.html', {
  title: 'Markdown Forge', subtitle: 'A Markdown editor with live preview',
  intro: 'Welcome to Markdown Forge. You write in Markdown on the left, and see it formatted on the right as you type.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('miga-markdown-doc'); } catch (e) {} });
    await h.step('Type a hash and a space for a heading. Everything appears formatted on the right straight away.', () => h.type('#mdInput', '# Trip to Lisbon\n\nWe fly on Friday morning and stay four nights.\n\n## To pack\n', { visible: 80 }));
    await h.step('Select a word and press B, or Control and B, to make it bold.', async () => { await page.evaluate(() => { const t = document.getElementById('mdInput'), i = t.value.indexOf('four nights'); t.focus(); t.setSelectionRange(i, i + 11); }); await h.click('[data-md="bold"]'); });
    await h.step('Add a task list. Press Enter, and the next item starts by itself.', async () => { await page.evaluate(() => { const t = document.getElementById('mdInput'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }); await h.click('[data-md="task"]'); await page.keyboard.type('Passport', { delay: 40 }); await page.keyboard.press('Enter'); await page.keyboard.type('Sun cream', { delay: 40 }); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); });
    await h.step('Tables are one click. Tick off a task right in the preview.', async () => { await h.click('[data-md="table"]'); await h.click('#mdPreview input[type=checkbox]'); });
    await h.step('Copy text from Word, Google Docs or a web page and paste it here. Headings, lists, links and tables become Markdown. You can also open a Word file.', () => h.point('#mdConvertPaste'));
    await h.step('Your text is saved in this browser while you work. Download it as a Markdown file, or open More export.', () => h.point('#mdDownloadMd'));
    await h.step('Save it as a complete web page, copy it with formatting for an email or Word, or print it as a PDF.', async () => { await h.click('#mdMore'); await h.point('#mdDownloadHtml'); });
    await h.sampleDownload('#mdDownloadHtml', 'Web page made in this video');
  }
});

S('cipher-forge.html', {
  title: 'Cipher Forge', subtitle: 'Make and crack secret codes',
  intro: 'Welcome to Cipher Forge. Let us write a secret message that only your friend can read.',
  async run(h, page) {
    await h.step('Pick a secret code. We start with the shift code: every letter moves three places along the alphabet.', () => h.select('#cipher', 'caesar'));
    await h.step('Type your message. The secret version appears on the right as you type.', () => h.type('#input', 'Meet me at the tree house at four'));
    await h.step('Underneath you get instructions for decoding it by hand, with the alphabet key. Send them to your friend, so they can crack it with pen and paper.', () => h.scroll('#guide', 'center'));
    await h.step('There are eleven codes. In Pigpen, every letter becomes a little symbol.', async () => { await h.scroll('#codePanel'); await h.select('#cipher', 'pigpen'); });
    await h.step('Save it as a picture to send it, or share a link that opens ready to decode.', () => h.point('#pictureBtn'));
    await h.sampleDownload('#pictureBtn', 'Secret message made in this video');
    await h.step('To read a message, choose Decode and paste it. Don’t know the code? Press Crack it. It tries every code and shows the answer that reads most like real words.', async () => { await h.select('#cipher', 'caesar'); await h.click('[data-mode="decode"]'); await h.type('#input', 'Wkh wuhdvxuh lv xqghu wkh eulgjh'); await h.click('#crackBtn'); });
    await h.step('You can also read a coded note straight from a photo.', () => h.point('#codePanel label.btn'));
    await h.step('Last, hide a message inside a photo. It looks exactly the same, but your friend can reveal the message here, locked with a password if you like.', async () => { await h.scroll('#stegoPanel'); await h.upload('#hidePhoto', 'landscape.jpg'); await h.fill('#hidePass', 'tiger'); await h.point('#hideBtn'); });
  }
});

S('coloring-forge.html', {
  title: 'Coloring Forge', subtitle: 'Printable coloring pages and worksheets',
  intro: 'Welcome to Coloring Forge. It makes printable pages for children: coloring pages, tracing sheets, Chinese writing practice, paint by numbers and mazes, all collected into one book.',
  async run(h, page) {
    await h.step('Type your child’s name. It goes on the cover and on the tracing sheets.', () => h.type('#kidName', 'Emma'));
    await h.step('Start with a cover, and add it to the book.', async () => { await h.click('[data-tab="cover"]'); await h.click('#coverMake'); await h.click('#addBtn'); });
    await h.step('The picture library has more than three thousand ready coloring pictures, no AI needed. Search for a word, like dinosaur, and tap a picture.', async () => { await h.click('[data-tab="color"]'); await h.type('#libSearch', 'dinosaur'); await h.wait(500); await h.click('#libGrid button >> nth=0'); await h.click('#addBtn'); });
    await h.step('Want to colour right here? Press Colour it on the screen. A tap fills an area, and the crayon stays inside the lines.', async () => {
      await h.click('#paintBtn'); await page.waitForSelector('dialog[open] .cp-stage');
      // The painter is a full-screen dialog: the captions and the cursor of the video have to be inside it to be seen.
      await page.evaluate(() => document.querySelectorAll('[id^="__tv_"]').forEach(e => document.querySelector('dialog[open]').append(e)));
      const tap = async (fx, fy, to) => { const p = await page.evaluate(([a, b]) => { const r = document.querySelector('.cp-stage').getBoundingClientRect(), v = ColoringPaint.view(), s = ColoringPaint.size; return [r.x + v.x + s[0] * a * v.k, r.y + v.y + s[1] * b * v.k]; }, [fx, fy]); await page.evaluate(([x, y]) => { __tv.ring(null); __tv.cursor(x, y); }, p); await h.wait(450); await page.mouse.click(p[0], p[1]); await h.wait(250); };
      const spots = await page.evaluate(() => { const [W, H] = ColoringPaint.size, out = []; for (const [a, b] of [[.55, .54], [.35, .445], [.5, .25]]) { let x = Math.round(W * a), y = Math.round(H * b), n = 0; while (ColoringPaint.isWall(x, y) && n++ < 60) x += 3; out.push([x / W, y / H]); } return out; });
      const colours = page.locator('dialog[open] .cp-c[data-c]');
      for (let i = 0; i < spots.length; i++) { await colours.nth([5, 3, 8][i]).click(); await tap(spots[i][0], spots[i][1]); }
      await h.wait(900);
      await page.evaluate(() => document.querySelectorAll('[id^="__tv_"]').forEach(e => document.body.append(e))); await page.click('dialog[open] [data-act=done]'); await h.wait(500); await h.click('#addBtn');
    });
    await h.step('Or browse a group, such as vehicles or flags of the world. Flags come with a small colour guide in the corner.', async () => { await h.fill('#libSearch', 'japan'); await h.wait(500); await h.click('#libGrid button >> nth=0'); await h.click('#addBtn'); });
    await h.step('A coloring page can also be drawn by AI from a description, made from your own photo, or be a mandala.', async () => { await h.check('input[value="mandala"]'); await h.click('#colorMake'); await h.click('#addBtn'); });
    await h.step('Letter tracing: capital letters, small letters, numbers, your own words, or your child’s name.', async () => { await h.click('[data-tab="trace"]'); await h.select('#traceKind', 'name'); await h.click('#traceMake'); await h.click('#addBtn'); });
    await h.step('For Chinese, each character gets its pinyin and meaning, every stroke in the right order, grey copies to trace and empty boxes to practise.', async () => { await h.click('[data-tab="hanzi"]'); await h.select('#hanSet', 'han:animals'); await h.click('#hanMake'); });
    await h.skip('Loading the stroke order', () => page.waitForFunction(() => /ready/.test(document.getElementById('hanProgress').textContent), null, { timeout: 60000 }));
    await h.click('#addBtn');
    await h.step('Paint by numbers turns a photo into numbered areas. The colour key tells you how to mix every colour from red, yellow, blue, white and black.', async () => { await h.click('[data-tab="paint"]'); await h.upload('#paintPhoto', 'landscape.jpg'); await h.click('#paintMake'); });
    await h.skip('Finding the colours', () => page.waitForFunction(() => /areas to paint/.test(document.getElementById('paintProgress').textContent), null, { timeout: 60000 }));
    await h.step('Mazes come with a page that shows the answer.', async () => { await h.click('[data-tab="maze"]'); await h.click('#mazeMake'); await h.click('#addBtn'); });
    await h.step('Your book is down here. Put the pages in order, then download it as one PDF, or print it.', () => h.scroll('#bookPanel', 'center'));
    await h.sampleDownload('#pdfBtn', 'Coloring book made in this video');
  }
});

S('noise-forge.html', {
  title: 'Noise Forge', subtitle: 'White, pink and brown noise with rain and nature sounds',
  intro: 'Welcome to Noise Forge. Mix white, pink and brown noise with rain, waves and other calm sounds, and learn what each one does.',
  async run(h, page) {
    await h.step('Start with a ready-made mix. Deep sleep is brown noise with soft rain. Every sound is made live on your device.', () => h.click('#mix-0'));
    await h.step('Each sound has its own switch and volume slider. Add ocean waves to the mix.', async () => { await h.click('[data-tog="ocean"]'); await h.point('[data-vol="ocean"]'); });
    await h.step('There are seven colours of noise. White is a bright hiss, pink is softer like rain, and brown is a deep rumble.', () => h.point('#chNoise'));
    await h.step('Rain, thunder, wind, a stream, a campfire, birds, crickets, a fan and a heartbeat can all be mixed in. Some have a setting, like light or heavy rain.', async () => { await h.scroll('#chNature', 'center'); await h.point('[data-opt="rain"]'); });
    await h.step('The live spectrum shows your mix: low notes on the left, high notes on the right.', () => h.scroll('#scope', 'center'));
    await h.step('Set a sleep timer, and the sound fades out by itself.', async () => { await h.scroll('#mixerPanel'); await h.select('#timer', '30'); });
    await h.sampleShot('#mixerPanel', 'Noise mix made in this video');
    await h.step('Save your mix, copy a link to share it, or download it as a sound file that plays on any device.', async () => { await h.scroll('#savePanel'); await h.point('#dlBtn'); });
    await h.step('Below, every colour of noise is explained: what it sounds like, what it is good for, what it does in your brain and body, and how well that has been studied.', () => h.scroll('#explain'));
    await h.step('Finally, a quick guide to which sound to try, and how to use it safely, especially with babies.', () => h.scroll('#activate'));
  }
});

S('letter-forge.html', {
  title: 'Letter Forge', subtitle: 'Explain a confusing letter in plain words',
  intro: 'Welcome to Letter Forge. It explains a confusing letter in plain words: what it means, how urgent it is, and what to do next, with your personal details hidden first.',
  async run(h, page) {
    await h.step('Take a photo of the letter, open a PDF, or paste the text. The text is read on your device. Here we use an example: a council tax final notice.', async () => { await h.point('#drop'); await h.click('#exampleBtn'); });
    await h.step('Before anything goes to the AI, your name, address, account number, phone number and email are swapped for labels like NAME 1.', () => h.point('#found'));
    await h.step('You can see exactly what the AI will get. Your real details stay on this device.', async () => { await h.click('#hidePanel summary'); await h.scroll('#preview', 'center'); await h.point('#preview'); });
    await h.step('Choose the language for the explanation, how simple it should be, and where you live, so the advice fits your country.', async () => { await h.scroll('#askPanel'); await h.select('#outLang', 'English'); await h.type('#country', 'UK'); });
    await h.step('Press Explain this letter.', () => h.click('#explainBtn'));
    await h.skip('Skipping ahead while the AI reads the letter', () => page.waitForSelector('#outPanel:not(.hidden) .urg', { timeout: 120000 }));
    await h.step('First, how urgent it is. This one says act now, and why.', async () => { await h.scroll('#outPanel'); await h.point('#out .urg'); });
    await h.step('Then what the letter says, the dates and the money, with your real name and account number put back in.', () => h.point('#out .box:nth-of-type(2)'));
    await h.step('Next, what to do, step by step. Tick each step off as you do it. You also see what happens if you do nothing.', async () => { await h.scroll('#out .steps', 'center'); await h.click('#out .steps input'); });
    await h.step('Difficult words are explained, and it checks the letter for signs of a scam.', () => h.scroll('#out .scam-low, #out .scam-medium, #out .scam-high', 'center'));
    await h.step('Add the deadlines to your calendar with one click, or download the whole explanation.', () => h.point('#dlIcs'));
    await h.step('Ask your own question about the letter.', async () => { await h.scroll('#followPanel'); await h.type('#question', 'Can I pay the overdue amount in two parts?'); await h.click('#askBtn'); });
    await h.skip('Skipping ahead while the AI answers', () => page.waitForFunction(() => { const a = document.getElementById('answer'); return a && !a.querySelector('.busy') && a.textContent.length > 20; }, null, { timeout: 120000 }));
    await h.step('The answer comes in plain words.', () => h.point('#answer'));
    await h.step('Finally, it can write a polite reply for you, for example to ask to pay in instalments.', async () => { await h.scroll('#goal', 'center'); await h.select('#goal', 'Ask to pay in instalments'); await h.type('#notes', 'I can pay 50 pounds a month'); await h.click('#replyBtn'); });
    await h.skip('Skipping ahead while the AI writes the reply', () => page.waitForSelector('#copyReply:not(.hidden)', { timeout: 120000 }));
    await h.step('Check the reply, then copy it or download it and send it.', async () => { await h.scroll('#reply', 'center'); await h.point('#reply'); });
    await h.sampleDownload('#dlTxt', 'Letter explained in this video');
  }
});

S('afford-forge.html', {
  title: 'Afford Forge', subtitle: 'Can I afford it?',
  intro: 'Welcome to Afford Forge. Before you buy a car, have a baby, move, or quit your job, check whether you can afford it, using your own numbers.',
  async run(h, page) {
    let saved = 0;
    page.on('dialog', d => d.accept(++saved === 1 ? 'Car A: bigger loan' : 'Car B: cheaper, no deposit'));
    await h.step('Start with your money each month: take-home pay, costs and savings. Rough numbers are fine. Here we use the example.', async () => { await h.click('#exampleBtn'); await h.point('#moneyPanel'); });
    await h.step('Then pick what you are thinking about: a car, a baby, a move, a home, quitting your job, going part-time, or a big purchase.', async () => { await h.scroll('#decisionPanel'); await h.point('#presets'); });
    await h.step('The list fills with the costs people often forget, like insurance and repairs. Type in your own amounts, and how long each one lasts.', () => h.point('#items'));
    await h.step('Here is the answer. This car is tight: it is possible, but there is little room if something goes wrong.', async () => { await h.scroll('#resultPanel'); await h.point('#verdict'); });
    await h.step('You see what is left each month, how low your savings get, and how many months of essential costs they would cover.', () => h.point('#nums'));
    await h.step('It explains why, and what would make it work, like how much to save first and how long that takes.', () => h.scroll('#fix', 'center'));
    await h.step('The chart shows your savings for the next three years, with and without the change.', () => h.scroll('#chart', 'center'));
    await h.step('Now test bad luck. What if I lose my job for three months? With this car, the savings would run out.', async () => { await h.scroll('#resultPanel'); await h.check('#sJob'); await h.point('#verdict'); });
    await h.click('#sJob');
    await h.step('Save this option, then try a cheaper car with no deposit and a smaller loan, and save that too.', async () => { await h.click('#saveCmp'); await h.scroll('#decisionPanel'); await h.fill('.it[data-i="1"] input[data-k="amount"]', '140'); await h.fill('.it[data-i="0"] input[data-k="amount"]', '0'); await h.scroll('#resultPanel'); await h.click('#saveCmp'); });
    await h.step('Compare your options side by side. The cheaper car is affordable.', async () => { await h.scroll('#cmpPanel'); await h.point('#cmpTable'); });
    await h.sampleDownload('#csvBtn', 'Month-by-month plan from this video');
    await h.step('Download the plan month by month, or print it. Below you will find the rules of thumb it uses.', async () => { await h.scroll('#resultPanel'); await h.point('#csvBtn'); });
  }
});

S('visit-forge.html', {
  title: 'Visit Forge', subtitle: "Get ready for a doctor's appointment",
  intro: "Welcome to Visit Forge. Doctor's appointments are short. Visit Forge helps you say the important things first and remember your questions.",
  async run(h, page) {
    await h.step('Start with the one thing you most want help with. Here we use the example.', async () => { await h.click('#exampleBtn'); await h.point('#main'); });
    await h.step('Add what you are worried it might be, how it affects your daily life, and what you have tried.', () => h.point('#worry'));
    await h.step('Next, your symptoms: when each one started, how often, how bad from zero to ten, and what makes it better or worse.', async () => { await h.click('#tab-sym'); await h.point('#symList .card2'); });
    await h.step('Then your medicines and allergies, including things you buy without a prescription.', async () => { await h.click('#tab-med'); await h.point('#medList'); });
    await h.step('Write your questions, or add good ones from the list. Star the three that matter most, and they move to the top.', async () => { await h.click('#tab-q'); await h.click('#ideas button:nth-child(5)'); await h.point('#qList'); });
    await h.step('Visit Forge writes what to say first. Read it out at the start of the appointment. It takes about thirty seconds.', async () => { await h.scroll('#outPanel'); await h.point('#opening'); });
    await h.step('And here is your one-page summary to hand to the doctor, with your top questions marked.', () => h.scroll('#sheet', 'center'));
    await h.sampleDownload('#pdfBtn', 'Visit summary from this video');
    await h.step('Download it as a PDF, print it, or copy it into a message. There is no AI and no server, so it never leaves your device.', async () => { await h.scroll('#outPanel'); await h.point('#pdfBtn'); });
    await h.step('If something you write can be an emergency, like chest pain, a clear warning tells you not to wait for the appointment.', async () => { await h.click('#tab-why'); await h.scroll('#formPanel'); await h.fill('#impact', 'Missed 2 days of work. Some chest pain when I climb stairs'); await h.point('#urgent'); });
    await h.step('After the visit, write down what the doctor said, the plan, and what to watch for, while you still remember.', async () => { await h.fill('#impact', 'Missed 2 days of work and I wake up with it at 5 am'); await h.click('#tab-after'); await h.point('#said'); });
  }
});

S('cube-forge.html', {
  title: 'Cube Forge', subtitle: 'Learn to solve a twisty cube in 3D',
  intro: 'Welcome to Cube Forge. Choose how many layers your cube has, turn it in 3D, and learn to solve it one step at a time.',
  async run(h, page) {
    const speed = async v => page.$eval('#p_speed', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, String(v));
    const idle = () => page.evaluate(() => window.CubeForge.waitIdle());
    const drag = async (from, to) => {
      const at = p => page.evaluate(p => { const R = window.CubeForge.R3, v = new THREE.Vector3(...p).project(R.cam), r = R.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
      const a = await at(from), b = await at(to);
      await page.mouse.move(a[0], a[1], { steps: 8 }); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 12 }); await page.mouse.up(); await idle(); await h.wait(400);
    };
    await speed(7);
    await h.step('Start with the classic three by three. You can also pick a two by two, big cubes up to ten by ten, or a cuboid.', async () => { await h.point('#presets'); await h.click('#preset-c3'); });
    await h.step('Drag any sticker to turn its layer. Drag the background to look around the cube.', async () => { await h.scroll('#view3d', 'center'); await drag([2, 0, 3.01], [2, 2.4, 3.01]); await drag([0, 2, 3.01], [-2.4, 2, 3.01]); });
    await h.step('Or use the move buttons. Each letter is a side: R is the right side, U the top, F the front. A dash means the other way, and a two means half a turn.', async () => { await h.click('#pad button[data-f="R"][data-s="\'"]'); await h.click('#pad button[data-f="U"][data-s="\'"]'); });
    await h.step('Now press Scramble. The timer starts on your first turn, and stops when the cube is solved.', async () => { await h.click('#scrambleBtn'); await idle(); });
    await h.step('Press Solve my cube. You get the beginner method in steps: the white cross, the white corners, the middle layer, and then the yellow side.', async () => { await h.click('#solveBtn'); await h.wait(500); await h.point('#solveOut'); });
    await h.step('Every move is shown big on the cube, in plain words, and the layer that turns next is lit up. Press Next move to follow along with a real cube in your hands.', async () => { await h.scroll('#view3d', 'start'); await h.point('#cap'); await h.click('#nextBtn', { after: 700 }); await h.click('#nextBtn', { after: 700 }); });
    await h.step('Or press Play this step to watch a whole step, like the white cross.', async () => { await speed(9); await h.click('#stageBtn'); await page.waitForFunction(() => !window.CubeForge.S.playing, null, { timeout: 60000 }); });
    await h.step('Open Learn to study the method. Each step has the algorithm to remember and a Show me button.', async () => { await h.click('#tabLearn'); await h.scroll('#show3-ycross', 'center'); await h.point('#show3-ycross'); });
    await h.step('Show me scrambles a cube, does the earlier steps for you, and then plays this step slowly: here, the yellow cross.', async () => { await speed(6); await h.click('#show3-ycross'); await page.waitForFunction(() => !window.CubeForge.S.playing, null, { timeout: 60000 }); });
    await h.step('Choose how many layers the cube has with this slider. Here is a seven by seven.', async () => { await speed(9); await h.scroll('.side', 'start'); await h.point('#p_n'); await page.$eval('#p_n', e => { e.value = 7; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }); await h.click('#scrambleBtn'); await idle(); await h.point('#view3d'); });
    await h.step('Big cubes are solved by reduction: make the centres, pair the edges, then solve it like a three by three. The Learn tab shows the two parity algorithms too.', async () => { await h.click('#tabLearn'); await h.scroll('#show4-oll', 'center'); await h.point('#show4-oll'); });
    await h.step('Cuboids work too, like this three by three by two. Sides that are not square can only turn halfway.', async () => { await h.scroll('.side', 'start'); await h.click('#preset-domino'); await h.click('#scrambleBtn'); await idle(); await h.point('#pad'); });
    await h.step('To solve your own cube, open Flat view and paint. Pick a colour and tap the stickers to copy your cube, then press Solve these colours.', async () => { await h.click('#preset-c3'); await h.click('#scrambleBtn'); await idle(); await h.click('#tabNet'); await h.point('#palette'); await h.point('#netBox'); });
    await h.click('#tabSolve');
    await h.sampleDownload('#dlSolution', 'Step-by-step solution of the cube scrambled in this video');
    await h.step('Download the solution, a picture, or print a solving guide. Everything runs in your browser.', () => h.point('#dlSolution'));
  }
});

S('plane-forge.html', {
  title: 'Plane Forge', subtitle: 'Design an airplane and its engine',
  intro: 'Welcome to Plane Forge. Design an airplane, choose its engine, and find out how well it would fly.',
  async run(h, page) {
    const slide = async (sel, v) => { await h.point(sel); await page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, String(v)); await h.wait(600); };
    await h.step('Start from a plane: a trainer, a glider, a microlight, a bush plane, an aerobatic plane, an electric trainer, a turboprop or a business jet. Here we pick the four-seat trainer.', async () => { await h.point('#presets'); await h.click('#preset-trainer'); });
    await h.step('Press Take-off test. The plane rolls down the runway, lifts off at its take-off speed and climbs away.', async () => { await h.click('#runBtn'); await h.wait(19000); });
    await h.step('Below, the verdict and scores tell you how well it flies: take-off distance, climb, speed, range, stability and glide.', async () => { await h.scroll('#verdict', 'start'); await h.wait(600); await h.point('#scores'); });
    await h.step('You also get the stall speed, the climb rate, the ceiling, cruise speed, range with a reserve, and the landing distance.', () => h.point('#results'));
    await h.step('Now shape the wing. A longer wingspan lowers the drag, so it climbs and glides better.', async () => { await h.scroll('.side', 'start'); await slide('#p_span', 13.5); });
    await h.step('Change the engine. A turbo-normalised engine keeps its power in thin air, so the plane can fly higher, and a constant-speed propeller turns more of the power into thrust.', async () => { await h.select('#p_turbo', 'turbo'); await h.select('#p_prop', 'cs'); await h.click('#pinBtn'); });
    await h.step('The thrust and drag chart shows where the plane can fly: wherever the orange thrust is above the blue drag.', async () => { await h.scroll('.viewtabs', 'start'); await h.click('#tabPerf'); await h.wait(700); await h.point('#perfBox'); });
    await h.step('Climb and ceiling shows how the climb fades as the air gets thinner, up to the service ceiling.', async () => { await h.click('#tabClimb'); await h.wait(700); await h.point('#climbBox'); });
    await h.step('Stability compares the centre of gravity with the neutral point. Move the weight too far back and the plane becomes unstable.', async () => { await h.click('#tabStab'); await h.scroll('#p_cg', 'center'); await slide('#p_cg', 56); await h.scroll('.viewtabs', 'start'); await h.point('#stabBox'); });
    await h.step('The checks explain the problem in plain words. We move the weight forward again.', async () => { await h.scroll('#checks', 'center'); await h.point('#checks'); await h.scroll('#p_cg', 'center'); await slide('#p_cg', 34); });
    await h.step('A glider has no engine. It is all about the glide ratio and how slowly it sinks, so it can stay up in rising air.', async () => { await h.scroll('.side', 'start'); await h.click('#preset-glider'); await h.point('#tab3d'); await page.evaluate(() => document.getElementById('tab3d').click()); await h.wait(800); await h.scroll('#verdict', 'start'); await h.point('#verdict'); });
    await h.step('And a business jet with a swept wing cruises at nearly 900 kilometres an hour, high above the weather.', async () => { await h.scroll('.side', 'start'); await h.click('#preset-bizjet'); await h.click('#pinBtn'); await h.scroll('#verdict', 'start'); await h.point('#results'); });
    await h.step('Pin designs to compare them side by side.', async () => { await h.scroll('.viewtabs', 'start'); await h.click('#tabCompare'); await h.point('#compareBox'); });
    await h.click('#tabPerf');
    await h.sampleDownload('#dlSpec', 'Spec sheet of the business jet made in this video');
    await h.step('Download the spec sheet, the flight envelope, a picture or a 3D model. Everything is worked out in your browser.', () => h.point('#dlSpec'));
  }
});

S('motor-forge.html', {
  title: 'Motor Forge', subtitle: 'Design a car or motorcycle and build its engine',
  intro: 'Welcome to Motor Forge. Design a car or a motorcycle, build its engine, and find out how well it would work.',
  async run(h, page) {
    const slide = async (sel, v) => { await h.point(sel); await page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, String(v)); await h.wait(600); };
    await h.step('Pick a car or a motorcycle, then a starting vehicle: from a city hatchback to a supercar, a pickup or an electric car. Here we start with a family sedan.', async () => { await h.point('.modes'); await h.click('#preset-sedan'); });
    await h.step('Now build the engine. Choose petrol, diesel or electric, the number of cylinders and the layout. We give it eight cylinders in a V.', async () => { await h.select('#p_cyl', '8'); await h.select('#p_layout', 'v'); });
    await h.step('Add a turbocharger, and set the bore, stroke, compression and rev limit with the sliders.', async () => { await h.select('#p_induction', 'turbo'); await slide('#p_boost', 0.7); await slide('#p_redline', 7200); });
    await h.step('The Engine tab draws the torque and power your engine makes at every engine speed, with its size, power per litre and a drawing of the layout.', async () => { await h.scroll('.viewtabs', 'start'); await h.click('#tabEngine'); await h.wait(800); await h.point('#engineBox'); });
    await h.step('The Performance tab runs a full-throttle test: speed against time, with every gear change, wheelspin and air drag.', async () => { await h.click('#tabPerf'); await h.wait(800); await h.point('#perfBox'); });
    await h.step('Below, you get the verdict and scores: acceleration, top speed, cornering, braking and economy, then 0 to 100, the quarter mile, braking distance, fuel use and range.', async () => { await h.scroll('#verdict', 'start'); await h.wait(800); await h.point('#scores'); });
    await h.step('The checks explain problems in plain words. Over 400 horsepower through the front wheels makes them spin and pull the steering.', async () => { await h.scroll('#checks', 'center'); await h.point('#checks'); });
    await h.step('So we switch to all-wheel drive and sport tyres. Now the power gets to the road.', async () => { await h.scroll('.side', 'start'); await h.scroll('#p_drive', 'center'); await h.select('#p_drive', 'awd'); await h.select('#p_tyre', 'sport'); });
    await h.step('Back in 3D, press Run the 0 to 100 test to watch the speed, gear and revs, and tick See the engine to look inside.', async () => { await h.scroll('.viewtabs', 'start'); await h.click('#tab3d'); await h.click('#runBtn'); await h.wait(5200); await h.check('#xray'); await h.click('#cam34'); });
    await h.step('Pin the design to compare it with others later.', async () => { await h.check('#xray', false); await h.click('#pinBtn'); });
    await h.step('Now a motorcycle. The superbike is so quick that the front wheel lifts, so a wheelie limits its acceleration.', async () => { await h.scroll('.side', 'start'); await h.click('#modeBike'); await h.click('#preset-superbike'); await h.wait(700); });
    await h.step('Swap the engine for an electric motor, and you get its range and energy use instead of fuel.', async () => { await h.select('#p_fuel', 'electric'); await h.click('#pinBtn'); });
    await h.step('The Compare tab lists your pinned designs side by side.', async () => { await h.scroll('.viewtabs', 'start'); await h.click('#tabCompare'); await h.point('#compareBox'); });
    await h.click('#tabPerf');
    await h.sampleDownload('#dlSpec', 'Spec sheet of the electric superbike made in this video');
    await h.step('Download the spec sheet, the test run, a picture or a 3D model. Everything is worked out in your browser.', () => h.point('#dlSpec'));
  }
});

S('puzzle-forge.html', {
  title: 'Puzzle Forge', subtitle: 'Word scramble, sudoku and crosswords in nine languages',
  intro: 'Welcome to Puzzle Forge. Play a word scramble, a sudoku or a crossword in nine languages, or make a crossword from your own words.',
  async run(h, page) {
    // Tap the scramble's tiles in the right order.
    const solveScramble = async () => {
      const order = await page.evaluate(() => { const s = window.PuzzleForge.state().sc, used = new Set(); return s.ans.map(ch => { const i = s.tiles.findIndex((t, k) => !used.has(k) && !t.used && t.ch === ch); used.add(i); return i; }); });
      for (const i of order) await h.click('#scTiles .tile[data-i="' + i + '"]', { after: 250 });
    };
    await h.step('Pick a puzzle at the top: word scramble, sudoku or crossword. Then choose the language. There are nine, from English and Spanish to Arabic, Chinese and Swahili.', () => h.point('#lang'));
    await h.step('In the word scramble, read the clue, then tap the letters in the right order. You can also type them.', () => h.point('#scClue'));
    await h.step('Right! Each answer adds to your score and your streak, and you hear the word spoken.', solveScramble);
    await h.step('Now the same game in Spanish. Tick Show the English meaning if you are learning the language.', async () => { await h.select('#lang', 'es'); await h.check('#showEn'); await h.point('#scMeaning'); });
    await h.step('Stuck? A hint puts the next letter in place, and Show answer reveals the whole word.', async () => { await h.click('#scHint'); await h.click('#scHint'); });
    await h.step('Next, sudoku. Choose the size: four by four or six by six for children, or nine by nine from easy to expert. Every puzzle is new and has exactly one answer.', async () => { await h.scroll('#tabs', 'center'); await h.click('#tab-sudoku'); await h.point('#sdSize'); });
    await h.step('Tap a square, then a number. Squares that break the rules turn red.', async () => {
      const i = await page.evaluate(() => { const s = window.PuzzleForge.state().sd; return s.cells.findIndex(c => !c.given); });
      await h.click('#sd .c[data-i="' + i + '"]');
      const v = await page.evaluate(i => window.PuzzleForge.state().sd.solution[i], i);
      await h.click('#pad button[data-v="' + v + '"]');
    });
    await h.step('Use notes to pencil in the numbers that could go in a square, undo a move, or ask for a hint. Your game is saved on this device.', async () => { await h.click('#sdNotes'); await h.point('#sdHint'); await h.click('#sdNotes'); });
    await h.step('Switch the symbols to Arabic or Chinese numerals, or to letters.', () => h.select('#sdSym', 'arabic'));
    await h.step('Now the crossword. A new one is made every time from the words of your language.', async () => { await h.scroll('#tabs', 'center'); await h.click('#tab-crossword'); await h.select('#lang', 'en'); await h.point('#cw'); });
    await h.step('Tap a clue or a square, then type. Tap the same square again to switch between across and down.', async () => {
      const w = await page.evaluate(() => { const c = window.PuzzleForge.state().cw; return { key: c.placed[0].cells[0], word: c.placed[0].L.join('').toLowerCase() }; });
      await h.click('#clues li[data-w="0"]');
      await page.keyboard.type(w.word, { delay: 120 });
    });
    await h.step('Check marks wrong letters in red, and you can show one letter, a word or the whole answer.', () => h.click('#cwLetter'));
    await h.step('You can also make a crossword from your own words, like a spelling list or a class topic. Type one word and its clue per line.', async () => { await h.scroll('#tabs', 'center'); await h.click('#tab-words'); await h.click('#wExample'); await h.point('#wordsIn'); });
    await h.step('Press Make a crossword.', async () => { await h.click('#wCross'); await h.point('#cw'); });
    await h.sampleShot('#cwPrint', 'Crossword made from a word list in this video');
    await h.step('Print it to solve on paper, or copy a link to share your words with a class. There is no AI and no server, so everything stays on your device.', () => h.point('#cwPrintBtn'));
  }
});

S('dictionary-forge.html', {
  title: 'Dictionary Forge', subtitle: 'Look up words in nine languages',
  intro: 'Welcome to Dictionary Forge. Look up a word in nine languages and get it explained simply, in your own language.',
  async run(h, page) {
    await h.step('Type a word. Here we look up the Spanish word mariposa.', () => h.type('#q', 'mariposa'));
    await h.step('Choose the language the word is in, and the language you want it explained in.', async () => { await h.select('#from', 'es'); await h.select('#to', 'en'); });
    await h.step('Press Look it up.', () => h.click('#go'));
    await h.skip('Writing the explanation', () => page.waitForSelector('#aiOut .meaning, #aiOut .warn', { timeout: 90000 }));
    await h.step('You get a simple explanation, how to say it, its forms, and example sentences with translations. Press Listen to hear it.', () => h.point('#aiOut .meaning'));
    await h.step('Below are the dictionary meanings from Wiktionary, the free dictionary, and the same word in the eight other languages.', async () => { await h.scroll('#wikiOut', 'center'); await h.point('#wikiOut .box'); });
    await h.step('Tap a translation to look it up in that language. Here is the Swahili word.', async () => { await h.scroll('#aiOut .tr', 'center'); await h.click('#aiOut .tr button[data-l="sw"]'); });
    await h.skip('Writing the explanation', () => page.waitForSelector('#aiOut .meaning, #aiOut .warn', { timeout: 90000 }));
    await h.step('Now let us have it explained in Arabic instead. Any of the nine languages works.', async () => { await h.scroll('#form', 'center'); await h.select('#to', 'ar'); });
    await h.skip('Writing the explanation', () => page.waitForSelector('#aiOut .meaning, #aiOut .warn', { timeout: 90000 }));
    await h.step('Press Save to keep a word in your list.', async () => { await h.point('#aiOut .meaning'); await h.click('#saveBtn'); });
    await h.step('Save a few more words. Here we add the German word for butterfly.', async () => {
      await h.select('#to', 'en'); await h.select('#from', 'de'); await h.type('#q', 'Schmetterling'); await h.click('#go');
    });
    await h.skip('Writing the explanation', () => page.waitForSelector('#aiOut .meaning, #aiOut .warn', { timeout: 90000 }));
    await h.click('#saveBtn');
    await h.step('Your words are listed with a short meaning. Download them as a spreadsheet.', async () => { await h.scroll('#minePanel', 'center'); await h.point('#mineTable'); });
    await h.sampleDownload('#csvBtn', 'Word list saved in this video');
    await h.step('Or press Make a crossword, and Puzzle Forge turns your words into a crossword or a word scramble to help you remember them.', () => h.point('#toCross'));
  }
});

S('grow-forge.html', {
  title: 'Grow Forge', subtitle: 'Learn to grow food and plants at home or in nature',
  intro: 'Welcome to Grow Forge. Learn how to grow tomatoes, vegetables, fruit, herbs, flowers, houseplants, mushrooms and trees, at home or in nature, with equipment or without.',
  async run(h, page) {
    await h.step('Search for any plant at the top. Let’s type tomato.', () => h.type('#search', 'tomato'));
    await h.step('Or browse the list. Filter by group, by where you grow, indoors, in pots, in a garden or in nature, and by how easy it is.', async () => { await page.fill('#search', ''); await page.dispatchEvent('#search', 'input'); await h.point('#cats'); });
    await h.step('Open a plant to see its guide. Here are the quick facts: light, water, temperature, soil, spacing, and how long until it sprouts and is ready.', async () => { await h.click('#list [data-id="tomato"]'); await h.point('#plant .facts'); });
    await h.step('Choose your climate. The calendar shows when to sow indoors, plant outside and harvest, and moves six months for the southern hemisphere.', async () => { await h.select('#climate', 'south'); await h.point('#plant .cal'); });
    await h.step('How to grow gives you every step, from seed to harvest.', () => h.scroll('#stepsList', 'center'));
    await h.step('Equipment or none compares the two ways: grow lights, greenhouses and drip watering, or a sunny windowsill, recycled pots, compost and rain water.', async () => { await h.click('#tab-gear'); await h.point('#plant .cols'); });
    await h.step('Care and problems shows how to manage the plant, what goes wrong, and how to fix it, plus which plants to grow next to it.', () => h.click('#tab-care'));
    await h.step('Harvest and nature tells you when to pick and how to store it, and how the plant grows in the wild.', () => h.click('#tab-harvest'));
    await h.step('Press Add to my garden to track it.', async () => { await h.scroll('#addBtn', 'center'); await h.click('#addBtn'); });
    await h.step('Not sure what to grow? The plant finder recommends plants for your space, your light, your goal and your time.', async () => { await h.scroll('#finderPanel'); await h.select('#fWhere', 'indoor'); await h.click('#findBtn'); });
    await h.wait(1200);
    await h.step('My garden shows when each plant should sprout and be ready to pick. Download your grow plan with all the steps as a checklist.', async () => { await h.scroll('#gardenPanel'); await h.point('#garden'); });
    await h.sampleDownload('#dlPlan', 'Grow plan made in this video');
    await h.step('And at the bottom, every way to grow with equipment and without, side by side.', () => h.scroll('#methodsPanel'));
    await h.wait(1200);
  }
});

S('typing-test.html', {
  title: 'Typing Forge', subtitle: 'Typing test and the skills tests employers set',
  intro: 'Welcome to Typing Forge. Test your typing speed, get a certificate, and practise the tests employers use: 10-key, data entry, transcription, clerical checking and proofreading.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('typingForge.results'); } catch (e) {} });
    await h.step('Choose how long the test lasts, and what to type: common words, paragraphs, business emails, numbers and symbols, or your own text.', async () => { await h.select('#tDur', '30'); await h.point('#tText'); });
    const target = await page.evaluate(() => window.__typingForge.tt.st.target);
    await h.step('Type the text in the box. The timer starts with your first key, and mistakes turn red.', async () => { await h.point('#tInput'); await page.click('#tInput'); await page.keyboard.type(target.slice(0, 45), { delay: 150 }); });
    await h.skip('Typing for 30 seconds', async () => { await page.keyboard.type(target.slice(45, 150), { delay: 190 }); await page.waitForSelector('#tResult .result-card', { timeout: 60000 }); });
    await h.step('Your result: net words per minute, which is what employers use, plus accuracy, keystrokes per hour and what that speed is good enough for.', () => h.point('#tResult .result-card'));
    await h.step('Next, the 10-key test, for accounting, payroll and banking jobs. Type each number on the number pad and press Enter. It is scored in keystrokes per hour.', async () => {
      await h.click('.tab[data-tab=tenkey]'); await h.click('#kStart');
      for (let i = 0; i < 4; i++) { const src = await page.evaluate(i => window.__typingForge.K.rows[i].src, i); await page.keyboard.type(src, { delay: 120 }); await page.keyboard.press('Enter'); }
    });
    await h.step('The data entry test gives you customer records to copy into a form, exactly as written, using Tab and Enter, like the Prove It tests.', async () => {
      await h.click('.tab[data-tab=dataentry]'); await h.click('#dStart');
      const rec = await page.evaluate(() => window.__typingForge.D.rec);
      await page.keyboard.type(rec.name, { delay: 90 }); await page.keyboard.press('Tab'); await page.keyboard.type(rec.address, { delay: 90 });
    });
    await h.step('Transcription plays a recording, such as a medical note, a legal letter or an emergency call. Type what you hear, and every missed word is shown.', async () => { await h.click('.tab[data-tab=audio]'); await h.select('#aKind', 'medical'); });
    await h.step('Clerical checking: are the two lines exactly the same? Press S or D as fast as you can. Wrong answers cost a point.', async () => {
      await h.click('.tab[data-tab=clerical]'); await h.click('#cStart');
      for (let i = 0; i < 5; i++) { const same = await page.evaluate(() => { const C = window.__typingForge.C; return C.items[C.i].same; }); await page.keyboard.press(same ? 's' : 'd'); await h.wait(500); }
    });
    await h.step('Proofreading: click every word with a mistake, then check your answers.', async () => {
      await h.click('.tab[data-tab=proof]');
      const errs = await page.evaluate(() => window.__typingForge.proof.toks.map((t, k) => t.err ? k : -1).filter(k => k >= 0).slice(0, 4));
      for (const k of errs) await h.click('#pBox [data-k="' + k + '"]', { after: 250 });
      await h.click('#pCheck');
    });
    await h.step('Learn to type teaches touch typing row by row, with a colour for each finger, and then drills your weakest keys.', async () => { await h.click('.tab[data-tab=learn]'); await h.point('#kb'); });
    await h.step('Job requirements shows the speed and accuracy common jobs ask for, and ticks the ones your best results already meet.', async () => { await h.click('.tab[data-tab=jobs]'); await h.point('#jobTable'); });
    await h.step('Finally, type your name and download a certificate of your result to attach to a job application.', async () => { await h.type('#certName', 'Amina Otieno'); await h.select('#certWhich', 'last-typing'); });
    await h.sampleDownload('#certBtn', 'Typing certificate made in this video');
    await h.wait(800);
  }
});

S('passport-photo.html', {
  title: 'Passport Photo Forge', subtitle: 'Free passport, visa and ID photos',
  intro: 'Welcome to Passport Photo Forge. Make passport, visa and ID photos for your country, and print them cheaply on one 4 by 6 sheet. Your photo never leaves your device.',
  async run(h, page) {
    await h.step('First, choose your country and document. Here, a United States passport, 2 by 2 inches. The rules for that photo appear underneath.', async () => { await h.select('#preset', 'us'); await h.point('#spec'); });
    await h.step('Then add a photo, or use the camera. Stand in front of a plain, light wall, with even light on your face.', () => h.upload('#file', 'passport-portrait.png'));
    await h.skip('Finding the face', () => page.waitForFunction(() => { const s = document.querySelector('#status').textContent; return s && !/Opening|Finding/.test(s); }, null, { timeout: 90000 }));
    await h.step('The face is found on your device, and the photo is sized and centred to the rules. The red lines show where the top of the head must be, the green line is the chin, and the blue band is where the eyes go.', () => h.point('#frame'));
    await h.step('The checks tell you what is right and what still needs fixing: head height, eye height, centring, tilt, sharpness and background.', () => h.point('#checks'));
    await h.step('If needed, drag the photo, change its size or tilt, or place the head by hand: click the top of the hair, then the chin.', async () => { await h.point('#zoom'); await page.fill('#zoom', '104'); await page.dispatchEvent('#zoom', 'input'); await h.wait(400); await page.fill('#zoom', '100'); await page.dispatchEvent('#zoom', 'input'); });
    await h.step('Background not plain enough? Choose Make it plain. An AI model runs on your device and puts you on white, off-white or light grey.', () => h.select('#bgMode', 'ai'));
    await h.skip('Making the background plain', () => page.waitForFunction(() => /Plain background|could not run/.test(document.querySelector('#status').textContent), null, { timeout: 180000 }));
    await h.step('Download the 4 by 6 inch sheet and order it as a normal photo print at a pharmacy or photo kiosk. Six passport photos for the price of one print.', () => h.scroll('#downloads', 'center'));
    await h.sampleDownload('#dlSheet', 'Passport photo sheet made in this video');
    await h.step('There is also a single photo, an A4 sheet for your own printer, and a digital photo under the size limit for online forms.', () => h.point('#dlDigital'));
    await h.wait(800);
  }
});

S('theory-forge.html', {
  title: 'Theory Forge', subtitle: 'Learn music theory and use it on a real instrument',
  intro: 'Welcome to Theory Forge. Learn music theory one short lesson at a time, hear every idea, and use it straight away on piano, guitar, bass, ukulele, mandolin or violin.',
  async run(h, page) {
    await h.step('At the top is an instrument you can play. Click the keys, tap them, or use your computer keyboard. Every lesson, scale and song lights up its notes here.', () => h.point('#instView'));
    await h.step('The lessons follow a path in four levels, from the musical alphabet to writing your own song. Each one takes about five minutes.', () => h.point('#path'));
    await h.step('Press a play button in a lesson to hear the idea. Here, the notes C to C, from the C major scale.', () => h.click('#lesson .try'));
    await h.wait(1500);
    await h.step('Every lesson ends with a box on how to use it in real life, and a short quiz. Pass it to tick the lesson off.', () => h.scroll('#lesson .real', 'center'));
    await h.step('Now pick your instrument. Let’s choose guitar.', async () => { await h.scroll('#app'); await h.select('#inst', 'guitar'); });
    await h.step('In Scales and chords, choose a root note and a scale. This is the A minor pentatonic, the scale most rock and blues solos use, shown on the whole neck.', async () => { await h.click('#tab-explore'); await h.click('#roots [data-r="A"]'); await h.select('#scaleSel', 'minpent'); });
    await h.step('Press Play to hear it, with each note lit on the staff and on the fretboard.', () => h.click('#scalePlay'));
    await h.wait(2500);
    await h.step('Switch to C major and you get the seven chords that belong to the key, with their Roman numerals, and a circle of fifths to explore every key.', async () => { await h.click('#roots [data-r="C"]'); await h.select('#scaleSel', 'major'); await h.click('#dia button[data-sym="G"]'); });
    await h.step('Chords shows the shapes for guitar, ukulele and mandolin. Click a shape to hear it.', async () => { await h.click('[data-view="chord"]'); await h.click('#chordBoxes figure'); });
    await h.step('Progressions and jam loops famous chord progressions in any key. Play along, and improvise with the lit notes.', async () => { await h.click('[data-view="prog"]'); await h.click('#jamPlay'); });
    await h.wait(3500);
    await h.click('#jamPlay');
    await h.step('Songs are traditional tunes, each teaching a piece of theory. Let’s open Amazing Grace.', async () => { await h.click('#tab-songs'); await h.click('#songGrid [data-s="amazing"]'); });
    await h.step('You see the sheet music and the tab together, with the chords and their Roman numerals above.', () => h.point('#songScore'));
    await h.step('Press Play. The note you are on lights up on the music and on the guitar.', () => h.click('#songPlay'));
    await h.wait(4000);
    await h.click('#songPlay');
    await h.step('Press Practice, and the song waits for you to play each note: on the screen, a keyboard, or your real instrument through the microphone.', () => h.click('#songPractice'));
    await h.step('You can also slow it down, transpose it to another key, and download the tab.', () => h.point('#songTab'));
    await h.sampleDownload('#songTab', 'Guitar tab of Amazing Grace made in this video');
    await h.step('Finally, ear training. Hear an interval, a chord or a scale and name it. The questions you miss come back more often, so a few minutes a day goes a long way.', async () => { await h.click('#tab-ear'); await h.click('#earPlay'); });
    await h.wait(1500);
    await h.click('#earAns button[data-k="7"]');
    await h.wait(1200);
  }
});

S('tune-forge.html', {
  title: 'Tune Forge', subtitle: 'Tuner, metronome and sound level meter for musicians',
  intro: 'Welcome to Tune Forge. Tune your guitar or any instrument, practise with a metronome, and find out when your playing gets too loud for your ears.',
  async run(h, page) {
    await h.step('Pick your instrument and tuning: guitar, bass, ukulele, violin, cello, mandolin, banjo, or chromatic for any instrument or voice.', () => h.point('#inst'));
    await h.step('Press Start microphone and play one string. Here we use the demo sound, a guitar string being tuned up, so no microphone is needed.', () => h.click('#demoBtn'));
    await h.step('The tuner finds the string by itself. The needle on the left means the string is too low, so tighten it until the needle reaches the green middle.', () => h.point('#gauge'));
    await h.wait(2500);
    await h.step('Now it says In tune. Press any string button to hear its note, or to tune only that string.', () => h.point('#strings'));
    await h.step('The line below shows the pitch over time, so you can see how steady your note is.', () => h.scroll('#tHist', 'center'));
    await h.sampleShot('#app', 'Tuner screen from this video');
    await h.click('#demoBtn');
    await h.step('Next, the metronome. Set the tempo with the buttons or the slider, or tap it in.', async () => { await h.scroll('#app'); await h.click('#tab-metro'); await h.click('[data-nudge="-5"]'); await h.click('[data-nudge="-5"]'); });
    await h.step('Press Start. The first beat is accented, and you can press any beat to change its accent or silence it.', () => h.click('#metroBtn'));
    await h.wait(1500);
    await h.step('Choose odd time signatures and triplets or swing. The speed trainer adds a few beats per minute every few bars, and the gap trainer goes silent to test your timing.', () => h.point('#trOn'));
    await h.click('#metroBtn');
    await h.step('The sound level meter shows how loud it is in decibels, like a real meter, and how long your ears are safe at that level each day.', async () => { await h.scroll('#app'); await h.click('#tab-level'); await h.click('#demoBtn'); await h.point('#dbNow'); });
    await h.wait(1500);
    await h.step('Set your own limit. When the sound goes above it, a clear warning appears, and the noise dose adds up your exposure over the day.', async () => { await h.select('#alarm', '70'); await h.point('#lvlWarn'); });
    await h.step('For recording, the input meter warns you when the level is so high that it clips and distorts. You can also calibrate the meter and download a log.', () => h.point('#clipLamp'));
    await h.click('#demoBtn');
    await h.step('Finally, play a reference note to tune by ear, or hold a drone to practise scales in tune.', async () => { await h.scroll('#app'); await h.click('#tab-tones'); await h.click('[data-t="9"]'); await h.click('#droneBtn'); });
    await h.wait(1500);
    await h.click('#droneBtn');
    await h.step('Below the tools you will find tips for tuning, a table of how loud is too loud, and how to practise with a metronome.', () => h.scroll('#guideLoud'));
  }
});

S('go-forge.html', {
  title: 'Go Forge', subtitle: 'Learn Go and play with a coach',
  intro: 'Welcome to Go Forge. Learn the game of Go step by step, then play the computer with a coach at your side.',
  async run(h, page) {
    const idle = () => page.waitForFunction(() => window.__goForge && !window.__goForge.busy, null, { timeout: 60000 });
    // Taps a board point such as "E5" with the visible pointer.
    const tap = async (sel, name) => {
      await page.locator(sel).evaluate(e => e.scrollIntoView({ behavior: 'smooth', block: 'center' })); await h.wait(500);
      const [x, y] = await page.evaluate(([sel, name]) => {
        const svg = document.querySelector(sel), vb = svg.viewBox.baseVal, r = svg.getBoundingClientRect(), n = Math.round(vb.width - 1.2);
        const bx = 'ABCDEFGHJKLMNOPQRST'.indexOf(name[0]), by = n - parseInt(name.slice(1), 10);
        return [r.left + (bx - vb.x) / vb.width * r.width, r.top + (by - vb.y) / vb.height * r.height];
      }, [sel, name]);
      await page.evaluate(([x, y]) => window.__tv.cursor(x, y), [x, y]);
      await page.mouse.move(x, y, { steps: 8 }); await h.wait(350);
      await page.evaluate(([x, y]) => window.__tv.click(x, y), [x, y]);
      await page.mouse.click(x, y); await h.wait(500);
    };
    await h.step('Twelve short lessons teach the rules, each with puzzles on a real board.', () => h.point('#lessonList'));
    await h.step('In the lesson on liberties, the white stone has one liberty left. Take it, and the stone is captured.', async () => { await h.click('[data-l="1"]'); await tap('#lessonBoard', 'D3'); });
    await h.step('Every answer is explained. Hint and Show the answer help when you are stuck.', () => h.point('#exMsg'));
    await h.step('Later lessons cover atari, ko, two eyes, ladders, counting and the opening.', async () => { await h.click('[data-l="8"]'); await h.point('#lessonBoard'); });
    await h.step('Then play the computer. Choose a board size, your colour and one of six levels, and start a new game.', async () => { await h.click('[data-tab="play"]'); await h.select('#gLevel', '2'); await h.click('#newGame'); });
    await h.step('Tap a point to play. The computer answers straight away.', async () => { await tap('#playBoard', 'E5'); await idle(); await tap('#playBoard', 'C3'); await idle(); });
    await h.step('Not sure what to play? Press Advice for my next move. The coach marks its best idea, explains why, and shows other good moves.', async () => { await h.click('#adviceBtn'); await idle(); await h.point('#coach'); });
    await h.step('Now we play a weak move on the edge, and press Feedback on my last move.', async () => { await tap('#playBoard', 'B1'); await idle(); await h.click('#feedbackBtn'); await idle(); });
    await h.step('The move is rated from best move to blunder, with the reason, and the star shows the better move.', () => h.point('#coach'));
    await h.sampleShot('#playBoard', 'Coach feedback shown in this video');
    await h.step('Who is ahead shows whose area each point will probably be. The coach can also warn you before a big mistake and mark stones in atari.', async () => { await h.click('#navLast'); await h.click('#aheadBtn'); await idle(); await h.point('#optWarn'); });
    await h.step('After the game, review it: a graph of your win chance and your biggest mistakes. Games download as SGF files for any Go program.', () => h.point('#sgfBtn'));
    await h.step('The rules on one page, ten tips for beginners and the words Go players use are one tap away.', () => h.click('[data-tab="guide"]'));
  }
});

S('chess-forge.html', {
  title: 'Chess Forge', subtitle: 'Learn chess and play with a coach',
  intro: 'Welcome to Chess Forge. Learn chess from the very first move, then play the computer with a coach at your side.',
  async run(h, page) {
    const idle = () => page.waitForFunction(() => !/Thinking|Checking/.test(document.getElementById('turnInfo').textContent) && !document.querySelector('#engineProgress .mp-bar'), null, { timeout: 90000 });
    const tap = async (sel, sq) => {
      await page.locator(sel).evaluate(e => e.scrollIntoView({ behavior: 'smooth', block: 'center' })); await h.wait(500);
      const [x, y] = await page.evaluate(([sel, sq]) => { const r = document.querySelector(sel).getBoundingClientRect(), flip = window.ChessForge.game && window.ChessForge.game.flip && sel === '#playBoard'; const f = 'abcdefgh'.indexOf(sq[0]), k = +sq[1] - 1; const cx = flip ? 7 - f : f, cy = flip ? k : 7 - k; return [r.left + (cx + 0.5) * r.width / 8, r.top + (cy + 0.5) * r.height / 8]; }, [sel, sq]);
      await page.evaluate(([x, y]) => window.__tv.cursor(x, y), [x, y]); await page.mouse.move(x, y, { steps: 8 }); await h.wait(300);
      await page.evaluate(([x, y]) => window.__tv.click(x, y), [x, y]); await page.mouse.click(x, y); await h.wait(450);
    };
    await h.step('Thirteen short lessons teach how every piece moves, then check, checkmate, castling, en passant and a first tactic.', () => h.point('#lessonList'));
    await h.step('Each lesson has exercises on a real board. Tap the rook, then the pawn, to capture it.', async () => { await tap('#lessonBoard', 'a1'); await tap('#lessonBoard', 'a6'); });
    await h.step('Hint and Show the answer help when you are stuck.', () => h.point('#exMsg'));
    await h.step('The Puzzles tab has checkmate-in-one puzzles, from the back-rank mate to the smothered mate.', async () => { await h.click('[data-tab="puzzles"]'); await h.click('#pzGrid button:nth-child(3)'); await tap('#puzzleBoard', 'h6'); await tap('#puzzleBoard', 'f7'); });
    await h.step('Then play the computer. Choose your colour and one of eight levels, and start a new game.', async () => { await h.click('[data-tab="play"]'); await h.select('#gLevel', '2'); await h.select('#gColor', 'w'); await h.click('#newGame'); });
    await h.step('Tap a piece, and the dots show where it can go. The computer answers straight away.', async () => { await tap('#playBoard', 'e2'); await tap('#playBoard', 'e4'); await idle(); });
    await h.step('Not sure what to play? Press Advice for my next move. The coach draws the best move as a green arrow and explains why.', async () => { await h.click('#adviceBtn'); await idle(); await h.point('#coach'); });
    await h.skip('Skipping ahead while the coach thinks', async () => { await tap('#playBoard', 'g1'); await tap('#playBoard', 'f3'); await idle(); });
    await h.step('Press Feedback on my last move to see how good it was, from best move to blunder, and what would have been better.', async () => { await h.click('#feedbackBtn'); await idle(); await h.point('#coach'); });
    await h.sampleShot('#playBoard', 'Coach feedback shown in this video');
    await h.step('The coach can also warn you before you lose a piece. At the end, review your whole game: your biggest mistakes become puzzles. Games download as PGN files.', async () => { await h.point('#optWarn'); await h.point('#pgnBtn'); });
    await h.sampleDownload('#pgnBtn', 'Game played in this video');
    await h.step('The rules on one page, what the pieces are worth and ten tips for beginners are one tap away.', () => h.click('[data-tab="guide"]'));
  }
});

S('build-forge.html', {
  title: 'Build Forge', subtitle: '100 puzzles that teach how things work',
  intro: 'Welcome to Build Forge. Build a toilet, an air conditioner, a house or a heart, and learn how it works.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('buildForge'); } catch (e) {} window.BuildForge.open('toilet'); });
    await h.step('There are 100 machines in ten themes: home water, electricity, building a house, heating and cooling, kitchen, vehicles, simple machines, city systems, electronics, and nature and the body.', async () => { await h.point('#themes'); await h.click('#levels button[data-p="toilet"]'); });
    await h.step('Each puzzle starts by explaining how the machine works. It tells you, in order, what every part does.', () => h.point('#learnCard'));
    const place = async (part, node) => { await h.click('#tray button[data-part="' + part + '"]'); await h.click('#board [data-node="' + node + '"]'); };
    await h.step('Tap a part in the tray, then tap the empty spot where it belongs. The fill valve lets water into the cistern.', () => place('Fill valve', 'fill'));
    await h.step('The float rides on the water, the flush valve lets it rush into the bowl, and the U-bend goes under the floor. Some parts in the tray belong to other machines.', async () => { await place('Float', 'float'); await place('Flush valve', 'flush'); await place('U-bend', 'trap'); });
    await h.step('Now connect them. Pick a water pipe, then tap one part after another.', async () => { await h.click('#tray button[data-kind="water"]'); for (const n of ['main', 'fill', 'tank', 'float']) await h.click('#board [data-node="' + n + '"]'); });
    await h.step('Press Turn on. The water flows step by step, and it stops where something is missing: nothing tells the fill valve to shut.', async () => { await h.click('#runBtn'); await page.waitForFunction(() => /Not working/.test(document.getElementById('infoCard').textContent), null, { timeout: 15000 }); await h.point('#infoCard'); });
    await h.step('Connect the rest the same way: the float arm, the flush, and a drain pipe to the sewer.', async () => { await page.evaluate(() => window.BuildForge.solveNow()); await h.point('#board'); });
    await h.step('Turn it on again. Now every part explains its job as the water flows. Get it right the first time for three stars.', async () => { await h.click('#runBtn'); await page.waitForFunction(() => /It works/.test(document.getElementById('infoCard').textContent), null, { timeout: 15000 }); await h.point('#infoCard'); });
    await h.sampleShot('#board', 'Toilet built in this video');
    await h.step('Stuck? Hint fixes one thing at a time. Download a picture of your machine, then go on to the next one.', async () => { await h.point('#hintBtn'); await h.point('#pngBtn'); await h.point('#goNext'); });
  }
});

S('circuit-forge.html', {
  title: 'Circuit Forge', subtitle: 'Build circuits and watch the current flow',
  intro: 'Welcome to Circuit Forge. Build electric circuits and see how electricity really works.',
  async run(h, page) {
    await page.evaluate(() => window.CircuitForge.loadParts([]));
    const dot = async (x, y) => {
      const [px, py] = await page.evaluate(([x, y]) => { const r = document.getElementById('board').getBoundingClientRect(); return [r.left + (x + 0.6) / 13.2 * r.width, r.top + (y + 0.6) / 9.2 * r.height]; }, [x, y]);
      await page.evaluate(([x, y]) => window.__tv.cursor(x, y), [px, py]); await page.mouse.move(px, py, { steps: 8 }); await h.wait(250);
      await page.evaluate(([x, y]) => window.__tv.click(x, y), [px, py]); await page.mouse.click(px, py); await h.wait(350);
    };
    await h.step('Pick a part, then tap two dots to place it between them. A battery first — the first dot is its plus end.', async () => { await h.click('[data-t="battery"]'); await h.scroll('#board', 'start'); await dot(2, 1); await dot(2, 4); });
    await h.step('Now a bulb.', async () => { await h.click('[data-t="bulb"]'); await h.scroll('#board', 'start'); await dot(7, 1); await dot(7, 4); });
    await h.step('Join them with wires into a closed loop. The bulb lights up and the dots show the current flowing.', async () => { await h.click('[data-t="wire"]'); await h.scroll('#board', 'start'); await dot(2, 1); await dot(7, 1); await dot(7, 1); await dot(7, 4); await dot(2, 4); await dot(2, 4); });
    await h.step('Tap any part to see the voltage across it, the current through it and its power.', async () => { await h.click('[data-t="select"]'); await h.scroll('#board', 'start'); await dot(7, 2.5); await h.point('#infoCard'); });
    await h.step('Try an LED. Without a resistor, far too much current flows, and it burns out — just like a real one.', async () => { await page.evaluate(() => window.CircuitForge.loadParts([{ type: 'battery', x1: 2, y1: 2, x2: 2, y2: 6, value: 9 }, { type: 'wire', x1: 2, y1: 2, x2: 8, y2: 2 }, { type: 'led', x1: 8, y1: 2, x2: 8, y2: 6, color: 'red' }, { type: 'wire', x1: 8, y1: 6, x2: 2, y2: 6 }])); await h.point('#infoCard'); });
    await h.step('Load the example LED with a resistor: now it shines at a safe 15 milliamps, as Ohm\'s law predicts.', async () => { await h.select('#exampleSel', 'LED with a resistor'); await dot(5, 2); await h.point('#infoCard'); });
    await h.step('Seven challenges test what you learned: series and parallel bulbs, a switch, exactly 10 milliamps and a buzzer alarm.', async () => { await h.click('#chalList button[data-i="1"]'); await h.click('#checkBtn'); });
    await h.sampleDownload('#pngBtn', 'Circuit built in this video');
    await h.step('Save your circuit, share it as a link, and read the basics: voltage, current, resistance, series and parallel.', async () => { await h.point('#linkBtn'); await h.scroll('.learn', 'start'); });
  }
});

S('graph-forge.html', {
  title: 'Graph Forge', subtitle: 'Graphs, sliders and key points',
  intro: 'Welcome to Graph Forge. Type a formula and see its graph, then watch it change as you move the sliders.',
  async run(h, page) {
    await h.step('Type a formula after y equals. Here, x squared minus four.', async () => { await h.fill('#fnList input >> nth=0', 'x^2 - 4'); });
    await h.step('Add a second function with letters a and b. They become sliders.', async () => { await h.fill('#fnList input >> nth=1', 'a*x + b'); await h.point('#sliders'); });
    await h.step('Drag a slider, or press play, and watch the line move.', async () => { await h.point('#sliders input[data-k="a"]'); for (const [k, v] of [['a', 2], ['b', -1]]) { await page.evaluate(([k, v]) => { const r = document.querySelector('#sliders input[data-k="' + k + '"]'); r.value = v; r.dispatchEvent(new Event('input')); }, [k, v]); await h.wait(700); } });
    await h.step('Key points are found for you: where each graph crosses the axes, its turning points and where the graphs meet. Tap one to jump to it.', () => h.point('#points'));
    await h.step('A table of values shows the numbers behind the graph.', () => h.point('#vals'));
    await h.sampleDownload('#pngBtn', 'Graph made in this video');
    await h.step('Learn and match explains lines, parabolas, sine waves and more. Drag the sliders until your graph lies on the dashed one.', async () => { await h.click('[data-tab="learn"]'); await h.point('#lessonCard'); });
    await h.step('When it matches, the lesson is done. Show me reveals the answer.', async () => { await h.click('#showGoal'); await h.point('#matchMsg'); });
  }
});

S('speak-forge.html', {
  title: 'Speak Forge', subtitle: 'Pronunciation practice with a score',
  intro: 'Welcome to Speak Forge. Hear a word or sentence, say it, and get a score.',
  async run(h, page) {
    // Headless browsers cannot recognise speech, so a stand-in "hears" the sentence for this video.
    await page.addInitScript(() => { class F { start() { setTimeout(() => { const t = window.__tvSay || ''; const a = { transcript: t, confidence: 0.9 }, r = [a]; r.isFinal = true; this.onresult && this.onresult({ results: [r] }); this.onend && this.onend(); }, 1500); } stop() {} } window.webkitSpeechRecognition = F; window.SpeechRecognition = F; });
    await page.reload(); await h.wait(800);
    await h.step('Pick the language you want to practise and a set: everyday words, tricky sounds or useful sentences.', async () => { await h.select('#langSel', 'en-US'); await h.select('#setSel', 'Useful sentences'); });
    await h.step('Press Listen to hear it. Slow speeds help you catch every sound.', async () => { await h.click('#listenBtn'); await h.wait(1500); });
    await h.step('Then press Say it and speak. In this video a recorded voice stands in for yours.', async () => { await page.evaluate(() => { window.__tvSay = 'nice to eat you'; }); await h.click('#sayBtn'); await page.waitForSelector('#result:not(.hidden)'); });
    await h.step('Words that were understood turn green, missed words turn red. Here, meet was heard as eat.', () => h.point('#target'));
    await h.step('Practise the red word, and try again.', async () => { await page.evaluate(() => { window.__tvSay = 'nice to meet you'; }); await h.click('#sayBtn'); await page.waitForFunction(() => document.getElementById('score').textContent === '100'); });
    await h.sampleShot('.phrase', 'Score shown in this video');
    await h.step('Hear yourself plays back your recording, so you can compare it with the model.', () => h.point('#playMe'));
    await h.step('Train your ear: listen, and tap the word you heard. You can only say a difference you can hear.', async () => { await h.click('[data-tab="ear"]'); await h.click('#pairPlay'); await h.wait(800); await h.click('#pairBtns button >> nth=0'); });
    await h.step('Or paste your own text, like a speech or a name, and practise it sentence by sentence.', () => h.click('[data-tab="own"]'));
  }
});

S('sign-forge.html', {
  title: 'Sign Forge', subtitle: 'Learn the sign language alphabet',
  intro: 'Welcome to Sign Forge. Learn the American Sign Language alphabet, letter by letter.',
  async run(h, page) {
    await h.step('Every letter is drawn as you see your own hand in a mirror.', () => h.point('#alpha'));
    await h.step('Tap a letter to see it larger, with a description and a checklist for each finger and the thumb.', async () => { await h.click('#alpha [data-k="V"]'); await h.point('#detail'); });
    await h.step('Letters that need a movement, like J and Z, show the movement as an arrow.', async () => { await h.click('#alpha [data-k="J"]'); await h.point('#detail'); });
    await h.sampleShot('#alpha', 'The alphabet shown in this video');
    await h.step('Then practise with your camera. The hand tracker runs on your device, and the picture never leaves it.', async () => { await h.click('[data-tab="cam"]'); await h.click('#camStart'); await page.waitForFunction(() => /ready/i.test(document.getElementById('loadProgress').textContent) || document.getElementById('checks').textContent.length > 0, null, { timeout: 90000 }).catch(() => {}); });
    await h.step('Make the letter, and the checklist ticks off each finger. Hold it until the bar is full.', () => h.point('#checks'));
    await h.step('Quiz yourself with random letters, or spell a word such as your name.', async () => { await h.select('#mode', 'word'); await h.fill('#wordIn', 'ANNA'); });
  }
});

S('sing-forge.html', {
  title: 'Sing Forge', subtitle: 'Find your range and sing in tune',
  intro: 'Welcome to Sing Forge. See your singing voice as a line on the notes, and train to sing in tune.',
  async run(h, page) {
    // A test tone stands in for a singing voice: a slow siren, then a steady A.
    await page.addInitScript(() => {
      const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async c => { if (!c || !c.audio || c.video) return real(c);
        const ac = new AudioContext(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination(); o.type = 'sawtooth'; g.gain.value = 0.25; o.connect(g); g.connect(d);
        const t = ac.currentTime; o.frequency.setValueAtTime(220, t); o.frequency.linearRampToValueAtTime(330, t + 3); o.frequency.linearRampToValueAtTime(147, t + 7); o.frequency.linearRampToValueAtTime(220, t + 9); o.start(); window.__tvTone = { o, ac }; return d.stream; };
    });
    await page.reload(); await h.wait(800);
    await h.step('Press Start the microphone and sing. In this video a test tone stands in for a voice, sliding up and down.', async () => { await h.click('#micBtn'); await h.wait(4000); });
    await h.step('The line shows your pitch on a keyboard of notes. The box shows the note and how many cents you are off.', async () => { await h.point('.now'); await h.wait(2500); });
    await h.step('The vocal range test finds your lowest and highest comfortable notes, and the voice types that share your range.', () => h.click('[data-tab="range"]'));
    await h.step('Match a note: listen, then sing it and hold it on the dashed line until the bar is full.', async () => { await h.click('[data-tab="match"]'); await h.select('#matchRange', 'low'); await page.evaluate(() => { const t = window.__tvTone; if (t) { t.o.frequency.cancelScheduledValues(t.ac.currentTime); t.o.frequency.setValueAtTime(220, t.ac.currentTime); } }); for (let i = 0; i < 30; i++) { await page.click('#matchPlay'); await h.wait(120); if ((await page.textContent('#matchTarget')).startsWith('A3')) break; } await page.waitForFunction(() => /In tune/.test(document.getElementById('matchMsg').textContent), null, { timeout: 15000 }).catch(() => {}); await h.point('#matchMsg'); });
    await h.sampleShot('.roll', 'Pitch line shown in this video');
    await h.step('Intervals train your ear and voice together, with a famous tune for each one.', () => h.click('[data-tab="interval"]'));
    await h.step('And sing along with melodies, moved into your range, with a score for every note.', () => h.click('[data-tab="melody"]'));
  }
});

S('palette-forge.html', {
  title: 'Palette Forge', subtitle: 'Palettes, gradients and shadows',
  intro: 'Welcome to Palette Forge. It builds colour palettes that are easy to read, and turns them into CSS gradients and shadows.',
  async run(h) {
    await h.step('Pick a base colour and a harmony, such as triadic, and press Generate palette.', async () => { await h.select('#harmonyType', 'triadic'); await h.click('#generateBtn'); });
    await h.step('Or take the colours from a photo. Choose a picture, and you get its five main colours, most used first.', async () => { await h.upload('#photoInput', 'landscape.jpg'); await h.point('#photoDrop'); await h.point('#swatches'); });
    await h.step('Click a colour to copy it, or copy them all as ready made CSS.', () => h.point('#copyCssBtn'));
    await h.step('The contrast checker tests text on a background against the accessibility guidelines. Press Fix the text colour, and it finds the closest colour that passes.', async () => { await h.scroll('#contrastPanel', 'start'); await h.fill('#ccFgHex', '#777777'); await h.fill('#ccBgHex', '#FFFFFF'); await h.click('#ccFix'); });
    await h.step('Now turn the palette into a CSS gradient. It starts from your colours. Choose linear, radial or conic, and set the angle.', async () => { await h.scroll('#gradientPanel', 'start'); await h.select('#grType', 'linear'); await h.fill('#grAngle', '100'); });
    await h.step('Move a colour, add one, or reverse them. Then copy the CSS, or download the gradient as a background picture.', async () => { await h.fill('#grStops .gr-stop:nth-child(2) input[type=range]', '35'); await h.point('#grCss'); });
    await h.sampleDownload('#grPng', 'Gradient made in this video');
    await h.step('Last, the box shadow generator. Pick a preset, like Layered, and move the sliders until it looks right.', async () => { await h.scroll('#shadowPanel', 'start'); await h.click('#shPresets [data-p="layered"]'); await h.fill('#shBlur', '70'); });
    await h.step('Copy the CSS into your website.', () => h.point('#shCss'));
  }
});

S('name-forge.html', {
  title: 'Name Forge', subtitle: 'Business names and domains',
  intro: 'Welcome to Name Forge. It helps you brainstorm a name for your business.',
  async run(h, page) {
    await h.step('Describe what your business does, and choose a style.', async () => { await h.type('#keywordInput', 'organic bakery with coffee'); await h.select('#styleInput', 'playful'); });
    await h.step('Press Generate names.', () => h.click('#generateBtn'));
    await h.skip('Skipping ahead while names are generated', () => page.waitForFunction(() => document.querySelectorAll('#nameList > *').length > 2, null, { timeout: 120000 }));
    await h.step('Shortlist the names you like and check whether the web address is free. Press More ideas for a new batch.', () => h.point('#nameList'));
    await h.sampleShot('#nameList', 'Name ideas from this video');
  }
});

S('repurpose-forge.html', {
  title: 'Repurpose Forge', subtitle: 'One idea, a whole publishing pack',
  intro: 'Welcome to Repurpose Forge. It turns one piece of content into posts for every channel.',
  async run(h) {
    await h.step('Paste your original content or idea.', () => h.type('#source', 'This Saturday we open our new children\'s baking class. Kids aged 6 to 12 learn to bake bread rolls and cookies, and take everything home.', { visible: 60 }));
    await h.step('Say who it is for and what you want people to do.', async () => { await h.type('#audience', 'Parents in Nairobi'); await h.type('#goal', 'Book a place on our website'); });
    await h.step('Press Create publishing pack.', () => h.click('#generate'));
    await h.step('You get versions for social media, email and more. Personalise them, then copy the ones you need.', () => h.point('#outputs'));
    await h.sampleShot('#outputs', 'Publishing pack made in this video');
  }
});

// ---------------------------------------------------------------- learn & tests
S('big-five.html', {
  title: 'Big Five Personality', subtitle: 'A private 50-question personality report',
  intro: 'Welcome to the Big Five personality test. It describes your personality across five well researched dimensions.',
  async run(h, page) {
    await h.step('Press Start. Everything stays private in your browser.', () => h.click('#startBtn'));
    await h.step('Read each statement and choose how accurately it describes you. There are no right or wrong answers.', () => h.point('.choice >> nth=3'));
    await h.skip('Skipping ahead through the 50 questions', () => answerAll(h, page, '.choice', '#results'));
    await h.step('Your report shows where you are on each dimension, with a plain language explanation.', () => h.point('#results'));
    await h.sampleShot('#results', 'Example report from this video');
  }
});

S('strength-compass.html', {
  title: 'Strength Compass', subtitle: 'Discover your top five strengths',
  intro: 'Welcome to Strength Compass. It helps you discover the strengths that shape how you work.',
  async run(h, page) {
    await h.step('Press Begin. Each question shows two statements.', () => h.click('#startBtn'));
    await h.step('Choose which one sounds more like you, or both equally.', () => h.point('.choice >> nth=1'));
    await h.skip('Skipping ahead through the questions', () => answerAll(h, page, '.choice', '#results'));
    await h.step('Your top five strengths appear with ideas for using them at work.', () => h.point('#results'));
    await h.sampleShot('#results', 'Example strengths report from this video');
  }
});

S('reasoning-test.html', {
  title: 'Reasoning Test', subtitle: 'Practise reasoning with worked explanations',
  intro: 'Welcome to the Reasoning Test. It helps you practise with numbers, logic, words and shapes.',
  async run(h, page) {
    await h.step('Every day there are three new puzzles, the same for everybody.', () => h.point('#dailyBtn'));
    await h.step('Choose visual puzzles, easy puzzles for children, or questions with numbers, logic and words.', () => h.select('#kind', 'visual'));
    await h.step('You can practise just one skill, or set a time limit.', () => h.point('#focus'));
    await h.step("Teachers can print a worksheet with answers, or start a class and see every pupil's score arrive.", () => h.point('#classBtn'));
    await h.step('Little ones can have everything read aloud, and two phones can race for the fastest right answer.', () => h.point('#raceBtn'));
    await h.step('Each child can have a profile, and a plan gives ten minutes a day for four weeks before a school test.', () => h.click('#planCard summary'));
    await h.step('Teachers can also add their own questions, run a team race on the big screen, and print diplomas.', () => h.point('#teamBtn'));
    await h.step('Choose the test length, then press Start.', async () => { await h.select('#length', '21'); await h.click('#startBtn'); });
    await h.step('Stuck? Press the hint button for a small push in the right direction.', () => h.click('#hintBtn'));
    await h.step('Or think it through one step at a time. Only the last step shows the answer.', () => h.click('#thinkBtn'));
    await h.step('Find the rule in the rows and pick the picture that fits.', () => h.point('.answer >> nth=0'));
    await h.skip('Skipping ahead through the questions', () => answerAll(h, page, '.answer', '#results'));
    await h.step('At the end you see your score, and the rule behind every puzzle, so you learn how to solve them.', () => h.point('#results'));
    await h.step('Afterwards you can practise only the kinds of question you missed.', () => h.point('#mistakesDone'));
    await h.sampleShot('#results', 'Example result from this video');
  }
});

S('pattern-lab.html', {
  title: 'Work Pattern Test', subtitle: 'Practise employer-style pattern questions',
  intro: 'Welcome to the Work Pattern Test. It lets you practise the pattern questions many employers use.',
  async run(h, page) {
    await h.step('Press Start to begin a practice set.', () => h.click('#startBtn'));
    await h.step('Find the rule in the pattern and pick what comes next.', () => h.point('.answer >> nth=0'));
    await h.skip('Skipping ahead through the questions', () => answerAll(h, page, '.answer', '#results'));
    await h.step('Your result shows each answer with a worked explanation. You can print the report or try a new set.', () => h.point('#results'));
    await h.sampleShot('#results', 'Example result from this video');
  }
});

S('geo-forge.html', {
  title: 'Geography Forge', subtitle: 'Explore every country, then take a quiz',
  intro: 'Welcome to Geography Forge. Explore any country on the world map, then test yourself with a quiz.',
  async run(h, page) {
    await h.step('Click a country on the map, or search for it. Let us look at Kenya.', async () => { await h.type('#search', 'Kenya'); await page.keyboard.press('Enter'); await page.locator('#search').dispatchEvent('change'); });
    await h.wait(1500);
    await h.step('You get the capital, currency, languages and government, plus its history and customs.', () => h.point('#info'));
    await h.step('Every country you open is saved, so you can build a quiz from what you explored.', () => h.scroll('#quizPanel'));
    await h.step('Choose the questions and press Generate quiz.', async () => { await h.select('#qSource', 'Africa'); await h.click('#makeQuiz'); });
    await h.step('Answer each question and see an explanation straight away.', () => h.click('.opt >> nth=0'));
    await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
  }
});

S('idea-atlas.html', {
  title: 'Idea Atlas', subtitle: 'Philosophy and politics, connected',
  intro: 'Welcome to Idea Atlas. Explore the history of philosophies and political ideologies, and how they connect.',
  async run(h, page) {
    await h.step('Each circle on the map is an idea. Older ideas are on the left and newer ones on the right, and the lines show who influenced whom.', () => h.point('#net'));
    await h.step('Click an idea to read its history, core ideas and key thinkers. Let us open Stoicism.', () => h.click('.node:has(title:has-text("Stoicism")) circle', { force: true }));
    await h.step('You see what it drew on, what it influenced, and what its critics say.', () => h.scroll('#info .links', 'center'));
    await h.step('You can also switch to a timeline or a list.', () => h.click('[data-view=tl]'));
    await h.step('Now the game. Choose the questions and press Generate quiz. Challenge mode gives you twenty seconds per question, with bonus points for speed and streaks.', async () => { await h.scroll('#quizPanel'); await h.click('#makeQuiz'); });
    await h.step('Pick an answer. You get an explanation every time, and your best score is saved.', () => h.click('#qOpts .opt >> nth=0'));
    await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
  }
});

S('psychology-atlas.html', {
  title: 'Psychology Atlas', subtitle: 'The history of psychology, connected',
  intro: 'Welcome to Psychology Atlas. Explore the history of psychology, from ancient ideas of the mind to today, and how its schools and theories connect.',
  async run(h, page) {
    await h.step('Each circle is a school, a research field or a therapy. Older ideas are on the left and newer ones on the right, and the lines show who influenced whom.', () => h.point('#net'));
    await h.step('Click a circle to read its history, core ideas and key psychologists. Let us open Behaviourism.', () => h.click('.node:has(title:has-text("Behaviourism")) circle', { force: true }));
    await h.step('You see what it drew on, what it led to, its rivals, and what its critics say.', () => h.scroll('#info .links', 'center'));
    await h.step('Switch to the timeline to see everything from ancient Greece to the replication crisis of today.', async () => { await h.scroll('.toolbar'); await h.click('[data-view=tl]'); });
    await h.step('Now the game. Choose the questions and press Generate quiz. Challenge mode gives you twenty seconds per question, with bonus points for speed and streaks.', async () => { await h.scroll('#quizPanel'); await h.click('#makeQuiz'); });
    await h.step('Pick an answer. You get an explanation every time, and your best score is saved.', () => h.click('#qOpts .opt >> nth=0'));
    await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
  }
});

// ---------------------------------------------------------------- history atlases (shared engine: history-atlas.js)
async function atlasTour(h, page, o) {
  await h.step(o.cards, () => h.point('#haGrid .ha-card >> nth=0'));
  await h.step(o.group, () => h.click('[data-cat=' + o.cat + ']'));
  await h.step(o.open, async () => { await h.click('[data-id="' + o.id + '"]'); await page.waitForSelector('#haInfo h2'); await h.point('#haInfo .ha-hero'); });
  await h.step(o.read, async () => { await page.locator('#haInfo').evaluate(e => e.scrollTo({ top: 420, behavior: 'smooth' })); await h.wait(900); });
  await h.step('At the bottom, Older and Newer walk you through history one step at a time, and See also jumps to related entries, even in the other atlases.', async () => { await page.locator('#haInfo').evaluate(e => e.scrollTo({ top: e.scrollHeight, behavior: 'smooth' })); await h.wait(900); await h.point('#haNext'); });
  await h.step(o.timeline, async () => { await h.scroll('.ha-bar'); await h.click('[data-cat=""]'); await h.click('[data-view=tl]'); await h.wait(600); await page.locator('#haList').evaluate(e => e.scrollTo({ top: 0 })); });
  await h.step('Now the game. Choose the questions and press Generate quiz. Challenge mode gives you twenty seconds per question, with bonus points for speed and streaks.', async () => { await h.scroll('#quizPanel'); await h.click('#makeQuiz'); });
  await h.step('Pick an answer. You get an explanation every time, with a link to open that entry, and your best score is saved.', () => h.click('#qOpts .opt >> nth=0'));
  await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
}

S('weapons-atlas.html', {
  title: 'Weapons Atlas', subtitle: 'The history of weapons, from stone tools to drones',
  intro: 'Welcome to Weapons Atlas. It tells the history of weapons, from the first stone tools to the drones of today: who invented each one, how it worked, and how it changed history.',
  async run(h, page) {
    await atlasTour(h, page, {
      cards: 'Each card is one weapon, piece of armour, siege engine, warship or aircraft, with its own drawing. They start with stone tools two and a half million years old.',
      group: 'Pick a group to narrow the list, like siege engines, or search for a weapon, a battle or an inventor.', cat: 'siege',
      id: 'trebuchet-counterweight', open: 'Open a card. Here is the counterweight trebuchet. The drawing moves, to show how the falling weight swings the long arm.',
      read: 'You read how it worked, how it was used, and a famous moment, like Edward the First and his giant trebuchet, Warwolf.',
      timeline: 'Switch to the timeline to see all nine eras, from the Stone Age to today, each with a short introduction.'
    });
  }
});

S('surgery-atlas.html', {
  title: 'Surgery Atlas', subtitle: 'How operations are done, and how surgery began',
  intro: 'Welcome to Surgery Atlas. It explains how operations are done, and the history of surgery, from ancient skull drilling to robots.',
  async run(h, page) {
    await atlasTour(h, page, {
      cards: 'Each card is an operation or a milestone of surgery. The drawings show where in the body it happens, and the kind of instrument used. Nothing gory.',
      group: 'Pick a group, like bones and joints, or search for an operation or a body part.', cat: 'bone',
      id: 'hip-replacement', open: 'Open a card. Here is hip replacement, first done by John Charnley in 1962.',
      read: 'You read why it is done, how it is done step by step, the recovery, the main risks, and its history. It is for learning, not medical advice.',
      timeline: 'Switch to the timeline to follow surgery through six eras, from ancient Egypt and India to keyhole and robotic surgery.'
    });
  }
});

S('medicine-atlas.html', {
  title: 'Medicine & Disease Atlas', subtitle: 'Plagues, vaccines and medicines through history',
  intro: 'Welcome to the Medicine and Disease Atlas. It follows the great plagues and pandemics of history, and the vaccines, medicines and ideas that beat them.',
  async run(h, page) {
    await atlasTour(h, page, {
      cards: 'Each card is a disease, a vaccine, a medicine, a discovery, a tool for diagnosis, or a public health milestone.',
      group: 'Pick a group, like vaccines, or search for a disease, a medicine or a scientist.', cat: 'vaccine',
      id: 'smallpox-vaccine', open: 'Open a card. Here is the smallpox vaccine. In 1796, Edward Jenner showed that cowpox protects against smallpox.',
      read: 'You read how it works, and what it changed. The smallpox vaccine led to smallpox being wiped out completely in 1980.',
      timeline: 'Switch to the timeline to follow medicine from ancient remedies to the mRNA vaccines of today.'
    });
  }
});

S('castle-atlas.html', {
  title: 'Castle Atlas', subtitle: 'Castles, walls and forts through history',
  intro: 'Welcome to Castle Atlas. Explore walls, castles and forts from every continent, how they defended, and the sieges that tested them.',
  async run(h, page) {
    await atlasTour(h, page, {
      cards: 'Each card is a wall, a castle, a fortress, a castle part, or a siege, from the walls of Jericho eleven thousand years ago to Cold War bunkers.',
      group: 'Pick a group, like the parts of a castle, or search for a castle or a country.', cat: 'part',
      id: 'gatehouse', open: 'Open a card. Here is the gatehouse and its portcullis, the strongest part of a castle.',
      read: 'You read how it defended, and a famous siege or story.',
      timeline: 'Switch to the timeline to see how walls changed with every new weapon, from rams and trebuchets to cannon and bombs.'
    });
  }
});

S('invention-atlas.html', {
  title: 'Invention Atlas', subtitle: 'The inventions that changed the world',
  intro: 'Welcome to Invention Atlas. Discover the inventions that changed the world, from fire and the wheel to smartphones and artificial intelligence.',
  async run(h, page) {
    await atlasTour(h, page, {
      cards: 'Each card is one invention, with its own drawing, starting with stone tools more than three million years old.',
      group: 'Pick a group, like communication, or search for an invention or an inventor.', cat: 'comm',
      id: 'printing-press', open: 'Open a card. Here is Gutenberg’s printing press, from about 1440.',
      read: 'You read who invented it, how it works, what it changed, and a surprising fact.',
      timeline: 'Switch to the timeline to see what was invented in each era, from the Stone Age to the digital age.'
    });
  }
});

S('space-atlas.html', {
  title: 'Space Atlas', subtitle: 'Astronomy and space exploration through history',
  intro: 'Welcome to Space Atlas. Travel through the history of astronomy and space exploration, from ancient sky-watchers to the James Webb Space Telescope.',
  async run(h, page) {
    await atlasTour(h, page, {
      cards: 'Each card is a discovery, a telescope, a rocket, a satellite, a crewed flight or a mission to the Moon and planets.',
      group: 'Pick a group, like the Moon, or search for a mission, a planet or an astronomer.', cat: 'moon',
      id: 'apollo-11', open: 'Open a card. Here is Apollo 11, when Neil Armstrong and Buzz Aldrin walked on the Moon in 1969.',
      read: 'You read what happened, how it worked, and what we learned, with missions from many countries.',
      timeline: 'Switch to the timeline to follow astronomy from Stonehenge to the new space age.'
    });
  }
});

S('species-atlas.html', {
  title: 'Species Atlas', subtitle: 'Photos and facts for over a million species',
  intro: 'Welcome to Species Atlas. Look up any animal, plant, fungus or microbe, and see its photos, names, family tree, conservation status, and where it lives.',
  async run(h, page) {
    await h.step('The page opens at the very top of the tree of life: the kingdoms. Click any group to go further down.', () => h.point('#grid .tcard >> nth=0'));
    await h.step('Or just search. Type an everyday name or a scientific one, and pick from the suggestions.', async () => { await h.type('#search', 'lion', { delay: 120 }); await page.waitForSelector('#sugg [data-i]'); });
    await h.step('Here is the lion, with photos shared by nature lovers. Each photo shows who took it.', async () => { await h.click('#sugg [data-i] >> nth=0'); await page.waitForFunction(() => /Lion/.test((document.querySelector('#info h2') || {}).textContent || '')); await h.point('#heroImg'); });
    await h.step('You get a short description, and exactly where it sits in the tree of life, from kingdom down to species.', () => h.point('.lineage', { block: 'center' }));
    await h.step('Its conservation status. Lions are vulnerable. And the months, and the places, where people see it.', async () => { await h.scroll('#months', 'center'); await h.point('.worldmap', { block: 'center' }); });
    await h.step('On the left are its close relatives. Click one to open it. Here is the tiger.', async () => { await h.scroll('#browse'); await h.click('#grid .tcard:has-text("Tiger")'); await page.waitForFunction(() => /Tiger/.test((document.querySelector('#info h2') || {}).textContent || '')); });
    await h.step('Add any species to your list, for a school project or a nature walk, and download a printable list or fact sheet.', async () => { await h.click('#starBtn'); await h.point('#sheetBtn'); });
    await h.step('Now the game. You see a real photo, and pick the right name. Challenge mode gives you twenty seconds, with bonus points for speed and streaks.', async () => { await h.select('#qGroup', '3'); await h.select('#qLevel', '4'); await h.click('#makeQuiz'); await page.waitForSelector('#qOpts .opt'); await page.waitForTimeout(1200); });
    await h.step('Pick an answer. You learn what it is either way, and your best score is saved.', () => h.click('#qOpts .opt >> nth=0'));
    await h.scroll('#info');
    await h.sampleDownload('#sheetBtn', 'Fact sheet made in this video');
  }
});

S('exam-checker.html', {
  title: 'Exam Checker', subtitle: 'Mark a whole class from photos of answer sheets',
  intro: 'Welcome to Exam Checker. Build an exam, print an answer sheet for every student, drop in photos of all the sheets at once, and download everyone\u2019s marks.',
  async run(h, page) {
    await h.step('The How to use box at the top lists the six steps. Press Load demo exam to see a finished example with a class of six.', async () => { await h.point('#howto summary'); await h.click('#demoExam'); });
    // Written-answer OCR loads Tesseract from a CDN; keep the recording offline and quick.
    await page.evaluate(() => { const o = document.querySelector('#ocrOn'); o.checked = false; o.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#howto').open = false; });
    await h.step('Step one: build the exam. Each question has a type: multiple choice, choose all that apply, true or false, a short answer or an open answer, with its points.', () => h.point('.qcard >> nth=0'));
    await h.step('Paste your class list here, one student per line, with their ID and name.', async () => { await h.click('#t-build details.box >> nth=1 >> summary'); await h.point('#exRoster'); });
    await h.step('Step two is the answer key. Tap the correct bubble for each question, or read the key from a photo of a filled-in sheet.', async () => { await h.click('[data-tab=key]'); await h.point('#keyList'); });
    await h.step('Step three: press Print one sheet per student. Every sheet has the student\u2019s name, their ID and a code printed on it.', async () => { await h.click('[data-tab=sheet]'); await h.select('#prevWhich', 'personal'); await h.point('#printPersonal'); });
    await h.step('The code along the bottom edge tells the checker whose sheet it is, so nobody has to type names, and the photos can be in any order.', () => h.point('#sheetPrev svg >> nth=0', { block: 'end' }));
    await h.step('Step four tests the reader. Photograph a sheet with the correct answers, and the checker compares every answer with your key. Here we use a test photo.', async () => { await h.click('[data-tab=check]'); await h.click('#checkDemo'); await page.waitForSelector('#checkOut .tile', { timeout: 60000 }); });
    await h.step('Every answer matches, and it even knows whose sheet it is. Now you are ready to mark the class.', () => h.point('#checkOut .tile >> nth=0'));
    await h.step('Step five: drop in the photos of all the sheets at once, in any order. Here we add demo photos: they are shuffled, one sheet is photographed twice, and one student is missing.', async () => { await h.click('[data-tab=students]'); await h.click('#stuDemo'); });
    await h.skip('Reading the answer sheets', () => page.waitForFunction(() => /Done/.test(document.querySelector('#stuProg').textContent), null, { timeout: 180000 }));
    await h.step('Every photo went to the right student. The sheet photographed twice was counted only once, and the class list shows who is not marked yet.', () => h.point('#classCheck'));
    await h.step('Find a student, show only the ones that need checking, or sort by score.', async () => { await h.select('#stuFilter', 'check'); await h.select('#stuSort', 'high'); });
    await h.step('Press Next answer to check. It opens the next student with something for you to look at: a faint mark, two filled bubbles, or a written answer.', async () => { await h.click('#stuFlagged'); await h.wait(900); await h.point('#review h2'); });
    await h.step('Correct answers are circled in green and wrong ones in red. Tap a bubble to fix an answer.', () => h.point('#rvImgs canvas'));
    await h.step('Written answers are shown as pictures. Type what the student wrote, and it is marked automatically.', async () => { await h.type('#rvAns [data-sq][data-sf=text] >> nth=0', 'H2O'); await h.wait(1200); });
    await h.step('Step six shows the results: the average, the spread of scores, every student\u2019s answers, and which questions most students missed.', () => h.click('[data-tab=results]'));
    await h.step('Download everyone\u2019s answers as Excel or CSV, a class report, or printable result slips for each student.', () => h.point('#dlXlsx'));
    await h.sampleDownload('#dlCsv', 'Class results spreadsheet made in this video');
  }
});

S('body-map.html', {
  title: 'Body Map', subtitle: 'How every part of the body works',
  intro: 'Welcome to Body Map. Learn how every organ, bone, muscle and layer of skin works, what can go wrong with it, and how to keep it healthy.',
  async run(h, page) {
    await h.step('The map shows the main organs and body parts. Hover over one to see its name, and click to open it. Let us open the heart.', () => h.click('#p-heart'));
    await h.step('You see what it does, where it is, and how it works, step by step.', () => h.scroll('#info .sect >> nth=0', 'center'));
    await h.step('Connections show how it works with other parts of the body. The connected parts light up on the map.', () => h.point('#info .conn >> nth=0'));
    await h.step('Every part lists its common illnesses. Open one to see the signs, the best way to treat it, and how to prevent it. Possible emergencies are clearly marked.', () => h.click('#info details.ill >> nth=0 >> summary'));
    await h.step('Below that are the best ways to keep it healthy, and some surprising facts.', () => h.scroll('#info .tip-list', 'center'));
    await h.step('Use the coloured buttons to show one body system, like digestion, then click any organ in it, like the liver.', async () => { await h.click('[data-sys=digestive]'); await h.click('#p-liver'); });
    await h.step('The connections map shows how every part works together with the others.', async () => { await h.click('[data-sys=""]'); await h.click('[data-view=net]'); });
    await h.wait(1500);
    await h.step('The layer buttons switch between organs, the skeleton, muscles and tendons, and a cut-through view of the skin. Here is the skeleton. Let us open the spine.', async () => { await h.click('[data-view=body]'); await h.click('[data-layer=skeleton]'); await h.point('#p-spine'); await page.locator('#p-spine').dispatchEvent('click'); });
    await h.step('Muscles and tendons have a front and a back view. Muscles are red and tendons are white, like the Achilles tendon at the back of the ankle.', async () => { await h.click('[data-layer=muscles]'); await h.click('#flip'); await h.point('#p-achilles'); await page.locator('#p-achilles').dispatchEvent('click'); });
    await h.step('The skin layers view shows the outer skin, the dermis and the fat layer, with hair, oil glands and sweat glands. Tap any of them.', async () => { await h.click('[data-layer=skin]'); await h.point('#p-sweat'); await page.locator('#p-sweat').dispatchEvent('click'); });
    await h.step('Now, what happens when we eat? Open Eating and drinking. The dot follows a meal through the body.', async () => { await h.click('[data-view=body]'); await h.click('[data-tab=food]'); for (let i = 0; i < 4; i++) { await h.click('#nextStep', { after: 700 }); } });
    await h.step('The stomach churns the food with acid, the pancreas and gallbladder add their juices, and the small intestine absorbs the nutrients into the blood.', async () => { for (let i = 0; i < 3; i++) { await h.click('#nextStep', { after: 1400 }); } });
    await h.step('Switch to a drink to see how water reaches the blood, the kidneys and the bladder.', async () => { await h.click('[data-journey=drink]'); for (let i = 0; i < 6; i++) { await h.click('#nextStep', { after: 500 }); } });
    await h.step('Tap a card to see which organs handle carbohydrates, fats, caffeine or alcohol.', () => h.click('.ncard >> nth=7'));
    await h.step('The Fasting tab shows what happens hour by hour after your last meal. Drag the slider, or pick a fast like sixteen hours.', async () => { await h.click('[data-tab=fast]'); await h.click('[data-h="16"]'); });
    await h.step('After about a day, the liver has used up its stored sugar. The body burns more fat and makes ketones, and the bar shows where the energy comes from.', async () => { await h.click('[data-h="24"]'); await h.point('#fuel'); });
    await h.step('Safety notes explain why you must keep drinking water, and who should not fast without a doctor.', () => h.scroll('#fastNotes', 'center'));
    await h.step('Now test yourself. Choose the whole body, one body system or one body part, and press Generate quiz.', async () => { await h.scroll('#quizPanel'); await h.select('#qSource', 'sys:circulatory'); await h.click('#makeQuiz'); });
    await h.step('Pick an answer. You get an explanation every time, and your best score is saved.', () => h.click('#qOpts .opt >> nth=0'));
    await h.step('You can also make your own quiz. Give it a title, choose a body part, and add suggested questions. Then edit them, or write your own.', async () => { await h.click('[data-qtab=make]'); await h.type('#mkTitle', 'The heart quiz'); await h.select('#mkPart', 'heart'); await h.click('#mkSuggest'); });
    await h.step('Play it, save it, print it with an answer key, or copy a link to share it with a class or a friend.', () => h.point('#mkShare'));
    await h.sampleDownload('#mkPrint', 'Printable quiz made in this video');
    await h.step('Finally, the daily checklist shows which healthy habits help which parts of your body.', async () => { await h.scroll('#habitPanel'); await h.click('#habits .habit >> nth=0'); });
  }
});

S('biology-map.html', {
  title: 'Biology Map', subtitle: 'The tree of life, DNA and evolution',
  intro: 'Welcome to Biology Map. See how humans are related to other living things, how much DNA we share, and how DNA, genes, mutations and evolution work.',
  async run(h, page) {
    await h.step('The tree of life shows forty-three living things, from bacteria to humans. Every branch point is a common ancestor. Let us open the chimpanzee.', () => h.click('[data-l=chimp]'));
    await h.step('Chimpanzees share about ninety-nine percent of our DNA letters, and our lines split about six and a half million years ago. The gold and blue lines show both paths back to that ancestor.', () => h.point('#info .simbar'));
    await h.step('You also see what we both inherited, and what evolved on each line since the split.', () => h.scroll('#info .inn', 'center'));
    await h.step('Now a distant relative: the banana. We shared an ancestor over one and a half billion years ago.', async () => { await h.scroll('#tree'); await h.click('[data-l=banana]'); });
    await h.step('Sixty percent of banana genes have a human counterpart — but that does not mean sixty percent of our DNA letters match. The tool always says what each number measures.', () => h.point('#info .sect >> nth=0'));
    await h.step('The ranking compares all the figures side by side.', () => h.click('[data-tv=rank]'));
    await h.step('Tap any branch point to see what evolved there, like the first mammals, with hair and milk.', async () => { await h.click('[data-tv=tree]'); await h.click('[data-n=mammals]'); });
    await h.step('Drag the time slider to travel back and see the key events in the history of life.', async () => { await h.point('#time'); await page.locator('#time').evaluate(e => { e.value = 620; e.dispatchEvent(new Event('input')); }); await h.point('#timeEv'); });
    await h.step('What DNA is: a double helix written with four letters, A, T, G and C. Tap each level to zoom from your body down to a single letter.', async () => { await h.click('[data-tab=dna]'); await h.click('.lvl >> nth=2'); await h.click('.lvl >> nth=5'); });
    await h.step('Type letters to build a DNA strand. The matching strand appears, because A always pairs with T, and G with C.', () => h.type('#strandIn', 'ATGGCTAGCTTAG'));
    await h.step('Gene expression shows, step by step, how a gene is copied into RNA and translated into a protein.', async () => { await h.click('[data-tab=expr]'); await h.click('#eNext', { after: 900 }); await h.click('#eNext', { after: 900 }); await h.click('#eNext', { after: 900 }); await h.click('#eNext', { after: 900 }); });
    await h.step('The codon translator reads real DNA three letters at a time. Here is the start of the insulin gene.', () => h.click('[data-code^=ATGGCCCTG]'));
    await h.step('In the mutation lab you can change a real human gene. Try the sickle cell mutation: one letter changes, and one amino acid in haemoglobin changes with it.', async () => { await h.click('[data-tab=mut]'); await h.click('[data-mp="0"]'); await h.point('#mOut .verdict'); });
    await h.step('Delete a single letter and the whole reading frame shifts — a frameshift that breaks the protein.', async () => { await h.click('[data-mp="3"]'); await h.point('#mOut .verdict'); });
    await h.step('The evolution simulator shows natural selection. On dark bark, dark moths are hidden from birds, and in a few dozen generations they take over.', async () => { await h.click('[data-tab=evo]'); await h.click('#simRun'); await h.wait(6500); await h.point('#chart'); });
    await h.step('Human diversity follows our ancestors out of Africa to every continent.', async () => { await h.click('[data-tab=div]'); await h.click('#playMig'); await h.wait(7000); });
    await h.step('Tap a pin to see how a population adapted, like Tibetans living at high altitude with a gene they got from Denisovans.', async () => { await h.click('#showAll'); await h.click('[data-pin="0"]'); });
    await h.step('The facts explain that any two people share about 99.9 percent of their DNA, and that most variation is found within groups, not between them.', () => h.scroll('#divFacts', 'center'));
    await h.step('Finally, test yourself. Choose a topic and press Generate quiz.', async () => { await h.scroll('#quizPanel'); await h.select('#qSource', 'tree'); await h.click('#makeQuiz'); });
    await h.step('Pick an answer to see the explanation. You can also print a quiz with an answer key.', () => h.click('#qOpts .opt >> nth=0'));
    await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
  }
});

S('chemistry-map.html', {
  title: 'Chemistry Map', subtitle: 'The periodic table and what elements make',
  intro: 'Welcome to Chemistry Map. Explore all one hundred and eighteen elements, see how they combine, and discover what materials they make.',
  async run(h, page) {
    await h.step('Every element has its own square, coloured by its family. Hover over one for a quick summary.', async () => { await h.point('#el-Na'); await h.point('#el-Fe'); });
    await h.step('Open an element, like carbon. You see its atom, with protons and neutrons in the nucleus and electrons in shells.', async () => { await page.locator('#addMode').setChecked(false); await h.click('#el-C'); await h.point('#atom'); });
    await h.step('Then where it is found, what it is used for, and its different forms — carbon can be diamond, graphite or graphene.', () => h.scroll('#info .sect >> nth=2', 'center'));
    await h.step('It lists the compounds it makes and the materials made with it.', () => h.scroll('#info .cpd >> nth=0', 'center'));
    await h.step('The colour buttons show patterns. Solid, liquid or gas shows each element at the temperature you choose. At room temperature only mercury and bromine are liquid.', async () => { await h.scroll('#modes'); await h.click('[data-mode=state]'); await h.point('#el-Hg'); });
    await h.step('Heat it to the surface of the Sun, and almost everything boils.', async () => { await h.click('[data-t="5500"]'); await h.wait(800); });
    await h.step('Electronegativity shows which atoms pull electrons hardest — fluorine, at the top right.', async () => { await h.click('[data-mode=en]'); await h.point('#el-F'); });
    await h.step('Now mix elements. With this box ticked, tapping the table puts elements in the bowl. Add sodium and chlorine.', async () => { await h.click('[data-mode=family]'); await page.locator('#addMode').setChecked(true); await h.click('#el-Na'); await h.click('#el-Cl'); });
    await h.step('The mixer explains the bond — sodium gives an electron to chlorine, an ionic bond — predicts the formula, NaCl, and shows the real compound: table salt.', () => h.point('#labOut .ccard >> nth=1'));
    await h.step('Try a classic like calcium, carbon and oxygen, which make limestone, chalk and seashells.', async () => { await h.click('[data-p="6"]'); await h.point('#labOut .ccard >> nth=1'); });
    await h.step('Materials shows what the elements build. Tap one, like a lithium-ion battery, and its elements light up in the table.', async () => { await h.click('[data-tab=mat]'); await h.click('[data-m=liion]'); await h.scroll('#ptable', 'center'); await h.wait(1200); });
    await h.step('The formula calculator works out molar mass and what share each element makes up. Here is glucose.', async () => { await h.click('[data-tab=calc]'); await h.type('#formula', 'C6H12O6'); await h.point('#calcOut'); });
    await h.step('How atoms bond explains atoms, shells, and ionic, covalent and metallic bonds with diagrams.', () => h.click('[data-tab=learn]'));
    await h.step('Search for any use, like battery, to light up every element that is used in batteries.', async () => { await h.type('#search', 'battery'); await page.locator('#search').dispatchEvent('change'); await h.scroll('#ptable', 'center'); await h.wait(1200); });
    await h.step('Finally, test yourself. Choose the elements and question types, then press Generate quiz.', async () => { await h.scroll('#quizPanel'); await h.select('#qSource', 'first20'); await h.click('#makeQuiz'); });
    await h.step('Pick an answer and you get an explanation, with a link to open that element.', () => h.click('#qOpts .opt >> nth=0'));
    await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
  }
});
S('physics-map.html', {
  title: 'Physics Map', subtitle: 'Planets, the universe, black holes and theories',
  intro: 'Welcome to Physics Map. Watch the planets move, travel through the history of the universe, look inside black holes, and see how the big ideas of physics fit together.',
  async run(h, page) {
    await h.step('This is the Solar System on today’s date. The planets move at the speed you choose, each on its real orbit.', async () => { await h.scroll('#todayBtn', 'center'); await h.click('#todayBtn'); await h.point('[data-k="body:jupiter"]'); await h.point('[data-k="body:saturn"]'); });
    await h.step('Press Pause to stop them, then tap a planet, like Saturn, to see its mass, gravity, day and year, its atmosphere and a surprising fact. Saturn would float in water.', async () => { await h.scroll('#playBtn', 'center'); await h.click('#playBtn'); await h.click('[data-k="body:saturn"]'); await h.point('#info .dyk'); });
    await h.step('Inner planets spreads out Mercury, Venus, Earth and Mars, and True sizes shows how small Earth is next to Jupiter and the Sun.', async () => { await h.scroll('.mapbox'); await h.click('#zoomBtn'); await h.wait(1500); await h.click('#sizesBtn'); await h.wait(1200); });
    await h.step('The history of the universe runs from the first instant after the Big Bang to the far future. Each step to the right is ten times longer.', async () => { await h.click('[data-view=time]'); await h.point('#timeSvg'); });
    await h.step('The cosmic calendar squeezes 13.8 billion years into one year. Earth forms in September, and modern humans appear twelve minutes before midnight on the 31st of December.', async () => { await h.click('[data-scale=cal]'); await h.click('[data-ev=humans]'); await h.point('#info .facts'); });
    await h.step('Black holes shows the parts of a black hole and famous ones, like M87 star, the first black hole ever photographed. Its event horizon is wider than Neptune’s orbit.', async () => { await h.scroll('.mapbox'); await h.click('[data-view=bh]'); await h.click('[data-bh=m87]'); await h.point('#info .facts'); });
    await h.step('The theory map shows how physics grew, from Newton to quantum mechanics and string theory. Lines show which ideas each theory builds on.', async () => { await h.scroll('.mapbox'); await h.click('[data-view=theory]'); await h.click('[data-k="theory:general"]'); await h.point('#info .eq'); });
    await h.step('How well tested colours each theory: green is established, amber has strong evidence, and red is still speculative.', async () => { await h.scroll('.mapbox'); await h.click('[data-tcol=status]'); await h.wait(1200); });
    await h.step('The calculators work out real numbers. Here is your weight on every world: 60 kilograms on Earth reads under 10 on the Moon.', async () => { await h.scroll('#calcPanel'); await h.point('#calcOut'); });
    await h.step('Time dilation shows how a fast traveller ages more slowly. At ninety per cent of light speed, a trip to the nearest star takes under five years for Earth, and only two for the crew.', async () => { await h.select('#calcSel', 'time'); await h.point('#calcOut'); });
    await h.step('Finally, test yourself. Choose a topic and press Generate quiz.', async () => { await h.scroll('#quizPanel'); await h.select('#qSource', 'solar'); await h.click('#makeQuiz'); });
    await h.step('Pick an answer and you get an explanation, with a link to open that planet on the map.', () => h.click('#qOpts .opt >> nth=0'));
    await h.sampleDownload('#printQuiz', 'Printable quiz made in this video');
  }
});

S('alphabet-forge.html', {
  title: 'Alphabet Forge', subtitle: 'Hear, learn and write the world’s alphabets',
  intro: 'Welcome to Alphabet Forge. Learn to read, say and write alphabets from around the world.',
  async run(h, page) {
    await h.step('Choose a writing system: Thai, Arabic, Mandarin, Japanese, Korean and many more.', () => h.click('.script-card:has-text("Thai")'));
    await h.step('Each symbol sits in its own square. Tap one to hear it.', () => h.click('.sym >> nth=0'));
    await h.step('You see a real word that uses it, and why it sounds that way. In Thai, the consonant class decides the tone of the word.', () => h.point('#detail .why'));
    await h.step('Now Arabic. Arabic letters change shape depending on where they are in a word: alone, at the start, in the middle or at the end.', async () => { await h.click('.script-card:has-text("Arabic")'); await h.click('.sym >> nth=13'); await h.point('.forms'); });
    await h.step('Chinese has no alphabet, so Mandarin comes with a dictionary of more than seven thousand characters, the most used first, each explained in English.', async () => { await h.click('.script-card:has-text("Mandarin")'); await h.scroll('#dictPanel'); await page.waitForSelector('.dch'); });
    await h.step('Search in English, in pinyin or with a character. Tap one to hear it, see what it means, how it is built from its parts, and common words that use it.', async () => { await h.type('#dictSearch', 'water'); await h.wait(600); await h.click('.dch >> nth=0'); await h.point('#dictDetail'); });
    await h.step('Korean letters are pictures of the mouth. This one, ㄱ, shows the back of the tongue touching the roof of the mouth, which makes the g sound.', async () => { await h.click('.script-card:has-text("Korean")'); await h.click('.sym >> nth=0'); });
    await h.step('Scroll down to practise writing. Trace mode shows a faint guide you can write over.', async () => { await h.click('#practiseThis'); await h.scroll('#pad', 'center'); });
    await h.step('Write the letter with your finger or mouse, then press Check to get a score.', async () => {
      // Measure the guide letter, then trace its two strokes: across the top, then down the right side.
      const g = await page.evaluate(() => { const c = document.getElementById('guide'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height; let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) if (d[(y * W + i) * 4 + 3] > 20) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        let t = 0; const mid = Math.round((x0 + x1) / 2); for (let y = y0; y < y1 && d[(y * W + mid) * 4 + 3] > 20; y++) t++; return { x0: x0 / W, y0: y0 / H, x1: x1 / W, y1: y1 / H, t: t / H }; });
      const box = await page.locator('#ink').boundingBox(), P = (x, y) => [box.x + box.width * x, box.y + box.height * y];
      const yTop = g.y0 + g.t / 2, xRight = g.x1 - g.t / 2;
      await page.mouse.move(...P(g.x0 + 0.01, yTop)); await page.mouse.down();
      await page.mouse.move(...P(xRight, yTop), { steps: 25 });
      await page.mouse.move(...P(xRight, g.y1 - 0.01), { steps: 30 }); await page.mouse.up();
      await h.click('#checkPad');
    });
    await h.step('When you are ready, take the listening quiz: hear a sound and pick the right symbol.', async () => { await h.scroll('#quizPanel'); await h.point('#quizListen'); });
    await h.sampleShot('#practice', 'Writing practice from this video');
  }
});

S('jam-forge.html', {
  title: 'Jam Forge', subtitle: 'Split-screen collabs, duets and conversations',
  intro: 'Welcome to Jam Forge. Record several clips and put them together into one video: a band playing together, a duet, or two people talking.',
  async run(h, page) {
    await h.step('Pick what you want to make. Band split screen sets up a grid where every clip plays at the same time.', () => h.click('#idea-band'));
    await h.step('Already made your videos? Join videos you already have puts them into one. Choose them, pick the order, such as by file name or date, and whether they play one after another or all at once.', async () => { await h.scroll('#joinPanel', 'start'); await h.point('#joinDrop'); await h.select('#joinOrder', 'name'); await h.point('#joinMode'); await h.select('#joinOrder', 'pick'); });
    await h.step('Sam recorded the drums and Ali the guitar, each at home. Add their clips with Add video or audio files, or drop them on the page.', async () => { await h.scroll('#recordPanel', 'center'); await h.point('label:has(#fileInput)'); await h.upload('#fileInput', ['jam-drums.webm', 'jam-guitar.webm']); await page.waitForFunction(() => document.querySelectorAll('.clip').length === 2); await h.fill('#clip-0 .name', 'Sam — drums'); await h.fill('#clip-1 .name', 'Ali — guitar'); });
    await h.step('Each of them clapped once at the start. Press Sync by clap, and the clips line up on the clap.', async () => { await h.scroll('#clipsPanel', 'start'); await h.click('#clapBtn'); await h.wait(1800); await h.point('#syncStatus'); });
    await h.step('Now record your own part. Turn on the camera, write your name, and keep Play along on, so you hear the band in your headphones while you record.', async () => { await h.scroll('#recordPanel', 'start'); await h.click('#camBtn'); await h.type('#recName', 'Vocals — Mia'); await h.point('#playAlong'); });
    await h.step('Press Record. After the count in, the band starts and you play along. Press Stop when you are done.', async () => { await h.click('#recBtn'); await h.wait(5200); await h.click('#recStopBtn'); await page.waitForFunction(() => document.querySelectorAll('.clip').length === 3); });
    await h.step('Want a talking character? Add a recorded voice and choose a frog. Its mouth moves with the sound.', async () => { await h.upload('#fileInput', 'voice.wav'); await page.waitForFunction(() => document.querySelectorAll('.clip').length === 4); await h.scroll('#clip-3', 'center'); await h.select('#clip-3 [data-f=char]', 'frog'); await h.fill('#clip-3 .name', 'Frog'); });
    await h.step('Press Play to watch all four at once.', async () => { await h.scroll('#previewPanel', 'start'); await h.click('#stopBtn'); await h.click('#playBtn'); await h.wait(3500); });
    await h.step('Taking turns keeps everyone on screen and lights up whoever is talking. It is perfect for a conversation, or a chat with a frog.', async () => { await h.click('#playBtn'); await h.click('#mode-conversation'); await h.scroll('#stage', 'center'); await h.click('#stopBtn'); await h.click('#playBtn'); await h.wait(3500); await h.click('#playBtn'); });
    await h.step('Back to At the same time. Choose a layout, such as one big clip with the others beside it.', async () => { await h.click('#mode-together'); await h.click('#layout-spotlight'); });
    await h.step('Choose a wide, tall or square video, add a title, and press Make the video. It is made on your device, in real time.', async () => { await h.scroll('#exportPanel', 'start'); await h.point('#aspect'); await h.type('#title', 'Sunday jam'); await h.click('#exportBtn'); });
    await h.skip('Skipping ahead while the video is made', () => page.waitForSelector('#downloadLink', { timeout: 180000 }));
    await h.step('Download it and share it. Your clips are kept in this browser, so you can come back and change it.', () => h.point('#downloadLink'));
    await h.sampleDownload('#downloadLink', 'Video made in this video');
  }
});

S('redact-forge.html', {
  title: 'Redact Forge', subtitle: 'Hide secrets and personal data before you share a log',
  intro: 'Welcome to Redact Forge. Before you paste a log or an error into an AI or a bug report, hide the keys, passwords and personal data in it.',
  async run(h, page) {
    await h.step('Paste a log, an error message or a config file, or open a file. Here is an example log full of keys and personal data.', () => h.click('#exampleBtn'));
    await h.step('On the right is the safe version. Every key, password, email, IP address, card number and ID number is replaced, and highlighted so you can check it.', () => h.point('#output'));
    await h.step('Below, you see what was found, and how many of each.', () => h.point('#counts'));
    await h.step('Choose how to replace things. Realistic fakes keep the log looking real.', async () => { await h.scroll('#optionsPanel', 'start'); await h.click('#style-fake'); });
    await h.step('Numbered labels keep the same value as the same label everywhere, so the log still makes sense.', () => h.click('#style-numbered'));
    await h.step('Add your own words, such as names, projects or server names, and they are hidden too.', async () => { await h.type('#words', 'shop'); await h.scroll('#mainPanel', 'start'); await h.point('#output'); });
    await h.step('Press Copy, and paste the safe text into ChatGPT, Claude or your bug report.', () => h.click('#copyBtn'));
    await h.step('When the answer comes back with the labels, paste it here, and the real values are put back, only on your device.', async () => { await h.scroll('#restorePanel', 'start'); await h.type('#restoreIn', 'The login for [EMAIL_1] fails because the database at [IP_2] refused the password.'); await h.point('#restoreOut'); });
    await h.scroll('#mainPanel', 'start');
    await h.sampleDownload('#downloadBtn', 'Cleaned log from this video');
  }
});

S('voice-forge.html', {
  title: 'Voice Forge', subtitle: 'Turn a script into a natural voice-over',
  intro: 'Welcome to Voice Forge. Paste a script, choose a voice, and download a natural voice-over as an MP3, for free and without uploading anything.',
  async run(h, page) {
    await h.step('Paste or type your script. Here is a short advert for a bakery. An empty line between paragraphs becomes a pause.', async () => { await page.waitForSelector('#lang option[value="en_US"]', { state: 'attached', timeout: 60000 }); await h.click('#exampleBtn'); });
    await h.step('Choose the language. There are more than thirty-five, from English and Swedish to Arabic, Chinese and Swahili.', () => h.point('#lang'));
    await h.step('Then pick a voice. Natural voices sound best, and fast ones are smaller to download.', async () => { await h.select('#voice', 'en_US-lessac-medium'); });
    await h.step('Press Make the voice-over. The first time, the voice is downloaded once and kept on your device, so next time it starts at once, even offline.', () => h.click('#speakBtn'));
    await h.skip('Skipping ahead while the voice downloads and speaks', () => page.waitForSelector('#resultPanel:not(.hidden)', { timeout: 300000 }));
    await h.step('Here is your voice-over. Listen to it right here.', () => h.point('#player'));
    await h.step('Download it as an MP3 or a WAV file, and use it as narration in your videos, slides or podcast.', () => h.point('#mp3Btn'));
    await h.sampleDownload('#mp3Btn', 'Voice-over made in this video');
    await h.step('Voices you have used are listed here, and you can remove them to free up space.', async () => { await h.scroll('#savedPanel', 'center'); await h.point('#saved'); });
  }
});

S('vector-forge.html', {
  title: 'Vector Forge', subtitle: 'Turn a PNG or JPG logo into a sharp SVG',
  intro: 'Welcome to Vector Forge. It turns a logo, icon or drawing saved as a picture into a sharp vector that stays crisp at any size.',
  async run(h, page) {
    await h.step('Open a PNG or JPG, drop it on the page, or paste it. Here is a small, slightly blurry logo, like one saved from a website.', async () => { await h.click('#exampleBtn'); await page.waitForSelector('#svgStage svg'); });
    await h.step('On the right is the vector version. It is made of smooth shapes instead of pixels.', () => h.point('#svgStage'));
    await h.step('Zoom in to compare. The picture gets blurry, but the vector stays sharp.', () => h.click('#zoomBtn'));
    await h.wait(1200);
    await h.click('#zoomBtn');
    await h.step('Choose a starting point: a logo, black and white, a drawing or signature, a detailed picture, or a poster effect.', async () => { await h.scroll('#settingsPanel', 'start'); await h.click('#preset-bw'); await h.wait(900); await h.click('#preset-logo'); });
    await h.step('Fewer colors give a cleaner, smaller file. Detail decides how closely it follows the edges, and Remove specks clears away dust.', () => h.point('#colors'));
    await h.step('Tick Remove the background, and the logo can sit on any color.', () => h.check('#removeBg'));
    await h.step('Every color in the vector is listed here. Click one to change it, or leave it out.', () => h.point('#swatches'));
    await h.scroll('#mainPanel', 'start');
    await h.step('Download the SVG for websites, printing or cutting machines, copy its code, or save a big PNG.', () => h.point('#downloadBtn'));
    await h.sampleDownload('#downloadBtn', 'SVG made in this video');
  }
});

S('regex-forge.html', {
  title: 'Regex Forge', subtitle: 'Test, understand and write regular expressions',
  intro: 'Welcome to Regex Forge. Regular expressions find patterns in text, like dates, emails or prices. Here you can test them, understand them, and even have one written for you.',
  async run(h, page) {
    await h.step('Type a pattern, or start from a common one. Let us pick Price.', () => h.click('#lib-6'));
    await h.step('Every match in the test text lights up instantly, and the count is shown at the top.', () => h.point('#hl'));
    await h.step('What it means explains each part of the pattern in plain English, and Match details lists every match with its groups.', async () => { await h.scroll('#detailPanel', 'start'); await h.point('#explain'); await h.wait(600); await h.point('#table'); });
    await h.step('To find and replace, type a replacement. Here we move the amount in front of the currency.', async () => { await h.scroll('#testPanel', 'start'); await h.type('#replace', '$<amount> $<currency>'); await h.point('#replaced'); });
    await h.step('Do not know how to write it? Describe what you want, in any language, and press Write the regex for me.', async () => { await h.fill('#replace', ''); await h.fill('#text', ''); await h.scroll('#aiPanel', 'start'); await h.type('#describe', 'Swedish postal codes like 123 45 or 12345, but not longer numbers'); await h.click('#writeBtn'); });
    await h.skip('Skipping ahead while the AI writes the pattern', () => page.waitForSelector('#writeBtn:not([disabled])', { timeout: 120000 }));
    await h.step('The AI writes the pattern, explains it, and loads it with example text, so you can check the matches yourself.', () => h.point('#aiOut'));
    await h.step('Finally, copy ready code for JavaScript, Python, PHP, C sharp or Java.', async () => { await h.scroll('#codePanel', 'start'); await h.click('#lang-py'); });
    await h.sampleShot('#codePanel', 'Code made in this video');
  }
});

S('policy-forge.html', {
  title: 'Policy Forge', subtitle: 'Privacy policy, cookies and disclosures for your website',
  intro: 'Welcome to Policy Forge. Find out what your website must tell its visitors, and get the privacy policy, cookie policy and banner it needs.',
  async run(h, page) {
    await h.step('First, say who runs the site, how to reach you about privacy, and where you are based.', async () => { await h.type('#siteName', 'Sunrise Bakery'); await h.type('#owner', 'Sunrise Bakery AB'); await h.type('#email', 'privacy@sunrisebakery.com'); await h.select('#country', 'SE'); await h.select('#hosting', 'Cloudflare|Cloudflare, Inc.|USA'); });
    await h.step('Then open your website, press Control U to see its code, copy it and paste it here. We use an example bakery site.', async () => { await h.scroll('#scanPanel', 'start'); await h.click('#exampleBtn'); });
    await h.step('Policy Forge finds the services hidden in the code: Google Analytics, the Meta pixel, Stripe, YouTube, Google Maps and more.', () => h.point('#foundList'));
    await h.step('Tick what the code cannot show, such as visitors from California, or a newsletter tool.', async () => { await h.scroll('#aboutPanel', 'end'); await h.check('#v-ca'); });
    await h.step('What you need lists what the law asks of this site, from a cookie banner to self-hosted fonts and a Do not sell link.', async () => { await h.scroll('#resultPanel', 'start'); await h.point('#doc'); });
    await h.step('The privacy policy is written from your answers: what you collect, why, who receives it, and the visitor’s rights.', async () => { await h.click('#tab-privacy'); await page.locator('#doc').evaluate(e => e.scrollTo({ top: 420, behavior: 'smooth' })); await h.wait(800); });
    await h.step('The cookie policy lists every cookie with who sets it and how long it lasts.', () => h.click('#tab-cookies'));
    await h.step('Cookie banner gives you ready code that blocks tracking until the visitor says yes, with Reject as easy as Accept.', () => h.click('#tab-banner'));
    await h.step('There are also terms of use, and disclosures for affiliate links, AI, an Impressum or an accessibility statement.', () => h.click('#tab-disc'));
    await h.step('Copy any document, or download it as a ready web page. Remember, it is a starting point, not legal advice.', async () => { await h.click('#tab-privacy'); await h.point('#dlHtml'); });
    await h.sampleDownload('#dlHtml', 'Privacy policy made in this video');
  }
});

S('calendar-forge.html', {
  title: 'Calendar Forge', subtitle: 'A calendar for family, school, club or work',
  intro: 'Welcome to Calendar Forge. A free calendar for your family, school, club or work, with repeating events, birthdays, reminders, holidays, printing and sharing.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('calendar-forge-v1'); } catch (e) {} });
    await page.reload(); await page.waitForTimeout(600);
    await h.step('The quickest way to add something is to type it the way you would say it. Dentist Tuesday at half past two.', async () => { await h.scroll('#calPanel', 'start'); await h.type('#quick', 'Dentist Tuesday 14:30'); await h.click('#quickForm button[type=submit]'); });
    await h.step('It understands repeats too. Football every Saturday at ten, and swimming every Monday and Wednesday at five.', async () => { await h.type('#quick', 'Football every Saturday 10am'); await page.press('#quick', 'Enter'); await h.wait(600); await h.type('#quick', 'Swimming every Mon and Wed 5pm'); await page.press('#quick', 'Enter'); });
    await h.step('Birthdays repeat every year and go into the Birthdays calendar.', async () => { await h.type('#quick', 'Grandma birthday 3 January'); await page.press('#quick', 'Enter'); await h.wait(800); await h.point('#view'); });
    await h.step('For more detail, press Event. Choose the calendar, a reminder, whether it repeats, a place and notes. Tick countdown to count the days to something you look forward to.', async () => { await h.click('#newBtn'); await h.type('#fTitle', 'Summer holiday'); await page.check('#fAllDay'); await page.evaluate(() => document.getElementById('fAllDay').dispatchEvent(new Event('change'))); const y = new Date().getFullYear() + 1; await page.fill('#fDate', y + '-07-10'); await page.fill('#fEndDate', y + '-07-24'); await h.select('#fCal', 'family'); await h.point('#fRemind'); await h.click('#fCount'); await h.click('#fSave'); });
    await h.step('The countdown shows at the side. Here you can also turn calendars on and off, give them colours, and add public holidays and week numbers.', async () => { await h.scroll('#sidePanel', 'start'); await h.point('#counts'); await h.select('#holCountry', 'GB'); await h.click('#weekNo'); });
    await h.step('Switch between month, week, agenda and the whole year.', async () => { await h.scroll('#calPanel', 'start'); await h.click('[data-view=week]'); await h.wait(900); await h.click('[data-view=agenda]'); await h.wait(900); await h.click('[data-view=year]'); await h.wait(900); await h.click('[data-view=month]'); });
    await h.sampleShot('#calPanel', 'Calendar made in this video');
    await h.step('Print this month, a week, or the whole year as a wall calendar, with your events and holidays.', async () => { await h.scroll('#printBtn', 'center'); await h.click('#printBtn'); await h.select('#pWhat', 'year'); await h.point('#pGo'); await h.click('#pCancel'); });
    await h.step('Download everything as an ics file for your phone, Google, Outlook or Apple Calendar, so reminders work even when this page is closed. You can import their calendars here too.', async () => { await h.point('#icsBtn'); await h.point('label[for=icsFile]'); });
    await h.step('Share one calendar as a link, like your team’s training times, or sync with your phone. The events go straight from one device to the other.', async () => { await h.point('#shareBtn'); await h.point('#syncBtn'); });
  }
});

S('timer-forge.html', {
  title: 'Timer Forge', subtitle: 'Interval, countdown and stopwatch timer with beeps, voice and music',
  intro: 'Welcome to Timer Forge. A timer for workouts, studying, meditation and everyday life, with beeps, a voice coach and music.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('miga-timer-v1'); } catch (e) {} });
    await h.step('Pick a ready made timer: Tabata, HIIT, every minute on the minute, boxing rounds, running, study blocks, meditation, box breathing, or everyday ones like brushing teeth.', async () => { await h.scroll('#setupPanel', 'start'); await h.point('#presets'); await h.click('[data-preset=tabata]'); });
    await h.step('Or set your own. Get ready time, work, rest, rounds and sets. The countdown, stopwatch and routine tabs work the same way.', async () => { await h.scroll('#settingsPanel', 'start'); await h.point('#ivWork'); await h.point('#ivRounds'); });
    await h.step('Choose the sounds. A beep every minute, three, two, one before each change, a warning before the end, and a voice coach that says work, rest and the next exercise.', async () => { await h.scroll('#soundPanel', 'start'); await h.select('#every', '60'); await h.point('#count3'); await h.point('#voice'); });
    await h.step('Add music, made on your device. Workout beats, running, lo-fi study, calm piano or ambient, or open your own music file. It gets quieter for every beep and during rests.', async () => { await h.click('[data-music=beat]'); await h.point('#bpm'); });
    await h.step('Press Start. Green means work, blue means rest, and the bar shows every round still to come.', async () => { await h.scroll('#timerPanel', 'start'); await h.click('#startBtn'); await h.wait(2500); });
    await h.skip('Skipping ahead to a rest', () => page.evaluate(() => { window.TimerForge.speed(12); return new Promise(r => { const t = setInterval(() => { if (window.TimerForge.state().seg === 'Rest') { clearInterval(t); window.TimerForge.speed(1); document.getElementById('startBtn').click(); r(); } }, 50); }); }));
    await h.step('Here it is paused in a rest. Skip, go back or pause at any time. Full screen shows the time big enough to read from across the room, and the screen stays on.', async () => { await h.point('#skipBtn'); await h.point('#fsBtn'); });
    await h.sampleShot('#display', 'Tabata timer from this video');
    await h.step('Save your timer under My timers, or copy a link to share it with your training partner or class.', async () => { await h.scroll('#saveMine', 'center'); await h.point('#saveMine'); await h.point('#shareBtn'); });
    await h.step('Timing a race? Open the Race tab, add the runners, and press Start once. Then press the one big Finish button each time someone crosses the line, or switch to a stop button for every runner.', async () => { await h.click('#resetBtn'); await h.scroll('#settingsPanel', 'start'); await h.click('#mode-race'); await h.click('#numberRunners'); await h.point('#raceEach'); await h.scroll('#timerPanel', 'start'); await h.click('#startBtn'); for (let i = 0; i < 4; i++) { await h.wait(500); await h.click('#finishBtn'); } });
    await h.step('You get places, times and the gap to the winner. Pick who each finisher was, and download the results.', async () => { await h.scroll('#raceResults', 'center'); await page.selectOption('select[data-fin="0"]', '3'); await h.point('#raceCsvBtn'); });
    await h.step('Relays, head-start races and personal bests are there too. For school, the class circuit tells every group which station to go to next.', async () => { await h.scroll('#setupPanel', 'start'); await h.click('[data-preset=circuit]'); await h.scroll('#timerPanel', 'start'); await h.click('#startBtn'); await h.wait(1500); await h.point('#board'); await h.click('#startBtn'); });
    await h.step('Under Games there is a chess clock and a turn timer for board games and quizzes. Kids timers show a shrinking disc, and the big screen window puts the clock on a TV or projector.', async () => { await h.scroll('#setupPanel', 'start'); await h.click('[data-preset=blitz]'); await h.scroll('#timerPanel', 'start'); await h.click('#chessB'); await h.wait(1200); await h.click('#chessA'); await h.wait(800); });
  }
});

S('focus-forge.html', {
  title: 'Focus Forge', subtitle: 'A Pomodoro focus timer',
  intro: 'Welcome to Focus Forge. Work in focused sessions with short breaks, and watch your focus time add up.',
  async run(h, page) {
    await h.step('First, write what you want to get done, guess how many sessions it needs, and press Add.', async () => { await h.type('#taskName', 'Finish the history essay'); await h.fill('#taskEst', '3'); await h.click('#taskAddBtn'); });
    await h.step('Pick a session length. Twenty five minutes of focus and a five minute break is the classic Pomodoro.', async () => { await h.scroll('#settingsPanel', 'start'); await h.click('#preset-0'); });
    await h.step('Choose a calm background sound. Rain and noise are made on your device, nothing is streamed.', async () => { await h.click('#sound-rain'); await h.point('#vol'); });
    await h.step('Press Start. The ring counts down, and the tab title shows the time left, even in another tab.', async () => { await h.scroll('#timerPanel', 'start'); await h.click('#startBtn'); await h.wait(1500); });
    await h.skip('Skipping ahead to the end of the session', () => page.evaluate(() => { const real = Date.now.bind(Date), jump = 25 * 60 * 1000; Date.now = () => real() + jump; }));
    await h.wait(800);
    await h.step('When the session ends you hear a chime, the session is counted on your task, and your break begins.', () => h.point('#tasks'));
    await h.step('Your focus minutes, sessions and day streak are saved only in this browser, with a chart of the last seven days.', () => h.scroll('#statsPanel', 'start'));
    await h.sampleShot('#statsPanel', 'Focus stats from this video');
    await h.step('Below are tips for focusing better, and how to use your sessions for studying.', () => h.scrollBy(500));
  }
});

S('memory-forge.html', {
  title: 'Memory Forge', subtitle: 'Memory training with levels, cards and a clock',
  intro: 'Welcome to Memory Forge. Train your memory with number and symbol cards and other games, level by level.',
  async run(h, page) {
    const answer = async () => {
      const ids = await page.evaluate(() => (window.__memSeq || []).map(v => { const b = [...document.querySelectorAll('#palette button')].find(x => x.textContent === v); return b ? '#' + b.id : null; }));
      for (const id of ids) if (id) await h.click(id);
    };
    const remember = () => page.evaluate(() => { window.__memSeq = [...document.querySelectorAll('#studyCards .mcard span:not(.ix)')].map(s => s.textContent); });
    await h.step('Choose a game. Number cards, symbol cards, a mix of both, the chimp test, pairs, n-back, sequences and word lists each train a different kind of memory.', () => h.point('#modes'));
    await h.step('Pick Number cards, then choose with or without a clock. Without a clock you can look at the cards for as long as you like.', async () => { await h.click('#mode-numbers'); await h.click('#timedOff'); });
    await h.step('There are thirty levels, and you can pick any of them. Each one adds cards and takes away time, and stars show which levels you have passed.', () => h.point('#levels'));
    await h.step('Press Start and memorise the cards from left to right.', async () => { await h.click('#startBtn'); await remember(); });
    await h.step('When you are ready, press I have memorised them, and put the cards back in order with the keypad.', async () => { await h.click('#readyBtn'); await answer(); });
    await h.step('Check shows which cards were right, your stars, and a button for the next level.', () => h.click('#checkBtn'));
    await h.step('In Custom you decide how many numbers and how many symbols there are, how long each card is shown, and how long you have to answer.', async () => {
      await h.click('#tabCustom'); await h.click('#mode-mixed'); await h.click('#timedOn');
      await h.fill('#c_numCount', '4'); await h.fill('#c_symCount', '3'); await h.fill('#c_studySec', '1.5'); await h.fill('#c_recallSec', '60');
    });
    await h.step('With the clock on, the cards hide by themselves when the time bar runs out.', async () => { await h.click('#startBtn'); await remember(); });
    await h.skip('Skipping ahead to the answer', () => page.waitForSelector('#palette', { timeout: 30000 }));
    await h.step('Now tap the numbers and symbols in the right order before the answer clock runs out.', answer);
    await h.step('Every card is checked, and your result is added to your progress.', () => h.click('#checkBtn'));
    await h.sampleShot('#playPanel', 'Memory game result from this video');
    await h.step('Your levels, day streak and a chart of your games are saved only in this browser.', () => h.scroll('#stats', 'center'));
    await h.step('Below them is a guide to the techniques memory champions use: the memory palace, stories, pegs, the Major system, names and faces, and a four week plan to master them.', () => h.scroll('#techniques', 'start'));
    await h.step('Practise with the trainers. Write the spots of a route you know, press Random words and Place them, then picture each word at its spot.', async () => { await h.scroll('#palaceTrainer', 'start'); await h.click('#palRandom'); await h.click('#palPlace'); });
    await h.step('The Major system trainer turns any number into picture words, and the review planner puts your next reviews in your calendar.', async () => { await h.scroll('#majorTrainer', 'start'); await h.fill('#majNum', '31415926'); });
  }
});

S('flashcard-forge.html', {
  title: 'Flashcard Forge', subtitle: 'Remember anything with spaced repetition',
  intro: 'Welcome to Flashcard Forge. Make flashcards in seconds and remember them for good.',
  async run(h) {
    await h.step('Create a deck. You can type cards, paste a list, or let the AI write them from your notes.', () => h.click('#newDeck'));
    await h.step('Here we paste a list of Swahili words, one card per line.', async () => { await h.click('[data-tab=edit]'); await h.click('summary:has-text("Paste many")'); await h.type('#bulk', 'habari - hello\nasante - thank you\nkaribu - welcome\nrafiki - friend\nchakula - food\nmaji - water', { visible: 40 }); await h.click('#bulkAdd'); });
    await h.step('Now study. Tap the card to see the answer.', async () => { await h.click('[data-tab=study]'); await h.click('#flash'); });
    await h.step('Then say how well you remembered it. Cards you know come back later, and cards you forget come back sooner.', () => h.click('[data-g="2"]'));
    await h.step('Test yourself with multiple choice or typed answers, and export your deck to Anki, Quizlet or Excel.', async () => { await h.click('[data-tab=test]'); await h.click('#mcTest'); });
    await h.click('[data-tab=share]');
    await h.sampleDownload('#expCsv', 'Deck made in this video (CSV)');
  }
});

S('audio-forge.html', {
  title: 'Audio Forge', subtitle: 'Trim, fade and convert audio privately',
  intro: 'Welcome to Audio Forge. Edit audio right in your browser. Your files never leave your device.',
  async run(h, page) {
    await h.step('Open an audio or video file, or record from your microphone. Here we open a podcast intro.', () => h.upload('#file', 'voice.wav'));
    await page.waitForSelector('#editor:not(.hidden)');
    await h.step('Drag across the waveform to select a part. Let us cut off the “umm” at the start.', async () => {
      const b = await page.locator('#wave').boundingBox(); await h.point('#wave');
      await page.mouse.move(b.x + b.width * 0.13, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.99, b.y + b.height / 2, { steps: 20 }); await page.mouse.up();
    });
    await h.step('Press Keep selection to trim everything else away.', () => h.click('#trim'));
    await h.step('Add a fade in and a fade out, and make the voice as loud as possible with Normalise.', async () => { await h.click('#fadeIn'); await h.click('#fadeOut'); await h.click('#normalize'); });
    await h.step('Finally choose MP3 or WAV, and download.', () => h.point('#export'));
    await h.sampleDownload('#export', 'Edited audio from this video');
  }
});

// ---------------------------------------------------------------- AI generators
const enabled = sel => sel + ':not([disabled])';
async function saveFrameHtml(h, page, frameSel, label) {
  const html = await page.locator(frameSel).evaluate(f => f.srcdoc || (f.contentDocument && f.contentDocument.documentElement.outerHTML) || '');
  if (html && html.length > 200) await h.sampleFile(html.startsWith('<!') ? html : '<!doctype html>' + html, '.html', label);
}

S('website-builder.html', {
  title: 'Website Builder', subtitle: 'A complete multi-page website from one brief',
  intro: 'Welcome to Website Builder. Describe your business, and get a complete multi page website you can publish.',
  async run(h, page) {
    await h.step('Describe the business in a few sentences: what you sell, who your customers are, and the feeling you want.', () => h.type('#brief', 'Sunrise Bakery is a warm neighbourhood bakery in Nairobi. We bake sourdough, rye and seeded bread every morning with local flour, and sell cakes and good coffee. Our customers are families and office workers. Style: friendly, fresh and golden.', { visible: 110 }));
    await h.step('Add your contact details so the site is ready to use.', async () => { await h.type('#bizName', 'Sunrise Bakery'); await h.type('#bizPhone', '+254 700 123 456'); });
    await h.step('Choose pictures and features such as a booking form, then press Draft the site.', async () => { await h.point('input[name=imageMode][value=stock]'); await h.click('#draftBtn'); });
    await h.skip('Skipping ahead while the AI designs every page', () => page.waitForSelector(enabled('#downloadBtn'), { timeout: 400000 }));
    await h.step('Here is your website. Look through every page in the preview.', () => h.scroll('#preview', 'center'));
    await h.step('Want a change? Type it in plain words, like add a photo gallery, and press Apply change.', () => h.point('#refineInput'));
    await h.step('When you are happy, download all the pages, or publish them straight to free hosting.', () => h.point('#downloadBtn'));
    await saveFrameHtml(h, page, '#preview', 'Website made in this video');
  }
});

S('game-forge.html', {
  title: 'Game Forge', subtitle: 'Turn an idea into a playable game',
  intro: 'Welcome to Game Forge. Describe a game, and play it in your browser a minute later.',
  async run(h, page) {
    await h.step('Describe the game you want: the hero, the goal, the controls and the style.', () => h.type('#brief', 'A cheerful platformer where a little baker jumps across floating cakes to collect golden croissants and avoid angry wasps. Arrow keys to move and space to jump. Three levels that get faster.', { visible: 100 }));
    await h.step('Pick a genre and the features you want, like sound effects and touch controls for phones. Then press Generate game.', async () => { await h.select('#genre', 'platformer'); await h.click('#draftBtn'); });
    await h.skip('Skipping ahead while the AI builds the game', () => page.waitForSelector(enabled('#downloadBtn'), { timeout: 400000 }));
    await h.step('Your game is ready. Press start and play it right here.', async () => {
      await h.scroll('#preview', 'center');
      const game = page.frameLocator('#preview');
      const start = game.locator('button, [role=button], .btn').filter({ hasText: /start|play|begin/i }).first();
      if (await start.count().catch(() => 0)) { const fb = await page.locator('#preview').boundingBox(), bb = await start.boundingBox(); if (bb) await page.evaluate(([x, y]) => { window.__tv.cursor(x, y); window.__tv.click(x, y); }, [bb.x + bb.width / 2, bb.y + bb.height / 2]); await start.click({ timeout: 5000 }).catch(() => {}); }
      else await h.click('#preview');
      await page.locator('#preview').focus().catch(() => {});
    });
    await h.step('Use the arrow keys to move and the space bar to jump. Collect the croissants and dodge the wasps.', async () => {
      const frame = page.frame({ url: /about:srcdoc/ }) || page.mainFrame();
      for (const k of ['ArrowRight', 'Space', 'ArrowRight', 'ArrowRight', 'Space', 'ArrowRight', 'ArrowLeft', 'Space', 'ArrowRight']) { await page.keyboard.down(k); await h.wait(420); await page.keyboard.up(k); await h.wait(120); }
    });
    await h.step('To change it, type a request like make it harder, or use the quick buttons. Then download the finished game.', () => h.point('#refineInput'));
    await h.sampleDownload('#downloadBtn', 'Game made in this video');
  }
});

S('3d-game-forge.html', {
  title: '3D Game Forge', subtitle: 'Make a 3D game from one sentence',
  intro: 'Welcome to 3D Game Forge. Describe a 3D game, play it straight away, then change anything you like.',
  async run(h, page) {
    const hold = async (key, ms) => { await page.keyboard.down(key); await h.wait(ms); await page.keyboard.up(key); };
    const play = async () => { await h.click('#stage button', { force: true }); await h.wait(400); };
    await h.step('Describe the game you want in one sentence. Here, a fox collects gems in a snowy forest at night while ghosts chase it.', () => h.fill('#prompt', 'A fox collects glowing gems in a snowy forest at night while friendly ghosts chase it'));
    await h.step('Press Make my 3D game. The AI picks the kind of game, the world, the hero, the enemies and the rules.', () => h.click('#makeBtn'));
    await h.skip('Skipping ahead while the AI designs the game', () => page.waitForFunction(() => /ready|Could not|did not/.test(document.querySelector('#status').textContent), null, { timeout: 180000 }));
    await h.step('Press Play. The arrow keys or W A S D move, Space jumps, and on a phone you get buttons on the screen.', async () => { await play(); await hold('w', 1800); await hold('a', 500); await hold('w', 1500); });
    await h.step('Or start from a template. The endless runner has three lanes: jump the hurdles and dodge the walls.', async () => { await h.click('#tpl-runner'); await play(); await hold('ArrowLeft', 150); await h.wait(1200); await hold(' ', 200); await h.wait(1500); await hold('ArrowRight', 150); await h.wait(1200); });
    await h.step('The kart racer has rivals, laps and boost stars. There are also a first-person maze, a platformer and an arena.', async () => { await h.click('#tpl-racer'); await play(); await hold('ArrowUp', 4500); });
    await h.step('Change the world, the time of day, the hero and the enemies from the menus, and tune speed, jumping and enemies with sliders.', async () => { await h.click('#tpl-explore'); await h.select('#f_env', 'candy'); await h.select('#f_player', 'ball'); await h.select('#f_enemy', 'ghost'); });
    await h.step('Paint your own level: pick a tile such as a wall, then click or drag on the grid. The game restarts with your level.', async () => {
      await h.click('#tile-5'); const g = await page.locator('#grid').boundingBox();
      await page.mouse.move(g.x + g.width * 0.2, g.y + g.height * 0.35); await page.mouse.down(); await page.mouse.move(g.x + g.width * 0.7, g.y + g.height * 0.35, { steps: 12 }); await page.mouse.up(); await h.wait(800);
    });
    await h.scroll('#stage', 'center');
    await h.step('Copy a share link that holds the whole game, or download it as one HTML file that works on any website.', () => h.point('#shareBtn'));
    await h.sampleDownload('#dlBtn', '3D game made in this video');
  }
});

S('app-forge.html', {
  title: 'App Forge', subtitle: 'Build a small app that works on any phone',
  intro: 'Welcome to App Forge. Describe an app, and get it built as an app people can install on their phone.',
  async run(h, page) {
    await h.step('Choose what you want to build. Here we make an installable web app.', () => h.click('#modeWebBtn'));
    await h.step('Give it a name and describe what it should do.', async () => { await h.type('#appName', 'Bake Timer'); await h.type('#appBrief', 'A kitchen timer app for bakers with three named timers running at once, big buttons, a loud alarm and a list of favourite bake times that is remembered between visits.', { visible: 90 }); });
    await h.step('Pick a theme colour, then press Generate app.', () => h.click('#generateBtn'));
    await h.skip('Skipping ahead while the AI builds the app', () => page.waitForSelector(enabled('#downloadBtn'), { timeout: 400000 }));
    await h.step('The app runs in the preview. Try it out, and ask for changes in plain words.', () => h.scroll('#previewFrame', 'center'));
    await h.step('Download it as a zip, ready to put online or install.', () => h.point('#downloadBtn'));
    await saveFrameHtml(h, page, '#previewFrame', 'App made in this video');
  }
});

S('cartoon-forge.html', {
  title: 'Cartoon Forge', subtitle: 'An animated story from your idea',
  intro: 'Welcome to Cartoon Forge. Describe a story, and watch it come to life as an animated cartoon.',
  async run(h, page) {
    await h.step('Choose a style, the length, the format and who it is for.', async () => { await h.select('#duration', '30'); await h.point('#style'); });
    await h.step('Describe the characters, the setting and what happens.', () => h.type('#brief', 'A small orange cat named Mimi wants to reach the moon. She builds a cardboard rocket with her friend, a clever blue bird, counts down from three and flies past the stars, then waves at the moon and comes home for dinner.', { visible: 100 }));
    await h.step('Press Generate cartoon.', () => h.click('#generateBtn'));
    await h.skip('Skipping ahead while the AI animates the cartoon', () => page.waitForSelector(enabled('#downloadBtn'), { timeout: 400000 }));
    await h.step('Here is the cartoon, with captions and narration. Press Replay to watch it again.', () => h.scroll('#preview', 'center'));
    await h.wait(6000);
    await h.step('Refine any scene in plain words, then record it as a video or download it.', () => h.point('#saveVideoBtn'));
    await h.sampleDownload('#downloadBtn', 'Cartoon made in this video');
  }
});

S('logo-forge.html', {
  title: 'Logo Forge', subtitle: 'A logo, favicon and brand kit',
  intro: 'Welcome to Logo Forge. Describe your business, and get a logo and a brand kit.',
  async run(h, page) {
    await h.step('Describe the business and the feeling you want, and add its name.', async () => { await h.type('#brief', 'A warm neighbourhood bakery that bakes fresh sourdough every morning. Friendly, golden and simple.', { visible: 70 }); await h.type('#bizName', 'Sunrise Bakery'); });
    await h.step('Press Generate a logo and brand kit.', () => h.click('#brandKitBtn'));
    await h.skip('Skipping ahead while the AI designs the logo', () => page.waitForSelector('#resultCard:visible', { timeout: 300000 }));
    await h.step('Here is your logo with colours, fonts and a small icon for your website tab.', () => h.scroll('#resultCard', 'center'));
    await h.sampleShot('#resultCard', 'Logo made in this video');
    await h.step('Download the files you need: the logo, the favicon and the brand kit.', () => h.point('#resultCard button >> nth=0'));
  }
});

S('slide-forge.html', {
  title: 'Slide Forge', subtitle: 'A PowerPoint presentation from a brief',
  intro: 'Welcome to Slide Forge. Describe a presentation, and download it as a PowerPoint file.',
  async run(h, page) {
    await h.step('Describe the presentation: the topic, the audience and the goal.', () => h.type('#pptxBrief', 'A short pitch to local offices about Sunrise Bakery’s new breakfast delivery: fresh bread, pastries and coffee delivered by 8 am, with weekly plans and a free trial week.', { visible: 90 }));
    await h.step('Choose how many slides and a colour theme. Then press Plan slides with AI.', async () => { await h.fill('#slideCountInput', '6'); await h.click('#planBtn'); });
    await h.skip('Skipping ahead while the AI plans the slides', () => page.waitForFunction(() => document.querySelectorAll('#slidesList > *').length > 2, null, { timeout: 300000 }));
    await h.step('Every slide appears here. Edit the titles and points, reorder them, or add photos.', () => h.scroll('#slidesList', 'start'));
    await h.step('Press Build and download to get your PowerPoint file.', () => h.point('#buildBtn'));
    await h.sampleDownload('#buildBtn', 'Presentation made in this video');
  }
});

S('bot-forge.html', {
  title: 'Bot Forge', subtitle: 'A chat helper for your website',
  intro: 'Welcome to Bot Forge. It makes a chat helper that answers your customers’ questions on your website.',
  async run(h, page) {
    // The widget calls Gemini with the site owner's key. For the video, a placeholder key is used and the
    // widget's requests are answered through MigaBuilder's own Gemini proxy.
    await h.ctx.route(/generativelanguage\.googleapis\.com/, async route => {
      try {
        const b = JSON.parse(route.request().postData() || '{}');
        const sys = ((b.systemInstruction || b.system_instruction || {}).parts || []).map(x => x.text).join('\n');
        const convo = (b.contents || []).map(c => (c.role === 'model' ? 'Assistant: ' : 'Visitor: ') + (c.parts || []).map(x => x.text).join(' ')).join('\n');
        const r = await fetch('https://migabuilder-gemini.makmurphy69.workers.dev', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://migabuilder.com' }, body: JSON.stringify({ model: 'gemini-3.5-flash', systemPrompt: sys, userPrompt: convo + '\nAssistant:' }) });
        route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: await r.text() });
      } catch (e) { console.log('   bot route error:', e.message); route.fulfill({ status: 500, body: '{}' }); }
    });
    await h.step('Enter your business name and a short description.', async () => { await h.type('#bizName', 'Sunrise Bakery'); await h.type('#bizDesc', 'Neighbourhood bakery in Nairobi with fresh bread, cakes and coffee.', { visible: 40 }); });
    await h.step('The bot runs on your own website, so it uses your own free Gemini key. Paste it here. In this video we use a demo key.', () => h.type('#apiKey', 'DEMO-KEY-FOR-THIS-VIDEO', { visible: 23 }));
    await h.step('Now the important part: everything the bot should know, like opening hours, prices and delivery.', () => h.type('#knowledge', 'Open Monday to Saturday 7:00 to 18:00, Sunday 8:00 to 14:00. Sourdough 350 KES, carrot cake 450 KES a slice. Free delivery within 3 km for orders over 1,000 KES. Children’s baking class on Saturdays at 10:00.', { visible: 90 }));
    await h.step('Set a welcome message and a colour, then press Build widget preview.', async () => { await h.type('#welcomeMsg', 'Hi! Ask me about our bread, hours or delivery.'); await h.click('#buildBtn'); });
    const frame = () => page.frames().find(f => f !== page.mainFrame() && f.url() === 'about:blank') || page.frames()[1];
    await h.step('Test it like a customer would. Open the chat and ask a question.', async () => {
      const f = frame(); await f.locator('button').last().click(); await h.wait(700);
      const input = f.locator('input, textarea').first(); await input.pressSequentially('Do you deliver, and when do you open on Sunday?', { delay: 30 }); await input.press('Enter');
    });
    await h.skip('Waiting for the bot to answer', () => page.waitForFunction(() => { const fr = [...document.querySelectorAll('iframe')].map(i => i.contentDocument).filter(Boolean); return fr.some(d => { const after = (d.body.innerText.split('open on Sunday?')[1] || '').replace(/…|Send|Type a message/g, '').trim(); return after.length > 25; }); }, null, { timeout: 120000 }).catch(() => {}));
    await h.step('The bot answers from your information only. When you are happy, copy the embed code into your website.', () => h.point('#copyBtn'));
    const file = await h.sampleDownload('#downloadBtn', 'Chat widget made in this video');
    const fs = await import('node:fs'); fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('DEMO-KEY-FOR-THIS-VIDEO', 'YOUR-GEMINI-API-KEY'));
  }
});

S('code-forge.html', {
  title: 'Code Forge', subtitle: 'Learn Python and JavaScript step by step',
  intro: 'Welcome to Code Forge. Learn to code in Python or JavaScript, one small lesson at a time.',
  async run(h, page) {
    await h.step('Choose Python or JavaScript, and start with the first lesson.', () => h.click('#langPython'));
    await h.step('Each lesson explains one idea, and gives you a small task. Write your code in the editor.', () => h.point('#codeEditor'));
    await h.step('Press Run and check. You see the output, and whether you solved the task.', () => h.click('#runBtn'));
    await h.skip('Starting Python in the browser', () => page.waitForSelector('#resultBanner:visible, #outputPre:not(:empty)', { timeout: 120000 }).catch(() => {}));
    await h.step('Stuck? Use a hint, or ask the AI to explain your code in simple words.', () => h.point('#hintBtn'));
    await h.sampleShot('main', 'Lesson from this video');
  }
});

// ---------------------------------------------------------------- images & design
S('file-forge.html', {
  title: 'Image Forge', subtitle: 'Convert, resize and compress images',
  intro: 'Welcome to Image Forge. Convert, resize and compress many images at once, privately.',
  async run(h) {
    await h.step('Choose your images, or drag them onto the page. Here is a large landscape photo.', () => h.upload('#fileInput', 'landscape.jpg'));
    await h.step('Pick the new format. WebP makes much smaller files for websites.', () => h.select('#formatSelect', 'image/webp'));
    await h.step('Set the quality, and a maximum size if you want to shrink the image. Each file shows how much smaller it gets.', async () => { await h.point('#qualitySlider'); await h.select('#maxDimension', '1280'); await h.point('.file-row .file-size'); });
    await h.step('Press Compare to see the original and the new version side by side. Drag across the picture to check the quality.', async () => { await h.click('.cmp-btn'); await h.page.waitForFunction(() => /→/.test(document.getElementById('compareSizes').textContent), null, { timeout: 20000 }); await h.point('#compareStage'); });
    await h.page.locator('#zipOutput').setChecked(false).catch(() => {});
    await h.step('Press Convert and download. Location data and other hidden details are removed too.', () => h.scroll('#convertBtn', 'center'));
    await h.sampleDownload('#convertBtn', 'Converted image from this video');
  }
});

S('background-forge.html', {
  title: 'Background Forge', subtitle: 'Remove image backgrounds privately',
  intro: 'Welcome to Background Forge. It removes the background from a picture, right in your browser.',
  async run(h) {
    await h.step('Choose an image with a clear subject.', () => h.upload('#photo', 'portrait.png'));
    await h.step('Adjust the removal strength if you need to, then press Remove background.', async () => { await h.point('#tolerance'); await h.click('#remove'); });
    await h.wait(1500);
    await h.step('The background is now transparent. Check the edges, and download the PNG.', () => h.point('#download'));
    await h.sampleDownload('#download', 'Cut-out made in this video');
  }
});

S('image-studio.html', {
  title: 'Image Studio', subtitle: 'Backgrounds, collages, memes and thumbnails',
  intro: 'Welcome to Image Studio. Change backgrounds, and make collages, memes and thumbnails.',
  async run(h) {
    await h.step('Choose a picture. Then choose how to find the background, and what to do with it.', async () => { await h.upload('#images', 'portrait.png'); await h.select('#bgMethod', 'colour'); });
    await h.step('Here we replace the background with a warm colour.', async () => { await h.select('#bgAction', 'replace'); await h.page.locator('#replaceColor').evaluate(e => { e.value = '#f4b860'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await h.click('#applyBackground'); });
    await h.wait(1500);
    await h.step('The other tabs make collages, memes and YouTube thumbnails.', () => h.point('button:has-text("Meme")'));
    await h.step('The Upscale tab makes a small or blurry picture bigger and sharper, with AI that runs on your device.', async () => { await h.click('.tab[data-mode="upscale"]'); await h.select('#upMethod', 'ai2'); });
    await h.step('Press Upscale image. The first time, a small AI model downloads. Your picture is never uploaded.', () => h.click('#makeUpscale'));
    await h.skip('Skipping ahead while the AI sharpens the picture', () => h.page.waitForFunction(() => /Sharpened to/.test(document.querySelector('#upProgress').textContent), null, { timeout: 600000 }));
    await h.step('Done: the picture is twice as big, with crisp edges. Choose AI sharpen 4× for photos.', () => h.point('#upProgress'));
    await h.step('Download the finished picture.', () => h.point('#download'));
    await h.sampleDownload('#download', 'Picture made in this video');
  }
});

S('picture-forge.html', {
  title: 'Picture Forge', subtitle: 'Turn words into an original picture',
  intro: 'Welcome to Picture Forge. Describe any picture, pick a look and a shape, and Google Gemini paints it for you. Then change it with plain words.',
  async run(h, page) {
    await h.step('Step one: describe your picture. Say what is in it, where it is, and the mood. Short idea? Improve my words writes a fuller description for you.', async () => { await h.type('#prompt', 'A tiny red cottage beside a frozen lake at blue hour, warm golden light in the windows, snowy pine trees reflected in the ice.', { visible: 60 }); await h.point('#improveBtn'); });
    await h.step('Step two: pick a look, like photo, watercolour, storybook, anime or 3D clay.', () => h.click('#styles .chip:nth-child(4)'));
    await h.step('Step three: pick a shape. Square for posts, Story for phones, Wide for screens and videos.', () => h.click('#shapes .chip:nth-child(8)'));
    await h.step('You can also add your own photos, to edit them or to keep the same person, pet or product in a new scene.', () => h.point('#drop'));
    await h.step('More options holds the size, the AI model, framing, light, colours, and how many versions to make.', async () => { await h.click('#more summary'); await h.point('#quality'); });
    await h.step('Step four: pictures are made with your own Gemini key from Google AI Studio. Google charges a few cents for each picture, and you get every size and several versions.', async () => { await h.click('#more summary'); await h.point('#keyBox a'); });;
    await h.step('Paste the key here and press Test. The key goes straight from your browser to Google, never to MigaBuilder. The full step by step guide is at the bottom of the page.', () => h.point('#apiKey'));
    await h.step('Now press Make my picture. For this walkthrough we show a sample, so no AI credit is spent.', async () => { await h.point('#generateBtn'); await page.evaluate(() => window.pictureForgeDemo()); });
    await h.wait(800);
    await h.step('Here is your picture. Not quite right? Tell it what to change, and everything else stays the same.', async () => { await h.point('#result'); await h.type('#changeText', 'make it night with stars'); });
    await h.step('Press Change it.', async () => { await h.point('#changeBtn'); await page.evaluate(() => window.pictureForgeDemo('night')); });
    await h.wait(900);
    await h.step('Pick PNG, JPG or WebP, and press Download. Copy puts it on your clipboard, and Edit in Image Studio adds text, memes or a new background.', () => h.select('#format', 'png'));
    await h.sampleDownload('#downloadBtn', 'Picture made in this video');
    await h.step('Every picture you make is kept under Your recent pictures, only in this browser.', () => h.point('#galleryWrap'));
    await h.step('And the help section explains how to get your own Gemini key, how downloading works, and what pictures cost.', async () => { await h.click('#keyGuide summary'); await h.point('#keyGuide .big-link'); });
  }
});

S('design-forge.html', {
  title: 'Design Forge', subtitle: 'Thumbnails, memes and collages',
  intro: 'Welcome to Design Forge. Make thumbnails, social posts and collages in seconds.',
  async run(h) {
    await h.step('Choose the size, for example a YouTube thumbnail.', () => h.select('#preset', '1280,720'));
    await h.step('Add up to nine images and a headline.', async () => { await h.upload('#images', ['drawing-house.png', 'drawing-rocket.png', 'drawing-cat.png']); await h.type('#headline', 'Our art week!'); });
    await h.step('Pick a layout and a text colour, then press Create design.', async () => { await h.select('#layout', 'grid'); await h.click('#render'); });
    await h.step('Download your design as a picture.', () => h.point('#save'));
    await h.sampleDownload('#save', 'Design made in this video');
  }
});

S('paint-forge.html', {
  title: 'Paint Forge', subtitle: 'Edit images with layers',
  intro: 'Welcome to Paint Forge. A layered image editor that runs in your browser.',
  async run(h, page) {
    const canvas = async () => { const hs = await page.locator('canvas').evaluateAll(cs => cs.map((c, i) => { const r = c.getBoundingClientRect(); return [r.width * r.height, i]; })); hs.sort((a, b) => b[0] - a[0]); return page.locator('canvas').nth(hs[0][1]); };
    const draw = async (pts) => { const c = await canvas(); const b = await c.boundingBox(); await page.mouse.move(b.x + b.width * pts[0][0], b.y + b.height * pts[0][1]); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 12 }); await page.mouse.up(); };
    await h.step('Pick a tool from the toolbar. Let us draw a rectangle.', async () => { await h.click('button:has-text("Rectangle")'); await draw([[0.2, 0.25], [0.55, 0.6]]); });
    await h.step('Now an ellipse, and some free drawing with the brush.', async () => { await h.click('button:has-text("Ellipse")'); await draw([[0.5, 0.35], [0.8, 0.75]]); await h.click('button:has-text("Brush")'); await draw([[0.15, 0.8], [0.3, 0.7], [0.45, 0.82], [0.6, 0.7], [0.75, 0.82]]); });
    await h.step('Work with layers, import photos, and adjust brightness, contrast and colours.', () => h.point('#brightnessSlider'));
    await h.step('Do you make things by hand? Turn on pixel art, and a picture or photo becomes a bead pattern, a cross-stitch chart or a knitting chart, ready to print. Or tick off the stitches on a tablet while you sew.', async () => { await h.check('#pixMode'); await page.evaluate(() => { getSelection().removeAllRanges(); document.getElementById('stitchBox').open = true; }); await h.point('#stPdf'); });
    await h.step('When you are finished, export your picture as PNG or JPG.', () => h.point('#exportPngBtn'));
    await h.sampleDownload('#exportPngBtn', 'Picture made in this video');
  }
});

S('model-forge.html', {
  title: 'Model Forge', subtitle: 'Design 3D models for printing',
  intro: 'Welcome to Model Forge. Design simple 3D models, ready for a 3D printer.',
  async run(h) {
    await h.step('Add shapes: a box, a cylinder, a sphere or a cone.', async () => { await h.click('#addBoxBtn'); await h.click('#addCylinderBtn'); });
    await h.step('Combine them. Subtract cuts one shape out of another, like drilling a hole.', async () => { await h.point('#boolAInput'); await h.click('#subtractBtn'); });
    await h.step('Turn the model around to look at it from every side.', () => h.click('#wireframeBtn'));
    await h.click('#wireframeBtn');
    await h.sampleShot('canvas', 'Model made in this video');
    await h.step('Export it as an STL or OBJ file for your 3D printer.', () => h.point('#exportStlBtn'));
  }
});

S('boat-forge.html', {
  title: 'Boat Forge', subtitle: 'Design a boat and see it float',
  intro: 'Welcome to Boat Forge. Design a boat hull, see it float in 3D, and get the plans to build it.',
  async run(h, page) {
    const slide = async (sel, v) => { await h.point(sel); await page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, String(v)); await h.wait(500); };
    await h.step('Start from a boat: a dinghy, skiff, runabout, dory, canoe, kayak, sailboat, catamaran, pontoon or trawler. Here we pick a flat-bottom skiff.', async () => { await h.point('#presets'); await h.click('#preset-skiff'); });
    await h.step('Shape it with the sliders. We make it a little longer and wider.', async () => { await slide('#p_L', 5.4); await slide('#p_B', 1.9); });
    await h.step('Deadrise gives the bottom a V, and flare makes the sides lean out.', async () => { await slide('#p_deadT', 10); await slide('#p_flare', 20); });
    await h.step('Add people and a bigger engine. The boat sinks until it displaces its own weight of water, then trims until it balances.', async () => { await slide('#p_crew', 3); await slide('#p_hp', 25); });
    await h.step('Try the heel test to see how hard the boat pushes itself back upright.', async () => { await h.scroll('.viewtabs', 'start'); await slide('#heel', 25); });
    await h.step('Below the 3D view you get the weight, draft, freeboard, stability and estimated speed, with checks written in plain language.', () => h.scroll('#hydro', 'center'));
    await h.scroll('.viewtabs', 'start');
    await h.step('The lines plan draws the profile, the half-breadth plan and the body plan, ready to download for CAD.', () => h.click('#tabLines'));
    await h.step('The stability curve shows the righting arm at every angle of heel.', () => h.click('#tabStab'));
    await h.step('For plywood boats, the panels are unrolled flat so you can cut them from sheets, with station molds and a material list.', () => h.click('#tabPanels'));
    await h.sampleShot('#panelsBox', 'Plywood panels made in this video');
    await h.step('Download the panels full size as a DXF file for cutting, and the lines, offsets, 3D model and a printable build sheet from the other tabs.', () => h.point('#dlPanelsDXF'));
  }
});

S('cad-forge.html', {
  title: 'CAD Forge', subtitle: 'Design a house: plans, 3D model and materials',
  intro: 'Welcome to CAD Forge. Draw a floor plan and get a 3D house, drawings and a material list.',
  async run(h, page) {
    await h.step('Draw walls, doors and windows on the plan, or start from the sample house.', () => h.click('#sampleBtn'));
    await h.step('Rooms are found automatically, with their areas.', () => h.click('button:has-text("Split")'));
    await h.step('Will the furniture fit? Press Furniture, pick a piece and tap in the plan. Everything has its real size, and red means it is in the way.', async () => {
      await h.click('[data-tool=furniture]'); await h.click('[data-piece=armchair]');
      await h.unring(); await h.scroll('#furniturePick', 'start'); await h.wait(800); // the whole plan in view, above the caption
      const spot = (x, y) => page.evaluate(([a, b]) => { const m = document.querySelector('#plan').getScreenCTM(); return [a * m.a + m.e, b * m.d + m.f]; }, [x, y]);
      const go = async (x, y) => { const p = await spot(x, y); await page.evaluate(([a, b]) => { __tv.ring(null); __tv.cursor(a, b); }, p); await h.wait(700); return p; };
      let p = await go(4000, 3300); await page.mouse.click(p[0], p[1]); await h.wait(1300);
      await page.mouse.move(p[0], p[1]); await page.mouse.down(); const q = await go(3100, 5000); await page.mouse.move(q[0], q[1], { steps: 14 }); await page.mouse.up(); await h.wait(900);
    });
    await h.step('The 3D model builds itself, with the roof you choose.', async () => { await h.click('button:has-text("3D")'); await h.select('#roofType', 'hip'); await h.wait(600); await h.click('button:has-text("Split")'); }); // back to split view: a big 3D view is too slow to record without a graphics card
    await h.step('Now walk inside. Use the arrow keys or the buttons, and see your rooms at eye height.', async () => {
      await h.click('#walkBtn'); await h.unring(); await h.scroll('#views', 'center'); await h.wait(700);
      for (const [k, ms] of [['ArrowRight', 900], ['ArrowUp', 1300], ['ArrowLeft', 700], ['ArrowUp', 900]]) { await page.keyboard.down(k); await h.wait(ms); await page.keyboard.up(k); }
      await h.click('#walkBtn');
    });
    await h.step('The wheelchair check shows in green where a wheelchair can go, and in red where it is too narrow.', async () => { await h.click('#chairBtn'); await h.unring(); await h.scroll('#chairBox', 'start'); await h.wait(1800); await h.click('#chairBtn'); });
    await h.step('Open the drawings for a plan and elevations at a proper scale.', () => h.click('button:has-text("Drawings")'));
    await h.step('The material list counts the timber, boards, roof and windows you need.', () => h.click('button:has-text("Material list")'));
    await h.click('button:has-text("Model")');
    await h.step('Export the floor plan for other CAD programs, or the 3D model and a picture.', () => h.point('#dxfBtn'));
    await h.sampleDownload('#pngBtn', '3D house made in this video');
  }
});

// ---------------------------------------------------------------- documents & PDFs
S('document-forge.html', {
  title: 'Document Forge', subtitle: 'Convert documents privately',
  intro: 'Welcome to Document Forge. Convert documents, images and PDFs without uploading them anywhere.',
  async run(h, page) {
    await h.step('Drop in a file: a Word document, text, Markdown, a web page, a photo or a PDF. Here is a bakery menu written as a simple text file.', () => h.upload('#file', 'menu.md'));
    await page.waitForFunction(() => document.querySelector('#output').options.length > 1, null, { timeout: 30000 });
    await h.step('Choose the format you need. Let us turn it into a neat PDF document.', () => h.select('#output', 'pdf'));
    await h.step('Check the preview, then press Convert and download.', () => h.point('#convert'));
    await h.sampleDownload('#convert', 'PDF made in this video');
  }
});

S('pdf-forge.html', {
  title: 'PDF Forge', subtitle: 'Merge, split, number and watermark PDFs',
  intro: 'Welcome to PDF Forge. Merge, split, reorder and watermark PDFs in your browser.',
  async run(h) {
    await h.step('Choose one or more PDF files. We add a rental agreement and a bakery menu.', () => h.upload('#files', ['rental-agreement.pdf', 'brochure.pdf']));
    await h.step('Optionally pick the pages to keep, rotate them, or add a footer.', () => h.point('#pages'));
    await h.step('Add a watermark and page numbers.', async () => { await h.type('#watermark', 'COPY'); await h.check('#numbers'); });
    await h.step('Press Create PDF to download one combined file.', () => h.point('#merge'));
    await h.sampleDownload('#merge', 'PDF made in this video');
  }
});

S('pdf-compress.html', {
  title: 'Compress PDF', subtitle: 'Make PDFs smaller for email',
  intro: 'Welcome to Compress PDF. It makes a PDF smaller, so it fits email and upload limits.',
  async run(h) {
    await h.step('Choose the PDF you want to shrink. Here is a class booklet full of big pictures.', () => h.upload('#file', 'art-week.pdf'));
    await h.step('Pick a compression level. Stronger compression means a smaller file.', () => h.point('input[type=radio] >> nth=1'));
    await h.step('Press Compress PDF.', () => h.click('#go'));
    await h.skip('Skipping ahead while the PDF is compressed', () => h.page.waitForSelector('#dl:visible', { timeout: 120000 }));
    await h.step('Compare the old and new sizes, then download the smaller copy.', () => h.point('#result'));
    await h.sampleDownload('#dl', 'Compressed PDF from this video');
  }
});

S('pdf-edit-forge.html', {
  title: 'Sign Documents', subtitle: 'Sign PDFs, Word files and photos',
  intro: 'Welcome to Sign Documents. Sign a PDF, a Word file or a photo of a document, without printing it.',
  async run(h, page) {
    await h.step('Choose the document you need to sign.', () => h.upload('#doc', 'rental-agreement.pdf'));
    await h.step('Create your signature: draw it, type it, or upload a photo of it. Here we type it.', async () => { await h.click('button:has-text("Type")'); await h.type('#typed', 'Amina Otieno'); });
    await h.step('Press Use this signature, then add it to the page with Signature. You can also add the date.', async () => { await h.click('#useSig'); await h.click('#addSig'); await h.click('#addDate'); });
    await h.step('Drag each item into place, then download the signed document.', () => h.point('#download'));
    await h.sampleDownload('#download', 'Signed document from this video');
  }
});

S('ocr-forge.html', {
  title: 'OCR Forge', subtitle: 'Turn a photo of text into editable text',
  intro: 'Welcome to OCR Forge. It reads the text in a photo or scan, privately on your device.',
  async run(h, page) {
    await h.step('Choose a clear image. Here is a photo of a bakery receipt.', () => h.upload('#image', 'scan.png'));
    await h.step('Select the document language and press Extract text.', async () => { await h.select('#language', 'eng'); await h.click('#extract'); });
    await h.skip('Skipping ahead while the text is read', () => page.waitForFunction(() => document.querySelector('#output').value.trim().length > 40, null, { timeout: 240000 }));
    await h.step('Check names and numbers, then copy the text or download it.', () => h.point('#output'));
    await h.sampleDownload('#save', 'Extracted text from this video');
  }
});

// ---------------------------------------------------------------- video & audio
S('media-convert.html', {
  title: 'Media Convert', subtitle: 'Video to GIF, audio extraction and transcripts',
  intro: 'Welcome to Media Convert. Turn video into a GIF, pull out the audio, or transcribe speech.',
  async run(h, page) {
    await h.step('Choose a video. Pick where the GIF should start and how long it is.', async () => { await h.upload('#gifFile', 'clip.webm'); await h.fill('#gifLength', '4'); });
    await h.step('Choose the size and smoothness, then press Create and download GIF.', async () => { await h.select('#gifWidth', '540'); await h.point('#makeGif'); });
    await h.sampleDownload('#makeGif', 'GIF made in this video');
    await h.step('The other tabs extract the sound as audio, or write down speech as text.', () => h.point('button:has-text("Extract audio")'));
  }
});

S('media-convert-forge.html', {
  title: 'Media Convert Forge', subtitle: 'Video to GIF, MP3 and smaller MP4',
  intro: 'Welcome to Media Convert Forge. Convert video to a GIF, an MP3 or a smaller MP4.',
  async run(h, page) {
    await h.step('Choose a video or audio file.', () => h.upload('#file', 'clip.webm'));
    await h.step('Pick the output. Here we pull out the sound as an MP3.', () => h.select('#mode', 'mp3'));
    await h.step('Press Convert and download.', () => h.point('#convert'));
    await h.skip('Skipping ahead while the file converts', async () => { await h.sampleDownload('#convert', 'Audio made in this video'); });
  }
});

S('clip-forge.html', {
  title: 'Clip Forge', subtitle: 'Edit with layers and colour, auto-edit, and talk to yourself',
  intro: 'Welcome to Clip Forge. Edit one video with layers, keyframes and a colour grade, let Auto Edit cut several clips into one, and even talk to yourself.',
  async run(h, page) {
    const top = () => page.locator('section.panel').evaluate(el => el.scrollTo(0, 0));
    await h.step('Upload a video. It plays right here in your browser.', () => h.upload('#videoInput', 'clip.webm'));
    await h.step('Trim it, pick a shape, and add text and music.', async () => { await h.fill('#trimStartInput', '1'); await h.fill('#trimEndInput', '7'); await h.select('#aspectSelect', '1:1'); });
    // Layers, keyframes and colour grade. showStage scrolls the page so the whole preview and timeline are in view.
    const showStage = () => page.evaluate(() => window.scrollTo({ top: document.querySelector('section.table').getBoundingClientRect().top + window.scrollY - 8, behavior: 'smooth' })).then(() => h.wait(500));
    await h.step('Add a caption and pick its style: a dark box, a bold outline, or big words with the key word in yellow.', async () => {
      await h.type('#captionTextInput', 'Watch this amazing trick');
      await h.select('#captionPositionInput', 'top');
      await h.select('#captionStyleInput', 'highlight');
      await h.click('#addCaptionBtn');
      await h.click('#tlShowEdit');
      await showStage();
    });
    await h.step('Stack more on top, each on its own track: video, pictures and text. Add a picture.', async () => {
      await h.upload('#lyImageInput', 'drawing-rocket.png');
      await h.fill('#lyEditor input[data-p="x"]', '27'); await h.fill('#lyEditor input[data-p="y"]', '72');
      await showStage();
    });
    await h.step('Add a text layer and type your words.', async () => { await h.click('#lyTextBtn'); await h.fill('#lyEditor textarea[data-f="text"]', 'To the moon!'); await showStage(); });
    await h.step('Animate it with keyframes. Add one near the start.', async () => {
      await h.fill('#tlScrub', '120');
      await h.fill('#lyEditor input[data-p="x"]', '35'); await h.fill('#lyEditor input[data-p="y"]', '30');
      await h.click('#lyEditor [data-act="addkf"]');
      await showStage();
    });
    await h.step('Move the playhead, drag the sliders, and it glides between the keyframes.', async () => {
      await h.fill('#tlScrub', '750');
      await h.fill('#lyEditor input[data-p="x"]', '68');
      await h.fill('#lyEditor input[data-p="rotation"]', '-12');
      await h.fill('#lyEditor input[data-p="scale"]', '45');
      await showStage();
    });
    await h.step('Every track sits on the timeline under the preview. Drag a bar to move it, or drag its ends to trim it.', async () => { await showStage(); await h.point('#tlTracks'); });
    await h.step('Give it a colour grade. Start from a look, then fine-tune, reorder or switch off each adjustment.', async () => { await h.select('#grPreset', 'vintage'); await h.point('#grList'); await showStage(); });
    await h.step('Press play to watch the edit, then press Render video.', async () => { await h.fill('#tlScrub', '0'); await showStage(); await h.click('#tlPlay'); await h.wait(5000); await h.point('#renderBtn'); });
    // Talk to yourself
    await h.step('Now the fun part: talk to yourself. Open Talk to yourself.', async () => { await top(); await h.click('#cloneBox summary'); });
    await h.step('Film yourself on one side of the sofa asking something, with the camera standing still. Add it as take 1.', () => h.upload('#cloneInputA', 'sofa-take-1.webm'));
    await h.step('Then sit on the other side and answer. Add that as take 2.', () => h.upload('#cloneInputB', 'sofa-take-2.webm'));
    await h.skip('Skipping ahead while it listens to both takes', () => page.waitForSelector('#cloneOptions', { state: 'visible', timeout: 60000 }));
    await h.step('Clip Forge listens to both takes and times them, so you take turns instead of talking over each other.', () => h.point('#cloneStatus'));
    await h.step('Press Preview. Move the join into the empty space between you, and soften its edge.', async () => { await h.click('#clonePreviewBtn'); await h.wait(5800); });
    await h.step('Press Make the video.', () => h.click('#cloneRenderBtn'));
    await h.skip('Skipping ahead while the video renders', () => page.waitForSelector('#cloneToAeBtn:visible', { timeout: 120000 }));
    await h.step('There are two of you. Download it, or add it to Auto Edit for text, effects and music.', () => h.click('#cloneToAeBtn'));
    // Auto Edit
    await h.step('Auto Edit turns several clips into one video. Add more clips. It watches each for movement, light, focus and sound.', () => h.upload('#aeClipsInput', ['jam-drums.webm', 'jam-guitar.webm']));
    await h.skip('Skipping ahead while it measures the clips', () => page.waitForFunction(() => /3 clips measured/.test(document.querySelector('#aeStatus').textContent), null, { timeout: 120000 }));
    await h.step('Choose what it is for, what it is about, and how it should end.', async () => { await h.select('#aeGoal', 'ad'); await h.type('#aeAbout', 'Cookie thief caught on camera'); await h.type('#aeCta', 'Follow for part two'); });
    await h.step('Add music and every cut lands on its beat. Add a video you like, and Auto Edit copies its rhythm.', () => h.point('label[for="aeRefInput"]'));
    await h.step('Press Plan the edit. The AI picks the best moments, opens on a hook, and keeps the shots short.', () => h.click('#aePlanBtn'));
    await h.skip('Skipping ahead while it plans', () => page.waitForSelector('#aeShotList .ae-item', { timeout: 120000 }));
    await h.step('Every cut is listed. Watch, move or remove any of them.', () => h.point('#aeShotList'));
    await h.step('Let the AI pick text, effects and sounds that fit.', () => h.click('#aeFxAiBtn'));
    await h.skip('Skipping ahead while the AI picks', () => page.waitForFunction(() => /picked|random/.test(document.querySelector('#aeFxStatus').textContent), null, { timeout: 120000 }));
    await h.step('Or press Surprise me for a fresh mix.', async () => { await page.evaluate(() => { document.querySelector('#aeFxStatus').textContent = ''; }); await h.click('#aeFxRandomBtn'); });
    await h.skip('Skipping ahead while it picks again', () => page.waitForFunction(() => /picked|random|Rolled/.test(document.querySelector('#aeFxStatus').textContent), null, { timeout: 120000 }));
    await h.step('Change anything yourself: an effect, a sound, or your own text on any shot.', async () => {
      const shot = page.locator('#aeShotList .ae-item').nth(1);
      await shot.locator('select[data-f="fx"]').selectOption('punch');
      await shot.locator('select[data-f="sfx"]').selectOption('whoosh');
      await shot.locator('input[data-f="text"]').fill('Caught!');
      await h.point('#aeShotList .ae-item:nth-child(2)');
    });
    await h.step('Press Render the edit.', () => h.click('#aeRenderBtn'));
    await h.skip('Skipping ahead while the video renders', () => page.waitForSelector('#downloadVideoBtn:not([disabled]):visible', { timeout: 180000 }));
    await h.step('Preview the result, then download it.', () => h.point('#downloadVideoBtn'));
    await h.sampleDownload('#downloadVideoBtn', 'Video made in this video');
  }
});

S('merge-forge.html', {
  title: 'Merge Forge', subtitle: 'Combine clips, images, text and music',
  intro: 'Welcome to Merge Forge. Combine pictures and clips with text and music into one video.',
  async run(h, page) {
    await h.step('Add your images and clips in order.', () => h.upload('#mediaInput', ['drawing-house.png', 'drawing-rocket.png', 'drawing-cat.png']));
    await h.step('Choose a transition, the shape, and add a caption.', async () => { await h.select('#transitionSelect', 'fade'); await h.type('#captionTextInput', 'Our drawings'); await h.click('#addCaptionBtn'); });
    await h.step('Pick background music, or record your own voice.', () => h.click('button:has-text("Cheerful")'));
    await h.step('Press Merge and render video.', () => h.click('#renderBtn'));
    await h.skip('Skipping ahead while the video renders', () => page.waitForSelector('#downloadVideoBtn:not([disabled]):visible', { timeout: 240000 }));
    await h.step('Play the preview, then download the finished video.', () => h.point('#downloadVideoBtn'));
    await h.sampleDownload('#downloadVideoBtn', 'Video made in this video');
  }
});

S('video-forge.html', {
  title: 'Video Forge', subtitle: 'Bring drawings to life',
  intro: 'Welcome to Video Forge. Turn drawings and pictures into a moving video.',
  async run(h, page) {
    await h.step('Add drawings, photos or scans, in the order they should appear.', () => h.upload('#drawingInput', ['drawing-house.png', 'drawing-rocket.png', 'drawing-cat.png']));
    await h.step('Choose how they move: a slow zoom, quick cuts, or a flipbook. Then choose a transition.', async () => { await h.select('#modeSelect', 'kenburns'); await h.select('#transitionSelect', 'fade'); });
    await h.step('Add a title, captions and music if you like, then press Render video.', async () => { await h.click('button:has-text("Playful")'); await h.click('#renderBtn'); });
    await h.skip('Skipping ahead while the video renders', () => page.waitForSelector('#downloadVideoBtn:not([disabled]):visible', { timeout: 240000 }));
    await h.step('Preview it, and download the video.', () => h.point('#downloadVideoBtn'));
    await h.sampleDownload('#downloadVideoBtn', 'Video made in this video');
  }
});

S('music-forge.html', {
  title: 'Music Forge', subtitle: 'Describe music, get a track, use it anywhere',
  intro: 'Welcome to Music Forge. Describe the music you want, and it is composed in seconds, free, right in your browser. Every track is yours to use anywhere.',
  async run(h, page) {
    await h.step('Describe the music in your own words: the style, the mood, how fast and how long. It shows what it understood.', async () => { await h.type('#mfPrompt', 'Upbeat pop for my travel vlog, 30 seconds, with piano', { visible: 60 }); await h.point('#mfUnderstood'); });
    await h.step('No idea yet? Tap a quick idea. Style, mood and length are optional, and Match my video makes the music exactly as long as your video.', async () => { await h.point('#mfIdeas'); await h.point('#mfLenVideo + span'); });
    await h.step('Press Make my music. It takes a few seconds.', async () => { await h.click('#mfMake'); await page.waitForSelector('#finisherWrap:not([hidden])', { timeout: 60000 }); });
    await h.wait(600);
    await h.step('Not quite right? One tap changes it: faster, slower, happier, darker, calmer, more energy, drums on or off, shorter or longer.', async () => { await h.click('[data-change="faster"]'); await page.waitForFunction(() => !document.getElementById('mfMake').disabled, null, { timeout: 60000 }); });
    await h.step('Now finish it. Play, pause, restart or loop it, and drag the sliders to trim the start and end, add fades, or change the volume.', async () => { await h.point('#fnWave'); await h.point('#fnFadeOut'); await page.$eval('#fnFadeOut', el => { el.value = 3; el.dispatchEvent(new Event('input')); }); });
    await h.step('Download it as MP3 for phones and videos, or WAV for editing. Stems give you the drums, bass, chords and melody as separate files.', () => h.point('#fnMp3'));
    await h.sampleDownload('#fnWav', 'Music made in this video');
    await h.step('Or send it straight into another MigaBuilder tool, like Clip Forge for the background music of a video, or Game Forge for a game.', () => h.point('.fn-use-grid'));
    await h.step('There are free sound effects too: a whoosh, a riser, an impact, a coin and more.', () => h.click('[data-sfx="coin"]'));
    await h.step('Want a real song with singing and lyrics? The AI song tab uses Google’s music AI with your own Gemini key, about four to eight cents a song, with a daily safety limit.', async () => { await h.click('#aiModeBtn'); await h.point('.ai-keybox'); });
    await h.step('And the Beat maker lets you build your own beat step by step. Load the example to start.', async () => { await h.click('#trackerModeBtn'); await h.click('#exampleBeatBtn'); await page.waitForFunction(() => document.querySelectorAll('.step-cell.active').length > 10); await h.point('#stepGrid'); });
    await h.step('Finally, Can I use this music explains exactly what you may do with each kind of track.', () => h.point('#mfRights'));
  }
});

S('talk-forge.html', {
  title: 'Talk Forge', subtitle: 'Make a photo talk',
  intro: 'Welcome to Talk Forge. Make a photo speak, with a moving mouth, blinking eyes, and a voice for each person.',
  async run(h, page) {
    const sample = async n => { await h.click('#sampleBtn'); await page.waitForFunction(n => window.TalkForge.scenes.length === n && window.TalkForge.scenes[n - 1].faces.length === 1, n); };
    await h.step('Add a photo of one or more people. The faces are found by themselves. Or press Try a sample photo, to start with ours.', () => sample(1));
    await h.step('For a drawing, a pet or a side view, press Place a face by hand, and tap both eyes and the mouth.', () => h.point('#manualAddBtn'));
    await h.step('Choose a voice for each person. You can change how high it is, and how fast.', async () => { await h.point('.voice-row select'); await h.select('.voice-row select', 'en_US-hfc_male-medium'); });
    await h.step('Now type what this person says.', async () => { await h.type('.line-row textarea', 'Hello! Welcome to Sunrise Bakery.'); });
    await h.step('Or press Record my voice, and say it yourself. The mouth follows your own recording.', () => h.point('.line-sound button'));
    await h.step('Choose the shape: tall for TikTok and Reels, square, or wide. The words can be shown as captions.', async () => { await h.select('#shape', '1080x1080'); await h.point('#captions'); });
    await h.step('Press Preview to watch and hear it.', () => h.click('#previewBtn'));
    await h.skip('Getting the voice (only the first time)', () => page.waitForFunction(() => window.TalkForge.playing, null, { timeout: 120000 }));
    await page.waitForFunction(() => !window.TalkForge.playing, null, { timeout: 60000 });
    await h.step('When you are happy, press Make the video.', () => h.click('#recordBtn'));
    await h.skip('Making the video', () => page.waitForFunction(() => window.TalkForge.result, null, { timeout: 120000 }));
    await h.step('Your video is ready. Download it, or share it.', () => h.sampleDownload('#downloadBtn', 'Talking photo made in this video'));
    await h.step('For a conversation, add another line and choose who says it. Your photos and recordings stay on your device.', () => h.point('#addLineBtn'));
  }
});

S('record-forge.html', {
  title: 'Record Forge', subtitle: 'Record your screen with narration',
  intro: 'Welcome to Record Forge. Record your screen with your voice, to show someone how something works.',
  async run(h) {
    await h.step('Choose what to include: your microphone, the computer sound, and your webcam in a corner.', async () => { await h.check('#micCheckbox'); await h.point('#facecamCheckbox'); });
    await h.step('Press Start recording, and choose the screen, window or browser tab to record.', () => h.point('#startBtn'));
    await h.step('Show the task and explain as you go. When you stop, trim the start and end and download the recording.', () => h.point('#startBtn'));
    await h.sampleShot('main', 'Recording settings from this video');
  }
});

// ---------------------------------------------------------------- meetings, sharing, other
S('meet-forge.html', {
  title: 'Meet Forge', subtitle: 'Group video meetings and topic groups',
  intro: 'Welcome to Meet Forge. Host a free video meeting, or an always open group for your team.',
  async run(h) {
    await h.step('Enter your name and a meeting name.', async () => { await h.type('#displayName', 'Amina'); await h.type('#meetingTitle', 'Bakery team check-in'); });
    await h.step('Press Create new meeting, then share the link with the people you want to invite.', () => h.point('#newMeeting'));
    await h.step('To join someone else’s meeting, paste their link or code here.', () => h.point('#joinCode'));
    await h.step('Or create an always open group with separate topics, like a small community.', () => h.point('#createCommunity'));
    await h.sampleShot('main', 'Meeting setup from this video');
  }
});

S('screen-forge.html', {
  title: 'Screen Share Forge', subtitle: 'Live remote help, without installing anything',
  intro: 'Welcome to Screen Share Forge. Help someone by seeing their screen live, without installing anything.',
  async run(h) {
    await h.step('If you are the helper, press I want to help someone. You get a short code and a link to send.', () => h.point('#startHelperBtn'));
    await h.step('The person who needs help opens the link, or presses the second button and types your code. Then they choose what to share: a window, a tab or the whole screen.', () => h.point('#startClientBtn'));
    await h.step('You see their screen live and can point at things. The video goes directly between the two browsers, and nothing is recorded unless you choose to.', () => h.point('#startHelperBtn'));
    await h.sampleShot('body', 'Screen Share Forge start screen');
  }
});

S('post-forge.html', {
  title: 'Post Forge', subtitle: 'Post to Discord, Bluesky and Mastodon at once',
  intro: 'Welcome to Post Forge. Write one announcement and post it to several networks at once.',
  async run(h) {
    await h.step('Connect your accounts once. The keys are saved only in this browser.', () => h.point('#discordWebhook'));
    await h.step('Write your announcement, add a link and an image.', async () => { await h.type('#postText', 'Fresh sourdough is back tomorrow from 7 am! Come early, it sells out fast. 🍞'); await h.type('#postLink', 'https://migabuilder.com'); });
    await h.step('Tick where it should go, and press Post now.', () => h.point('#postBtn'));
    await h.sampleShot('main', 'Post written in this video');
  }
});

S('project-hub.html', {
  title: 'Project Hub', subtitle: 'Your projects, stored on this device',
  intro: 'Welcome to Project Hub. It shows the projects and settings MigaBuilder saved in this browser.',
  async run(h) {
    await h.step('Every tool that remembers your work lists it here, so you can open it again.', () => h.point('main'));
    await h.step('Export a backup to move your work to another device, and restore it there.', () => h.point('#exportBtn'));
    await h.sampleDownload('#exportBtn', 'Backup file from this video');
    await h.step('You can also remove data you no longer need. Nothing is stored on a server.', () => h.point('#refreshBtn'));
  }
});

S('sim-forge.html', {
  title: 'Vehicle Simulator', subtitle: 'Learn to drive, ride, steer and fly',
  intro: 'Welcome to the Vehicle Simulator. Learn how cars, boats, planes and helicopters work, then practise.',
  async run(h, page) {
    await h.step('Choose a vehicle. Let us start with the car.', () => h.click('button:has-text("Car")'));
    await h.step('First read how it works: the pedals, the gears and the mirrors.', () => h.click('button:has-text("How it works")'));
    await h.step('Then learn the controls and what each warning light means.', () => h.click('button:has-text("Controls")'));
    await h.step('Now open the simulator. Use the on-screen pedals, or the arrow keys, to drive through each mission.', async () => {
      await h.click('button:has-text("Simulator")');
      await h.click(page.getByRole('button', { name: 'D', exact: true })).catch(() => {});
      const gas = page.locator('button:has-text("Gas")').first(); await h.point(gas);
      const b = await gas.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await h.wait(2200); await page.mouse.up();
      for (const k of ['ArrowUp', 'ArrowRight', 'ArrowUp']) { await page.keyboard.down(k); await h.wait(700); await page.keyboard.up(k); }
    });
    await h.sampleShot('body', 'Simulator from this video');
    await h.step('At the end, take the knowledge check and print your report card.', () => h.click('button:has-text("Knowledge check")'));
  }
});

S('3d-cartoon.html', {
  title: '3D Cartoon', subtitle: 'Your story as a cel-shaded 3D cartoon',
  intro: 'Welcome to 3D Cartoon. Describe a story, and watch it play as a 3D cartoon with talking characters, right in your browser.',
  async run(h, page) {
    await h.step('Write your story idea here. Say who is in it and what happens.', () => h.type('#story', 'A shy robot and a grumpy alien get lost in the forest, and a furry little forest creature helps them find the way home.'));
    await h.step('Pick how long it should be and the tone. The free Gemini AI needs no key.', () => h.select('#tone', 'funny'));
    await h.step('Press Make my 3D cartoon. The AI writes the script and picks the characters and places.', () => h.click('#makeBtn'));
    await h.skip('Writing the script', () => page.waitForFunction(() => /ready/i.test(document.getElementById('status').textContent) || /Could not/.test(document.getElementById('status').textContent), null, { timeout: 120000 }));
    await h.step('Here is the cast and the script. There are eleven kinds of characters, from robots and aliens to dragons, ghosts and a big eared gremlin imp.', () => h.point('#cast'));
    await h.step('Press play to watch it.', async () => { await h.scroll('.stage-wrap', 'center'); await h.click('#startBtn'); });
    await h.step('Every character moves, talks and reacts, and the camera follows whoever is speaking.', () => h.wait(9000));
    await h.sampleShot('#stage', 'Scene from this video');
    await h.step('Tick Voices to hear the characters speak, or press Download video to save the whole cartoon as a video file.', () => h.point('#recBtn'));
  }
});

S('templates.html', {
  title: 'Template Gallery', subtitle: 'Ready-made starting points',
  intro: 'Welcome to the Template Gallery: ready made starting points for websites, games, cartoons and documents.',
  async run(h) {
    await h.step('Browse the templates and pick the result you want to create.', () => h.point('main'));
    await h.step('Open a template, and it loads in the right tool, ready for you to change the words, pictures and colours.', () => h.point('main a >> nth=0'));
    await h.sampleShot('main', 'Template gallery');
  }
});

S('random-forge.html', {
  title: 'Random Forge', subtitle: 'Create something completely unexpected',
  intro: 'Welcome to Random Forge. One button mixes MigaBuilder tools into a random game, picture, story, drawing, website or idea, and then you can build it.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('miga-random-favs'); } catch (e) {} });
    await h.step('Choose what to make: a game, a picture, an idea, a website, a drawing prompt or a story. Or leave it on Surprise me.', () => h.click('#kinds button[data-k="game"]'));
    await h.step('Pick a topic, like space, ocean or spooky. You can also type your own.', () => h.click('#topics button[data-t="sp"]'));
    await h.step('Then set how random it gets, from sensible to completely unhinged.', () => h.point('#chaos'));
    await h.step('Now press the big button.', () => h.click('#rollBtn'));
    await h.step('Here is your random game, with its world, hero, enemies, twist and soundtrack.', async () => { await h.scroll('#card', 'start'); await h.point('#slots'); });
    await h.step('Like a part? Press the lock to keep it.', async () => { await h.click('.slot[data-n="2"] .lock', { block: 'nearest' }); await h.click('.slot[data-n="1"] .lock', { block: 'nearest' }); });
    await h.step('Reroll, and only the unlocked parts change.', async () => { await h.click('#rerollBtn', { block: 'nearest' }); await h.wait(500); await h.click('#rerollBtn', { block: 'nearest' }); });
    await h.step('Tap any single part to change just that one.', () => h.click('.slot[data-n="5"] .val', { block: 'nearest' }));
    await h.sampleShot('#card', 'Random game made in this video');
    await h.step('Share sends a link that shows exactly this creation. Save keeps it in your browser, and Download gives you the idea as a text file.', () => h.point('#shareBtn', { block: 'nearest' }));
    await h.step('Every day there is a new challenge: four things that everyone gets, and a rule. Draw it, picture it, or send it to a friend.', async () => { await h.scroll('#daily', 'center'); await h.point('#dailyIngs'); });
    await h.step('Now the best part. Press Build it.', async () => { await h.scroll('#card', 'start'); await h.point('#buildBtn', { block: 'nearest' }); });
    await h.step('Your random game opens in 3D Game Forge, ready to play, with every part already set up.', async () => { await h.click('#buildBtn', { block: 'nearest' }); await page.waitForSelector('#stage canvas', { timeout: 60000 }); await h.wait(1200); await h.scroll('#stage', 'center'); });
  }
});

S('mind-map.html', {
  title: 'Mind Map', subtitle: 'Mind maps, flowcharts and a whiteboard',
  intro: 'Welcome to Mind Map. Brainstorm with mind maps, flowcharts, sticky notes and freehand drawing, right in your browser.',
  async run(h, page) {
    await page.evaluate(() => { try { localStorage.removeItem('miga-mind-map'); } catch (e) {} });
    await h.step('Already have notes? Paste them as a list. Each indent becomes a branch.', async () => { await h.scroll('#outlineIn', 'center'); await h.fill('#outlineIn', 'Bakery plan\n- Menu\n  - Sourdough\n  - Cinnamon buns\n- Shop\n  - Rent\n  - Oven\n- Marketing\n  - Opening day\n  - Flyers'); });
    await h.step('Press Make the map, and your list turns into a mind map.', async () => { await h.click('#fromOutline'); await h.scroll('#wrap', 'center'); });
    await h.step('Select an idea and press Tab to add a child idea. Just type, and press Enter when you are done.', async () => {
      await h.click('#nodes .node:has-text("Menu")', { block: 'nearest' }); await page.keyboard.press('Tab'); await h.wait(300); await page.keyboard.type('Coffee', { delay: 90 }); await page.keyboard.press('Enter'); });
    await h.step('Press Enter again for the next idea at the same level.', async () => { await page.keyboard.press('Enter'); await h.wait(300); await page.keyboard.type('Gluten-free bread', { delay: 80 }); await page.keyboard.press('Enter'); });
    await h.step('Pick a colour to paint a whole branch.', async () => { await h.click('#nodes .node:has-text("Marketing")', { block: 'nearest' }); await h.click('#swatches button >> nth=6', { block: 'nearest' }); });
    await h.step('Add a sticky note anywhere: choose Note, then click the board.', async () => {
      await h.scroll('#wrap', 'center'); await h.click('[data-tool=note]', { block: 'nearest' }); const b = await page.locator('#board').boundingBox(); await page.mouse.click(b.x + 130, b.y + b.height - 80); await h.wait(300); await page.keyboard.type('Ask the bank on Monday', { delay: 70 }); await page.keyboard.press('Enter'); });
    await h.step('Or draw freehand with the pen, to circle what matters most.', async () => {
      await h.scroll('#wrap', 'center'); await h.click('[data-tool=pen]', { block: 'nearest' }); const n = await page.locator('#nodes .node:has-text("Opening day")').boundingBox();
      const cx = n.x + n.width / 2, cy = n.y + n.height / 2, rx = n.width / 2 + 22, ry = n.height / 2 + 16;
      await page.mouse.move(cx + rx, cy); await page.mouse.down();
      for (let i = 1; i <= 40; i++) { const a = i / 40 * Math.PI * 2.1, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; await page.mouse.move(x, y); await page.evaluate(([x, y]) => window.__tv && window.__tv.cursor(x, y), [x, y]); await h.wait(25); }
      await page.mouse.up(); await h.click('[data-tool=select]', { block: 'nearest' }); });
    await h.step('Flowcharts work too: start from the flowchart template, with boxes, decisions and arrows you can label Yes or No.', async () => { page.once('dialog', d => d.accept()); await h.select('#template', 'flowchart'); await h.wait(1200); });
    await h.step('Undo brings your mind map back. It is saved in this browser as you work.', async () => { await h.click('#undo', { block: 'nearest' }); await h.wait(600); });
    await h.step('Download it as a PNG picture, a sharp SVG, or a text outline for your notes.', () => h.point('#png'));
    await h.sampleDownload('#png', 'Mind map made in this video');
    await page.evaluate(() => { try { localStorage.removeItem('miga-mind-map'); } catch (e) {} });
  }
});

// The home page tour (shown in the "Tour MigaBuilder" section of index.html).
S('index.html', {
  title: 'MigaBuilder', subtitle: 'Find the right free tool in one minute',
  outroSay: 'Now it is your turn. Pick a tool and try it yourself. It is free, and there is nothing to sign up for.',
  intro: 'Welcome to MigaBuilder: seventy one free tools that work right in your browser, with no account and no watermark. Here is how to find the one you need.',
  async run(h, page) {
    await h.step('Start with the search box. Type what you want to make, like invoice, and the best match lights up. Press Enter to open it.', () => h.type('#toolSearch', 'invoice'));
    await h.step('Small typos are fine, and everyday words work too, such as resume for the CV maker.', async () => { await page.fill('#toolSearch', ''); await h.type('#toolSearch', 'resume'); });
    await h.step('Not sure where to begin? The Start here buttons open the most common jobs in one click: a PDF, a CV, a picture, a website, music, or memory training.', async () => { await page.fill('#toolSearch', ''); await page.dispatchEvent('#toolSearch', 'input'); await h.point('.start-here'); });
    await h.step('Or browse by category. The tiles group every tool: create, video and audio, business, documents, learning, and design.', () => h.point('.tool-group-toggle >> nth=0'));
    await h.step('Pick a tile, and its tools open right underneath, each with a one line description.', () => h.click('.tool-group[data-category=create] .tool-group-toggle'));
    await h.step('Tap the star on any tool to keep it in your favourites. Favourites and recently used tools are saved only in this browser.', async () => { await h.click('.tool-group[data-category=create] .fav-toggle >> nth=0'); await h.unring(); });
    await h.step('Want to see everything at once? Open all categories with one click.', () => h.click('#toggleAll'));
    await h.step('The whole site speaks your language. Choose Spanish, Arabic, Chinese, Swahili, Swedish, German, Portuguese or French here.', async () => { await h.click('#toggleAll'); await h.scroll('header', 'start'); await h.select('#i18nLangSelect', 'sv'); });
    await h.step('Switch back at any time. Your choice is remembered on every page.', () => h.select('#i18nLangSelect', 'en'));
    await h.step('Below the categories you will find the popular tools, and the newest ones.', async () => { await h.unring(); await h.scroll('#popularTools', 'center'); });
    await h.step('Ready to start? Type what you want to make, or press a Start here button. Every tool has its own narrated video like this one.', async () => { await h.scroll('header', 'start'); await h.point('.start-here'); });
    await page.evaluate(() => { try { localStorage.removeItem('migabuilder-tool-favourites'); localStorage.removeItem('migabuilderLang'); } catch (e) {} });
  }
});

// Shop: how the Small Business Website Pack works, for people deciding whether to buy and for buyers.
// The pack is sold, so it is not in this public repository: PACK_DIR (the unzipped pack folder) and
// PACK_ZIP (the zip) point at a local copy, served to the recording under /__pack/.
S('shop.html', {
  title: 'Small Business Website Pack', subtitle: 'What you get and how to make it yours',
  intro: 'This video shows exactly what is in the Small Business Website Pack, and how to turn it into your own website. Watch it before you buy, so you know what is involved. The first time, plan about an hour.',
  outro: 'Plan about an hour the first time.',
  outroSay: 'So, is it worth it for you? Plan about an hour the first time: ten minutes for your details, twenty to thirty minutes for your own texts and prices, and a little time to publish. In return you get a professional website with no monthly fees. The pack is on the MigaBuilder shop page.',
  async run(h, page) {
    const packDir = process.env.PACK_DIR, packZip = process.env.PACK_ZIP;
    if (!packDir || !packZip) throw new Error('Set PACK_DIR (unzipped pack folder) and PACK_ZIP (the pack zip) to record the shop video');
    const fs = await import('node:fs'), path = await import('node:path');
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
    await h.ctx.route(h.baseUrl + '/__pack/**', route => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/__pack\//, ''));
      const file = path.join(packDir, rel);
      if (!file.startsWith(packDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
      route.fulfill({ status: 200, headers: { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }, body: fs.readFileSync(file) });
    });
    const typeInto = async (loc, text) => {
      await h.point(loc);
      await loc.click();
      await loc.evaluate(el => { const r = el.ownerDocument.createRange(); r.selectNodeContents(el); const s = el.ownerDocument.defaultView.getSelection(); s.removeAllRanges(); s.addRange(r); });
      await page.keyboard.type(text, { delay: 45 });
      await page.waitForTimeout(700);
      const saved = await page.$eval('#codePane', e => e.value);
      if (!saved.includes(text.replace(/&/g, '&amp;'))) throw new Error('edit did not reach the page: ' + text);
    };
    const editable = () => page.frameLocator('#preview').locator('[data-miga-edit]').first().waitFor({ timeout: 15000 });

    await h.step('This is the pack in the MigaBuilder shop: five ready made websites, for a café, a tradesperson, a salon, a shop and a consultant.', () => h.point('#website-pack .niches'));
    await h.go('__pack/START-HERE.html');
    await h.step('After you buy, you download one zip file. Inside, a start here guide explains every step and links to all five designs.', () => h.point('ul'));
    await h.go('__pack/salon/index.html');
    await h.step('Each design is a complete website that already works on phones. Here is the salon design.', () => h.wait(1500));
    await h.step('It has a home page, a page for your services and prices, an about page, and a contact page.', async () => { await h.scrollBy(650); await h.click('nav.menu a:has-text("Treatments")'); });
    await h.go('website-builder.html');
    await h.step('To make it yours, open the free Website Builder on MigaBuilder and load the zip file. You do not need to unzip it.', async () => {
      await h.point('label[for=loadPageInput]');
      await page.setInputFiles('#loadPageInput', packZip);
      await page.waitForSelector('#zipSitePicker:not([hidden]) button');
    });
    await h.step('Pick the design you want.', () => h.click('#zipSitePicker button:has-text("Salon")'));
    await h.step('Fill in your details once: your business name, phone, email, address, opening hours and colours.', async () => {
      await h.type('#zipSitePicker input[name=name]', 'Bella Hair & Beauty');
      await h.type('#zipSitePicker input[name=phone]', '+46 70 123 45 67');
      await h.point('#zipSitePicker input[name="color:primary"]');
      await page.fill('#zipSitePicker input[name="color:primary"]', '#2f6f6a');
    });
    await h.step('Press Load this website. Your details are now on every page.', async () => { await h.click('#zipSitePicker button[type=submit]'); await h.scroll('#preview', 'center'); });
    await h.step('Next, write your own words. Press Edit text on the page, then click any heading, sentence or price and type.', async () => {
      await h.click('#editModeBtn');
      await editable();
      await h.scroll('#preview', 'start');
      await typeInto(page.frameLocator('#preview').locator('h1').first(), 'Beautiful hair, friendly prices');
    });
    await h.step('Use the tabs to switch pages. Here we change a price on the treatments page.', async () => {
      await h.click('#pageTabs button:has-text("Treatments")');
      await editable();
      await h.scroll('#preview', 'start');
      await typeInto(page.frameLocator('#preview').locator('.price').first(), 'from £39');
    });
    await h.step('When you are done, press Done editing, then download all the pages as one zip file. Unzip it, and that folder is your finished website.', async () => { await h.click('#editModeBtn'); await h.point('#downloadZipBtn'); });
    await h.go('__pack/START-HERE.html');
    await h.step('Add your own photos to the images folder: one for the top of the home page, and one for the about page. Until you do, a colour gradient shows instead.', () => h.scroll('h2:has-text("Add your photos")', 'start'));
    await h.step('Finally, publish it for free. On Netlify Drop you drag the folder onto the page and get a live address in seconds. You can connect your own domain later.', () => h.scroll('h2:has-text("Publish it free")', 'start'));
  }
});

S('quiz-forge.html', {
  title: 'Quiz Forge', subtitle: 'The big screen asks, everyone answers on a phone',
  intro: 'Welcome to Quiz Forge. Make your own quiz, and play it live with a class, a team or the whole family. No app, and no account.',
  async run(h, page) {
    // The two phones are real: they join from this computer through a small stand-in for the connection service.
    const box = new Map(), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    const link = ctx => ctx.route('https://signal.test/**', async r => {
      const u = new URL(r.request().url()), k = u.pathname, m = r.request().method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
      if (m === 'PUT') box.set(k, r.request().postData()); if (m === 'DELETE') box.delete(k);
      if (m !== 'GET') return r.fulfill({ status: 200, headers: H, body: '{}' });
      if (!box.has(k) && u.searchParams.get('wait')) await new Promise(ok => setTimeout(ok, 400));
      return box.has(k) ? r.fulfill({ status: 200, headers: H, contentType: 'application/json', body: box.get(k) }) : r.fulfill({ status: 404, headers: H, body: '{}' });
    });
    await link(h.ctx); await page.evaluate(() => { window.__SIGNAL_URL_OVERRIDE = 'https://signal.test'; });
    const phones = {}, phase = x => page.waitForFunction(x => MigaClass.current.phase === x, x, { timeout: 20000 });
    const show = async n => { const src = n ? 'data:image/jpeg;base64,' + (await phones[n].screenshot({ type: 'jpeg', quality: 80 })).toString('base64') : ''; await page.evaluate(([src, n]) => { let e = document.getElementById('tvPhone'); if (!e) { e = document.createElement('div'); e.id = 'tvPhone'; e.style.cssText = 'position:fixed;right:18px;top:70px;z-index:2147483600;width:190px;border:8px solid #0b1016;border-radius:26px;overflow:hidden;box-shadow:0 14px 40px rgba(0,0,0,.6);background:#0b1016;color:#fff;font:700 14px Arial;text-align:center'; document.body.appendChild(e); } e.style.display = src ? 'block' : 'none'; e.innerHTML = '<div style="padding:3px 0 7px"></div><img alt="" style="width:100%;display:block">'; if (src) { e.children[0].textContent = n + '’s phone'; e.children[1].src = src; } }, [src, n]); };
    const realAddress = () => page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.mclass'), 4); let n; while ((n = w.nextNode())) n.data = n.data.replace(/127\.0\.0\.1:\d+/, 'migabuilder.com'); });
    await h.step('Write a question, type the answers, and tick the right one.', async () => { await h.type('.q textarea', 'Which planet is the biggest?'); await page.fill('[data-opt="0"]', 'Mars'); await page.fill('[data-opt="1"]', 'Jupiter'); await page.fill('[data-opt="2"]', 'Venus'); await page.fill('[data-opt="3"]', 'Earth'); await page.uncheck('.q [data-right="0"]'); await h.click('.q [data-right="1"]'); });
    await h.step('Choose the time and the points, add a picture, or write an explanation that appears after the answer.', () => h.point('.q .row3'));
    await h.step('There are also true or false questions, typed answers and polls.', () => h.point('[data-add=tf]'));
    await h.step('Do you already have questions? Paste them, with a star in front of the right answer. Rows from a spreadsheet work too.', async () => { await h.click('#pasteBtn'); await page.fill('#pasteText', 'What is the capital of Kenya?\nMombasa\n* Nairobi\nKisumu\nNakuru\n\nWhich animal is a mammal?\nShark\n* Dolphin\nPenguin\nCrocodile'); await h.point('#pasteText'); });
    await h.click('#pasteAdd'); await page.fill('#title', 'Friday quiz');
    await h.step('Now choose if everybody plays alone or in teams, and press Play live.', async () => { await h.select('#teams', '2'); await h.click('#live'); });
    await page.waitForSelector('.mc-code', { timeout: 30000 }); await realAddress();
    await h.skip('Two players scan the code', async () => {
      const url = await page.evaluate(() => MigaClass.current.joinUrl);
      for (const n of ['Anna', 'Ben']) { const c = await h.ctx.browser().newContext({ viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true }); await c.addInitScript(() => { window.__SIGNAL_URL_OVERRIDE = 'https://signal.test'; }); await link(c); const p = phones[n] = await c.newPage(); await p.goto(url); await p.fill('#mcName', n); await p.click('#mcGo'); await p.waitForSelector('text=You’re in!', { timeout: 60000 }); }
    });
    await realAddress();
    await h.step('Everyone scans the code with a phone and types a name. The teams fill up by themselves. Then press Start.', async () => { await h.point('.mc-teams'); await h.wait(1200); });
    await h.click('.mclass [data-x=start]'); await h.unring(); await phase('q'); await phones.Anna.waitForSelector('.mc-opt[data-c]');
    await h.step('The question is on the big screen, and the answers are on every phone. The faster the right answer, the more points.', async () => { await show('Anna'); await h.wait(600); });
    await phones.Anna.click('.mc-opt[data-c="1"]'); await phones.Ben.click('.mc-opt[data-c="0"]'); await phase('reveal'); await phones.Anna.waitForSelector('.res');
    await h.step('When everybody has answered, the right answer appears, with the points of each team.', async () => { await show('Anna'); await h.wait(800); });
    await h.skip('The next questions', async () => { for (let i = 1; i < 3; i++) { await page.click('.mclass [data-x=next]'); await phase('q'); for (const n in phones) { await phones[n].waitForSelector('.mc-opt[data-c="1"]:not(:disabled)'); await phones[n].click('.mc-opt[data-c="1"]'); } await phase('reveal'); } await show(''); });
    await h.click('.mclass [data-x=end]');
    await h.step('At the end there is a podium for the winners, and a list of the questions worth going through again. You can download the results too.', () => h.wait(1800));
    await h.sampleShot('.mclass', 'Winners from this video');
    await page.click('.mclass [data-x=close]');
    await h.step('You can also share the quiz as a link for practice at home, or print it with the answers.', () => h.point('#share'));
    for (const n in phones) await phones[n].context().close();
  }
});

S('party-forge.html', {
  title: 'Party Forge', subtitle: 'The big screen is the game, the phones are the controllers',
  intro: 'Welcome to Party Forge. Put it on a TV or a laptop, and everyone plays with their own phone. No app, and no account.',
  async run(h, page) {
    // The three phones are real: they join from this computer through a small stand-in for the connection service.
    const box = new Map(), H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    const link = ctx => ctx.route('https://signal.test/**', async r => {
      const u = new URL(r.request().url()), k = u.pathname, m = r.request().method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
      if (m === 'PUT') box.set(k, r.request().postData()); if (m === 'DELETE') box.delete(k);
      if (m !== 'GET') return r.fulfill({ status: 200, headers: H, body: '{}' });
      if (!box.has(k) && u.searchParams.get('wait')) await new Promise(ok => setTimeout(ok, 400));
      return box.has(k) ? r.fulfill({ status: 200, headers: H, contentType: 'application/json', body: box.get(k) }) : r.fulfill({ status: 404, headers: H, body: '{}' });
    });
    await link(h.ctx); await page.evaluate(() => { window.__SIGNAL_URL_OVERRIDE = 'https://signal.test'; });
    const phones = {}, state = () => page.evaluate(() => { const g = PartyForge.game; return { phase: g.phase, kind: (g.plan[g.at] || {}).k, artist: g.d && g.d.p.name, word: g.d && g.d.word, writer: g.w && g.w.i >= 0 && g.w.list[g.w.i] ? g.w.list[g.w.i].p.name : '' }; });
    // Show what one phone sees, in the corner of the big screen.
    const show = async n => { const src = n ? 'data:image/jpeg;base64,' + (await phones[n].screenshot({ type: 'jpeg', quality: 80 })).toString('base64') : ''; await page.evaluate(([src, n]) => { let e = document.getElementById('tvPhone'); if (!e) { e = document.createElement('div'); e.id = 'tvPhone'; e.style.cssText = 'position:fixed;right:22px;top:90px;z-index:2147483600;width:222px;border:8px solid #0b1016;border-radius:26px;overflow:hidden;box-shadow:0 14px 40px rgba(0,0,0,.6);background:#0b1016;color:#fff;font:700 14px Arial;text-align:center'; document.body.appendChild(e); } e.style.display = src ? 'block' : 'none'; e.innerHTML = '<div style="padding:3px 0 7px"></div><img alt="" style="width:100%;display:block">'; if (src) { e.children[0].textContent = n + '’s phone'; e.children[1].src = src; } }, [src, n]); };
    await h.step('Choose the rounds: draw it and guess, finish the sentence, who wrote that, and bluff. You can add your own words and questions too.', async () => { await h.point('#rounds'); await h.select('#len', '1'); });
    await h.step('Press Open the room.', () => h.click('#openRoom'));
    await page.waitForFunction(() => window.PartyForge.game && PartyForge.game.url, null, { timeout: 30000 });
    const realAddress = () => page.evaluate(() => { const w = document.createTreeWalker(document.getElementById('stage'), 4); let n; while ((n = w.nextNode())) n.data = n.data.replace(/127\.0\.0\.1:\d+/, 'migabuilder.com'); }); await realAddress();
    await h.skip('Three friends scan the code', async () => {
      const url = await page.evaluate(() => PartyForge.game.url);
      for (const n of ['Anna', 'Ben', 'Cleo']) { const c = await h.ctx.browser().newContext({ viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true }); await c.addInitScript(() => { window.__SIGNAL_URL_OVERRIDE = 'https://signal.test'; }); await link(c); const p = phones[n] = await c.newPage(); await p.goto(url); await p.fill('#pn', n); await p.click('#pgo'); await p.waitForSelector('text=You’re in!', { timeout: 60000 }); }
    });
    await realAddress();
    await h.step('Everyone scans the code with their phone and types a name. The players appear on the big screen. Then press start.', async () => { await h.point('.crowd'); await h.wait(1500); });
    await h.click('[data-x=start]'); await h.unring();
    const said = new Set();
    for (let i = 0; i < 60; i++) {
      const s = await state(); if (s.phase === 'end') break;
      if (s.phase === 'pick') { const a = phones[s.artist], first = !said.has('pick'); said.add('pick'); if (first) await h.step('One player gets a secret choice of words on their phone, and picks one to draw.', async () => { await show(s.artist); }); await a.click('[data-w] >> nth=1'); await page.waitForFunction(() => PartyForge.game.phase === 'draw'); }
      else if (s.phase === 'draw') {
        const a = phones[s.artist], first = !said.has('draw'); said.add('draw'); await a.waitForSelector('#pad'); const b = await a.locator('#pad').boundingBox();
        const line = async pts => { await a.mouse.move(b.x + b.width * pts[0][0], b.y + b.height * pts[0][1]); await a.mouse.down(); for (const q of pts.slice(1)) { await a.mouse.move(b.x + b.width * q[0], b.y + b.height * q[1], { steps: 4 }); await h.wait(first ? 60 : 0); } await a.mouse.up(); };
        const ring = (x, y, r) => Array.from({ length: 19 }, (_, k) => [x + r * Math.cos(k / 18 * 6.283), y + r * Math.sin(k / 18 * 6.283)]);
        const art = async () => { await line(ring(.5, .5, .3)); await line(ring(.4, .42, .04)); await line(ring(.6, .42, .04)); await line([[.36, .6], [.43, .68], [.5, .7], [.57, .68], [.64, .6]]); };
        if (first) await h.step('The drawing appears on the big screen while the finger moves. The others type what they see. A quick right guess is worth more points.', async () => { await art(); await show(s.artist); }); else await art();
        for (const n of Object.keys(phones)) if (n !== s.artist) { await phones[n].fill('#gi', s.word); await phones[n].click('#gb'); }
        await page.waitForFunction(() => PartyForge.game.phase === 'shown'); if (first) { await show(''); await h.wait(2200); }
      } else if (s.phase === 'write') {
        const first = !said.has('write' + s.kind); said.add('write' + s.kind);
        const words = s.kind === 'who' ? { Anna: 'I once fell asleep in a library', Ben: 'Pancakes, always pancakes', Cleo: 'My goldfish has a name tag' } : s.kind === 'bluff' ? { Anna: 'a hat that is much too small', Ben: 'someone who talks to pigeons', Cleo: 'the last crisp in the bag' } : { Anna: 'a very confident pigeon', Ben: 'my grandmother’s drum solo', Cleo: 'seventeen tiny umbrellas' };
        const write = async () => { for (const n of Object.keys(phones)) { await phones[n].waitForSelector('#wa'); await phones[n].fill('#wa', words[n]); if (first && n === 'Ben') await show('Ben'); if (n !== 'Cleo' && first) await h.wait(700); await phones[n].click('#wb'); } };
        if (first) await h.step(s.kind === 'who' ? 'In Who wrote that, everybody answers a question about themselves, and the others guess who it was.' : s.kind === 'bluff' ? 'In Bluff you see a strange but real word. Everybody invents a meaning, and then you look for the true one.' : 'In Finish the sentence, everybody writes an ending on their own phone.', write); else await write();
        await page.waitForFunction(() => PartyForge.game.phase !== 'write'); await show('');
      } else if (s.phase === 'vote') {
        const first = !said.has('vote'); said.add('vote');
        const vote = async () => { for (const n of Object.keys(phones)) { if (s.kind === 'who' && n === s.writer) continue; await phones[n].waitForSelector('.choice'); if (first && n === 'Anna') { await show('Anna'); await h.wait(2500); } await phones[n].click('.choice >> nth=0'); } };
        if (first) await h.step('Then vote for the best one. Nobody can vote for their own.', vote); else await vote();
        await page.waitForFunction(() => PartyForge.game.phase !== 'vote'); await show(''); await h.wait(1500);
      } else await page.click('[data-x=next],[data-x=whonext]');
    }
    await h.step('And at the end, the winner. Play again with the same phones, or change the rounds.', () => h.wait(2500));
    await h.sampleShot('#stage', 'The end of the game in this video');
  }
});

S('stopmotion-forge.html', {
  title: 'Stop Motion Forge', subtitle: 'Bring toys, clay and paper to life',
  intro: 'Welcome to Stop Motion Forge. Take a picture, move your figure a little, take the next picture, and it comes to life.',
  async run(h, page) {
    // A pretend camera: a table with a small robot that is moved between the pictures.
    await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'); window.pose = 0;
      const box = (x, y, w, hh, f, r = 14) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, hh, r); g.fill(); };
      const draw = () => { const n = window.pose, sky = g.createLinearGradient(0, 0, 0, 470); sky.addColorStop(0, '#8fcbe8'); sky.addColorStop(1, '#dff1f7'); g.fillStyle = sky; g.fillRect(0, 0, 1280, 470); g.fillStyle = '#b98352'; g.fillRect(0, 470, 1280, 250); g.fillStyle = 'rgba(80,45,15,.18)'; for (let y = 500; y < 720; y += 52) g.fillRect(0, y, 1280, 4);
        box(960, 250, 190, 240, '#3f8f4b', 95); box(1040, 440, 34, 90, '#6b4423', 6); box(90, 330, 90, 160, '#c0453a', 8); box(80, 310, 110, 26, '#8f2f27', 6);
        const x = 260 + n * 46, hop = n >= 9 ? Math.sin(Math.min(1, (n - 8) / 5) * Math.PI) * 130 : 0, y = 300 - hop, s = n % 2 ? 16 : -16;
        g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(x + 70, 556, 90 - hop * .2, 14, 0, 0, 7); g.fill();
        box(x + 18 + s, y + 178, 34, 74, '#37474f'); box(x + 88 - s, y + 178, 34, 74, '#37474f'); box(x, y + 70, 140, 120, '#e2a63b'); box(x + 20, y - 24, 100, 84, '#f2c56b'); box(x + 38, y, 22, 26, '#16202b', 11); box(x + 80, y, 22, 26, '#16202b', 11); box(x + 50, y + 36, 40, 8, '#16202b', 4); box(x + 65, y - 52, 10, 30, '#37474f', 4); box(x + 57, y - 66, 26, 22, '#c0453a', 11); box(x - 26, y + 84 + s, 26, 76, '#c58a22'); box(x + 140, y + 84 - s - hop * .3, 26, 76, '#c58a22'); box(x + 46, y + 104, 48, 40, '#fff3d6', 8); requestAnimationFrame(draw); };
      draw(); navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
    });
    await h.step('Put your phone or laptop where it cannot move, and start the camera. If you have pictures already, add those instead.', async () => { await h.click('#camBtn'); });
    await page.waitForFunction(() => StopMotion.mode === 'live');
    const snap = async (n, slow) => { for (let i = 0; i < n; i++) { const k = await page.evaluate(() => StopMotion.frames.length); await page.evaluate(() => document.getElementById('snap').click()); await page.waitForFunction(k => StopMotion.frames.length > k, k); await page.evaluate(() => { window.pose++; }); await h.wait(slow ? 1100 : 260); } };
    await h.step('Press the red button to take a picture. Move the figure a little, and take the next one.', async () => { await h.point('#snap'); await snap(2, true); });
    await h.step('The last picture shines through, so you see exactly how far you moved it. That is called onion skin.', async () => { await h.unring(); await snap(3, true); });
    await h.step('Keep going. Or let the page take a picture every few seconds, while you move things.', async () => { await h.point('#timerBtn'); await snap(9); });
    await h.step('Press Play to watch it.', async () => { await h.click('#playBtn'); await h.unring(); await h.wait(3200); });
    await h.step('Copy a picture, hold it longer, delete it or move it. Then set the speed.', async () => { await h.click('.fr >> nth=2'); await h.click('[data-e=hold]'); await h.point('#fps'); });
    await h.step('Give your figure a voice. Tap a picture, press Record a voice from here, and talk while the film plays. Or put a sound there.', async () => { await h.click('.fr >> nth=8'); await h.point('#voiceBtn'); await h.wait(2500); await h.click('[data-e=sound]');
      const n = 24000, w = Buffer.alloc(44 + n * 2); w.write('RIFF', 0); w.writeUInt32LE(36 + n * 2, 4); w.write('WAVEfmt ', 8); [[16, 16, 4], [1, 20, 2], [1, 22, 2], [48000, 24, 4], [96000, 28, 4], [2, 32, 2], [16, 34, 2]].forEach(([v, at, b]) => w.writeUIntLE(v, at, b)); w.write('data', 36); w.writeUInt32LE(n * 2, 40);
      let ph = 0; for (let i = 0; i < n; i++) { const t = i / 48000; ph += (180 + 420 * t + 40 * Math.sin(t * 70)) / 48000 * 6.283; w.writeInt16LE(Math.round(Math.sin(ph) * Math.exp(-t * 6) * 14000), 44 + i * 2); }
      await page.setInputFiles('#sndFile', { name: 'boing.wav', mimeType: 'audio/wav', buffer: w }); await h.unring(); });
    await h.step('Add a title, words at the end, and music.', async () => { await h.type('#title', 'The Robot Who Could Jump'); await h.type('#credit', 'A film by Sam and Noor'); await h.point('#musicFile'); });
    await h.step('And make the video.', () => h.click('#make'));
    await h.skip('Making the video', () => page.waitForSelector('#result:not([hidden])', { timeout: 120000 }));
    await h.step('Here it is, an M P 4 that plays everywhere. Your pictures never leave this device.', async () => { await h.scroll('#out', 'center'); await page.evaluate(() => { const v = document.getElementById('out'); v.muted = true; v.play(); }); await h.wait(3500); });
    await h.sampleDownload('#dl', 'Film made in this video');
  }
});

S('recipe-forge.html', {
  title: 'Recipe Forge', subtitle: 'The same steps for a whole folder of photos',
  intro: 'Welcome to Recipe Forge. Say once what should happen to a picture, and let it happen to all of them.',
  async run(h, page) {
    const art = await page.evaluate(() => {
      const mk = (bg, w, hh, f) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, hh); f(g); return c.toDataURL('image/jpeg', .93).split(',')[1]; };
      const rr = (g, x, y, w, hh, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, hh, r); g.fill(); };
      return [['candle', mk('#e9e2d6', 1200, 900, g => { rr(g, 480, 330, 240, 330, 24, '#7a4a8c'); rr(g, 515, 420, 170, 130, 10, '#f3e6d0'); rr(g, 592, 268, 16, 66, 4, '#3a2a20'); g.fillStyle = '#ff9d2e'; g.beginPath(); g.ellipse(600, 236, 22, 44, 0, 0, 7); g.fill(); })],
        ['tote-bag', mk('#dfe5ea', 900, 1200, g => { g.lineWidth = 26; g.strokeStyle = '#a8742f'; g.beginPath(); g.arc(450, 470, 130, Math.PI, 0); g.stroke(); rr(g, 240, 460, 420, 460, 18, '#c98f3d'); g.fillStyle = '#7d2b24'; g.beginPath(); g.arc(450, 680, 100, 0, 7); g.fill(); })],
        ['bowl', mk('#ece7df', 1300, 900, g => { g.fillStyle = '#2f7f86'; g.beginPath(); g.arc(650, 420, 270, 0, Math.PI); g.fill(); rr(g, 540, 660, 220, 50, 14, '#23646a'); rr(g, 370, 396, 560, 40, 20, '#55b1b8'); })],
        ['plant-pot', mk('#e4e8e0', 1000, 1100, g => { for (const [x, r] of [[-70, -.5], [0, 0], [70, .5]]) { g.save(); g.translate(500 + x, 440); g.rotate(r); g.fillStyle = '#3d8b4a'; g.beginPath(); g.ellipse(0, -60, 55, 170, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#c4623a'; g.beginPath(); g.moveTo(330, 540); g.lineTo(670, 540); g.lineTo(620, 860); g.lineTo(380, 860); g.fill(); rr(g, 310, 500, 380, 70, 12, '#a84f2c'); })]];
    });
    await h.step('Add your pictures, or a whole folder. Here are four products from a small shop, all in different sizes.', async () => { await h.point('#drop'); await page.setInputFiles('#files', art.map(([n, b]) => ({ name: n + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b, 'base64') }))); await page.waitForFunction(() => RecipeForge.files.length === 4); await h.point('#list'); });
    await h.step('Start from a ready-made recipe, like Shop on white or Price tags.', async () => { await h.click('#presets button:has-text("Shop on white")'); });
    await h.step('A recipe is a list of steps, done from top to bottom. Change them, move them, switch one off, or add your own.', () => h.point('#steps'));
    await h.step('We add a price tag. The prices come from a list with the file names, so every picture gets its own.', async () => { await h.select('#addStep', 'tag'); await h.wait(300); await page.evaluate(() => { const r = JSON.parse(JSON.stringify(RecipeForge.recipe)); r[r.length - 1].o.list = 'candle, £9\ntote-bag, £15\nbowl, £22\nplant-pot, £12'; RecipeForge.use({ steps: r, out: { fmt: 'image/jpeg', names: 'shop-{n3}-{name}' } }); }); await h.point('#steps > :last-child'); });
    await h.step('You can put your own logo on every picture too. Choose it once, and it stays with the recipe.', async () => { await h.select('#addStep', 'logo'); await h.wait(300); const l = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 420; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#0E2A47'; g.beginPath(); g.roundRect(0, 0, 420, 150, 75); g.fill(); g.fillStyle = '#fff'; g.font = '700 62px Georgia'; g.textAlign = 'center'; g.fillText('Little Shop', 210, 96); return c.toDataURL().split(',')[1]; }); await page.setInputFiles('[data-pic=img]', { name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(l, 'base64') }); await page.waitForSelector('#steps img'); await h.select('#steps > :last-child [data-k=pos]', 'tl'); });
    await h.step('Check the before and after. Click another picture to test it as well.', async () => { await h.wait(900); await h.point('#after'); });
    await h.step('Then make them all. You get one ZIP file, and the pictures never leave your device.', () => h.point('#run'));
    await h.sampleDownload('#run', 'Shop pictures made in this video');
    await h.step('Save the recipe for next week, or send a link to a colleague. The link holds the steps, not your pictures or prices.', () => h.point('#saveR'));
  }
});

S('pocketbook-forge.html', {
  title: 'Pocket Book Forge', subtitle: 'One sheet of paper, one cut, a real little book',
  intro: 'Welcome to Pocket Book Forge. One sheet of paper becomes a book with eight pages.',
  async run(h, page) {
    await page.evaluate(() => PocketBook.ready);
    await h.step('Start from a ready-made book, or add up to eight photos. We pick My first story.', () => h.click('#starts button:has-text("My first story")'));
    await h.step('No idea what to write? Give the AI one idea and the name of a child, and it writes a bedtime story for the whole book. The name is filled in on your device. The AI never sees it.', async () => {
      await h.ctx.route(/migabuilder-gemini/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ title: '[NAME] and the Moon', cover_picture: 'a round, smiling moon', pages: [['[NAME] looked out of the window. The moon looked sad.', 'a window at night'], ['“Why are you sad?” asked [NAME]. “Nobody says good night to me.”', 'a sad moon'], ['So [NAME] opened the window and waved with both hands.', 'two waving hands'], ['The cat waved. The owl waved. Even the sleepy tree waved.', 'a cat and an owl'], ['The moon smiled so brightly that the whole garden glowed.', 'a glowing garden'], ['Then [NAME] yawned, and the moon tucked in all the stars.', 'stars under a blanket']].map(([text, picture]) => ({ text, picture })), end: 'Good night, [NAME]. Good night, moon.' }) }] } }] }) }));
      await h.click('#storyBox > summary'); await h.type('#idea', 'a moon that nobody says good night to'); await h.type('#kid', 'Pim'); await h.click('#write'); await page.waitForFunction(() => /ready/.test(document.getElementById('status').textContent)); await h.unring(); await h.scroll('#pages', 'center'); await h.wait(2500);
    });
    await h.step('Choose a page and change the words. This is the front cover.', async () => { await h.click('#pages > :first-child'); await h.type('#text', 'Pim and the Moon'); });
    await h.step('Every page can have its own colour, and big or small letters.', async () => { await h.point('#tcol'); await page.$eval('#bg', e => { e.value = '#1d3557'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await page.$eval('#tcol', e => { e.value = '#ffe08a'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); });
    await h.step('Children can draw right on the page.', async () => {
      await h.select('#tpos', { index: 0 }); await h.click('#drawBtn'); await h.click('#inks > :nth-child(4)'); await h.scroll('#ed', 'center'); await h.unring(); const b = await page.locator('#ed').boundingBox();
      const line = async pts => { await page.mouse.move(b.x + b.width * pts[0][0], b.y + b.height * pts[0][1]); await page.mouse.down(); for (const q of pts.slice(1)) await page.mouse.move(b.x + b.width * q[0], b.y + b.height * q[1], { steps: 3 }); await page.mouse.up(); };
      const arc = (x, y, r, a, z) => Array.from({ length: 25 }, (_, k) => [x + r * Math.cos(a + (z - a) * k / 24), y + r * .71 * Math.sin(a + (z - a) * k / 24)]);
      await line(arc(.5, .6, .2, 0, 6.3)); await line(arc(.43, .57, .025, 0, 6.3)); await line(arc(.57, .57, .025, 0, 6.3)); await line(arc(.5, .62, .09, .3, 2.84));
    });
    await h.step('Turn the pages to see how the finished book will look.', async () => { for (let i = 0; i < 3; i++) await h.click('#fwd1', { after: 700 }); });
    await h.step('Save the PDF and print it on one side of the paper.', () => h.point('#pdf'));
    await h.sampleDownload('#pdf', 'Little book made in this video');
    await h.step('Then follow the pictures: fold it, make one cut on the red line, push it together, and your book is ready.', () => h.point('#fold'));
  }
});

S('airband-forge.html', {
  title: 'Air Band', subtitle: 'Play drums, harp and chords in the air',
  intro: 'Welcome to Air Band. Your webcam sees your hands, so you can play instruments that are not there.',
  async run(h, page) {
    const tap = async (id, n = 1) => { const p = await page.evaluate(id => { const p = AirBand.pads.find(p => p.id === id); return [p.x / 1280, p.y / 720]; }, id), b = await page.locator('#cv').boundingBox(); for (let i = 0; i < n; i++) { await page.mouse.click(b.x + b.width * p[0], b.y + b.height * p[1]); await h.wait(300); } };
    await h.step('Press Play with the camera, and hold your hands where it can see them. The picture never leaves your device.', () => h.point('#cam'));
    await h.step('No camera? Play with touch, the mouse or the keyboard. That is how we do it here.', () => h.click('#touch'));
    await h.step('These are your drums. With the camera, move your pointing finger down into one, like a drum stick. Faster is louder.', async () => { await h.unring(); await h.scroll('#cv', 'center'); for (const d of ['kick', 'snare', 'kick', 'kick', 'snare']) await tap(d); });
    await h.step('Start the backing band, and pick a style, a speed, a key and a mood.', async () => { await h.click('#beat'); await h.point('#style'); });
    await h.step('Now the harp. Move across the strings. Every note fits the band, so you cannot play a wrong one.', async () => { await h.click('[data-i=harp]'); await h.scroll('#cv', 'center'); await h.unring(); for (const k of ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'h', 'f', 'd', 'a']) { await page.keyboard.press(k); await h.wait(230); } });
    await h.step('There are also chimes, chords, and a space siren that you play with two hands: one for how high, and one for how loud.', async () => { await h.click('[data-i=chimes]'); await h.click('[data-i=siren]'); });
    await h.step('Want a game? Choose a song and press Play the song game. Hit the bell when the ring closes around it.', async () => {
      await h.select('#song', 'twinkle'); await h.click('#game'); await h.scroll('#cv', 'center'); await h.unring();
      await page.evaluate(() => new Promise(done => { const G = AirBand.game; let i = 0; const f = () => { while (i < 14 && AirBand.now >= G.notes[i].t - .01) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'asdfghjk'[G.notes[i].pad], bubbles: true })); i++; } if (i < 14 && AirBand.game) setTimeout(f, 8); else done(); }; f(); }));
      await h.wait(700);
    });
    await h.click('#game');
    await h.click('[data-i=drums]');
    await h.step('Press Record to keep a video of your band, with the sound.', async () => { await h.click('#recB'); await h.scroll('#cv', 'center'); await h.unring(); for (const d of ['kick', 'snare', 'kick', 'snare', 'kick', 'snare']) await tap(d); });
    await h.click('#recB'); await page.waitForSelector('#result:not([hidden])', { timeout: 60000 });
    await h.sampleDownload('#dl', 'Recording made in this video');
  }
});

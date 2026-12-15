# MigaBuilder tool regression test plan

Scope: PDF Forge, Document Forge, Grammar Forge, CV Forge and Image Forge.

**Status:** This is a test plan, not a record of tests passed. Run it in current Chrome, Firefox and Safari before merging the code changes or describing the tools as fully verified.

## 1. Document Forge

### Isolated HTML preview security
- Create an HTML file containing normal headings/paragraphs plus:
  `<script>alert('xss')</script>`
  `<img src="x" onerror="alert('xss')">`
  `<a href="https://example.com" target="_top">test link</a>`
  `<form action="https://example.com"><button>submit</button></form>`
- Open it in Document Forge. Expected: ordinary safe content renders inside the preview; no alert runs; no form submits; no popup or top-level navigation occurs.
- Inspect the preview iframe: it must have an empty `sandbox` attribute and a restrictive CSP. External images, stylesheets and scripts should not load.
- Repeat with a DOCX containing a heading, bold text, a link and an embedded image, and with a PDF converted to Word. Expected: both generated previews use the same isolated iframe, safe content renders, and no script executes.
- Verify that HTML export still downloads the original document content. Do not treat the exported file as a safe web page for publishing; it is a document conversion output.

### Unicode PDF output
- Convert TXT and DOCX text containing: `Å Ä Ö å ä ö é ñ ç € “quotes” — déjà vu`.
- Expected: all listed characters remain intact in the PDF; no question marks or missing glyphs.
- Test an Arabic, Chinese, Japanese, Korean and emoji sample. Expected: a clear unsupported-character message rather than silently corrupted output until suitable fonts and shaping are added.
- Test ordinary ASCII and Swedish text while offline. Expected: ASCII/Latin-1 conversion still works without downloading the extended font.
- Test extended Latin while offline. Expected: a clear font-download error and no misleading success message.

### Existing conversions
- TXT, Markdown, HTML and CSV to PDF/DOCX.
- DOCX to PDF/HTML/TXT.
- PDF to DOCX, page images ZIP and extracted text.
- PNG/JPG/WebP to PDF.
- Open every output in a separate reader/editor and compare page count, text, line breaks and images.

## 2. PDF Forge

- Merge two PDFs with distinct page labels; verify page order and total count.
- Reorder pages using both the page-order field and thumbnails; verify both methods agree.
- Rotate pages and insert a blank page; verify dimensions/orientation.
- Split a multi-page PDF; open every page in the downloaded ZIP.
- Add footer and watermark text containing `Å Ä Ö å ä ö é ñ ç € —`; verify the characters in a PDF reader.
- Verify ASCII footer/watermark still works offline. Verify extended Latin reports a clear font-loading error if offline.
- Lock a PDF with AES-256, reopen it with the password, and verify an incorrect password is rejected.
- Remove metadata; inspect document properties and confirm the XMP metadata block is absent.
- Test encrypted, damaged, very large and mixed page-size PDFs. Confirm errors are readable and do not leave stale success messages.

## 3. Grammar Forge

Run each language separately (English, Swedish, German, French, Spanish, Portuguese, Arabic, Chinese and Kiswahili):
- Include a known typo, repeated word, doubled spaces and punctuation spacing issue.
- Confirm suggestions are language-appropriate and that Accept/Ignore/Ignore-this-change behave correctly.
- Test accented letters, apostrophes, names, URLs, numbers and specialist terms.
- Check for false positives in correct sentences. Rule-based suggestions should never be presented as a complete grammar proofread.

## 4. CV Forge

- Create a CV with a long work history and long bullet points; test one-page fit and the warning when it cannot fit legibly.
- Test every template/layout at desktop and mobile widths.
- Export PDF; verify text is selectable/searchable and that the layout matches the preview.
- Export a profile JSON, reload it in a fresh session and compare all fields, experience, education and photo.
- Test names and content with Swedish and other extended Latin characters.
- Test invalid/truncated JSON and an oversized photo; errors should be clear and the previous CV should not be lost.
- Test AI tailoring separately and verify the privacy notice accurately describes what text is sent to Gemini.

## 5. Image Forge

- Convert PNG to JPG, JPG to PNG, PNG/JPG to WebP and WebP to PNG/JPG.
- Verify transparency is retained for PNG/WebP and correctly flattened for JPG.
- Resize portrait, landscape and square images; confirm aspect ratio is preserved.
- Compress with and without a target file-size limit; verify the result is below the limit when achievable and that an over-limit result is clearly identified otherwise.
- Process a mixed batch; verify every output has the correct name, extension, dimensions and MIME type.
- Test large images, corrupted images and unsupported file types.
- Inspect output metadata; confirm GPS/location metadata is removed. Do not promise complete metadata removal unless EXIF, XMP, IPTC and other relevant chunks are checked.

## Privacy and release checks

- Use browser developer tools to confirm no user document/image bytes are sent to a server. Generic library/font downloads are separate from document uploads and should be disclosed accurately.
- Test the tools in private browsing and with third-party cookies disabled.
- Test keyboard-only use, focus visibility, screen-reader labels and mobile file selection.
- Check console errors, failed network requests, object-URL cleanup and memory usage after repeated conversions.
- Record browser, OS, sample-file details, expected result, actual result and pass/fail for every test before release.

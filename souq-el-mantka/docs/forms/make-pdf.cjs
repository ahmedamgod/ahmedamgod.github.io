const { chromium } = require('playwright');
const [src, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + src, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const fonts = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length);
  await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: '<div style="width:100%;font-size:8px;color:#7a8c86;text-align:center;font-family:sans-serif">Souq El Mantka · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  console.log('fonts loaded:', fonts); await b.close();
})();

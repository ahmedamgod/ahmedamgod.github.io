// Builds ../cv.pdf from cv.html (one A4 page). Run: node cv-src/build.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.join(__dirname, 'cv.html')); await p.waitForTimeout(300);
  const h = await p.evaluate(() => Math.max(document.querySelector('.main').scrollHeight, document.querySelector('.side').scrollHeight));
  console.log('content height px:', h, '(A4 = 1123)');
  await p.pdf({ path: path.join(__dirname, '..', 'cv.pdf'), format: 'A4', printBackground: true, pageRanges: '1' });
  await b.close();
})();

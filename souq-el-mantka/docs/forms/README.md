# Printable forms

`restaurant-onboarding.html` → `public/forms/restaurant-onboarding.pdf` (6 A4 pages, Arabic).

Regenerate after editing the HTML:
```bash
# fonts: Cairo woff2 files from @fontsource/cairo next to the HTML (cairo-{arabic,latin}-{400,700,800}-normal.woff2) + icon.svg
node docs/forms/make-pdf.cjs "$PWD/docs/forms/restaurant-onboarding.html" "$PWD/public/forms/restaurant-onboarding.pdf"
```

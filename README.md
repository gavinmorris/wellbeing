# The Wellbeing Network

An interactive 3D map of how everyday habits feed wellbeing, with a short check-in quiz.
Live at https://wellbeing.gavinmorris.ie (hosted on Netlify, deploys from `main`).

## Files

- `index.html` – the whole page (3D model, quiz, results, account dialog, share card)
- `netlify/functions/account.mjs` – account sync API at `/api/account`, stores check-ins in Netlify Blobs under a random access code
- `og.png` – link preview image
- `netlify.toml` – publish settings and functions folder
- `package.json` – `@netlify/blobs` dependency for the function

## Accounts

No sign-up. A visitor can create an access code (e.g. `ABCD-EF23-GH45`) that stores only their quiz answers and check-in dates.
They open it on another device by typing the code or scanning the QR code, which links to `/?code=…`.
They can sign out of a device or delete their account from the Account dialog.

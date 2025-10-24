# Tax/Invoice Builder (React + Vite + Tailwind + Firebase)

## Quick Start
```bash
pnpm i    # or npm i / yarn
pnpm dev  # or npm run dev / yarn dev
```

Then open the printed local URL in your browser.

## Firebase Setup
Open `index.html` and set **window.__firebase_config** to your Firebase Web App config (from Firebase Console). Example:
```html
<script>
window.__firebase_config = {
  apiKey: "…",
  authDomain: "…",
  projectId: "…",
  storageBucket: "…",
  messagingSenderId: "…",
  appId: "…"
};
window.__app_id = "tax-docs-demo"; // change if you want project separation
window.__initial_auth_token = null; // keep null to sign-in anonymously
</script>
```

If you keep `__initial_auth_token = null`, the app will **sign in anonymously** and
store templates under:
`/artifacts/{__app_id}/users/{uid}/templates`

## Print / Export PDF
Use the **พิมพ์ / บันทึก PDF** button (built-in print styles for A4).
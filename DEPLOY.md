# Deploy FindIt to noconfig.app

## 1. Create the app
1. Go to https://noconfig.app and sign up.
2. Create a new Node.js app.
3. Link your Git repository (or upload the project files).

## 2. Build and start
`package.json` is ready for noconfig.app. noconfig runs the `build` script first (Vite for the front end, esbuild bundles the server to `server-dist/index.js`), then the `start` script:
```
NODE_ENV=production node server-dist/index.js
```
The start script does not build again, and the server runs on plain Node without a TypeScript loader. That keeps it inside the 256 MB free memory limit.

## 3. Persist the database and uploads
Set these environment variables in the app settings:
- `DATABASE_PATH=.data/findit.db`
- `UPLOAD_DIR=.data/uploads`
- `APP_URL=https://your-app-url`
- `ADMIN_PASSWORD=your-strong-password`

noconfig.app keeps files in `.data` across restarts and deploys. The database and uploads stay there.

## 4. Add payment and optional keys
- `WHOP_CHECKOUT_URL=https://whop.com/starbytedigital/findit-6f/`
- `WHOP_WEBHOOK_SECRET=...` (if you use webhooks)
- `GOOGLE_PLACES_API_KEY=...` (optional)

## 5. Whop webhook
In Whop, set the webhook URL to:
```
https://your-app-url/api/payments/whop/webhook
```
Set the return URL to:
```
https://your-app-url/billing/return
```

## 6. Go live
Deploy the app. Open the public URL and check:
- Home page loads.
- Search works.
- Admin login works with your admin password.
- A test payment activates Premium.

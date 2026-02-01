Webapp scaffold (frontend + proxy backend)

Frontend:
- webapp/frontend/index.html — small page that reads query params and posts to `/confirm`.
- webapp/frontend/app.js — JS to POST `{chatId, stake}` to backend

Backend:
- webapp/backend/index.js — Express app that serves frontend and forwards `/confirm` to your main backend at `BACKEND_URL`.
- webapp/backend/.env.example — example env values
- webapp/backend/package.json — minimal dependencies

How to run (from project root):

1) Start main backend and bot (ensure `MONGO_URI` and `BOT_TOKEN` set).
2) Start webapp backend:

```powershell
cd "c:\allprojects\next games\webapp\backend"
npm install
npm start
```

3) Open stake flow in Telegram; make sure `WEBAPP_URL` in your bot `.env` points to your webapp frontend URL, e.g. `http://localhost:5000` (frontend) or `http://localhost:4000` if using the backend proxy.

Frontend options (recommended: run dev server on port 5173):

- Run the Vite dev server (fast HMR) on port 5173:

```powershell
cd "c:\allprojects\next games\webapp\frontend"
npm install
npm run dev
```

This serves the frontend on `http://localhost:5173` by default. Set `WEBAPP_URL=http://localhost:5173` in the bot `.env` for local testing.

- Or run the included static server (uses `node server.js`) or the webapp backend which also serves the frontend and proxies `/confirm`:

```powershell
cd "c:\allprojects\next games\webapp\backend"
npm install
npm start
```

The proxy backend runs on `http://localhost:4000` by default and forwards confirm requests to your main backend.

# 5 ALIVE — 6-Player Multiplayer Card Game

Real-time 2–6 player multiplayer web version of **5 Alive** built with React, Vite, Tailwind CSS, Express, and Socket.IO.

## Deck Inventory (108 Cards)
- **47 Number Cards**: `0` (×8), `1` (×8), `2` (×8), `3` (×8), `4` (×8), `5` (×4), `6` (×2), `7` (×1)
- **30 Wild Cards**: `Bomb` (×1), `Hand-in & Re-deal` (×1), `Pass Me By` (×4), `Skip` (×4), `Reverse` (×6), `= 0` (×3), `= 10` (×2), `= 21` (×5), `Draw 1 (+1)` (×2), `Draw 2 (+2)` (×2)
- **30 Alive Cards**: 6 sets of `A-L-I-V-E` Heart/Skull cards
- **1 Rule Card**: In-game Rules & Inventory modal

## Local Development

```bash
npm install
npm run dev
```

- Client: `http://localhost:5173`
- Socket.IO Server: `http://localhost:3001`

Run tests & production build:

```bash
npm test
npm run build
```

## Production Deployment (Render)

Live: https://five-alive-multiplayer.onrender.com

The whole app runs as **one Render web service**: the Node server serves the built React client and hosts Socket.IO on the same URL, so no extra configuration is needed.

1. In Render, choose **New → Blueprint** and connect this repo. It reads `render.yaml`:
   - Build: `npm install --include=dev && npm run build` (`--include=dev` is required because `NODE_ENV=production` would otherwise skip the TypeScript/Vite/tsx dev dependencies)
   - Start: `npm start`
   - Health check: `/api/health`
2. Every push to `main` redeploys automatically.

Notes on the free plan:
- The service sleeps after ~15 minutes idle; the next visit takes ~30–60s to wake it.
- Game rooms live in memory, so a restart or redeploy ends games in progress.

### Chat & voice

Online rooms have a text chat and voice chat (left-edge buttons). Voice connects players' browsers directly with WebRTC; the server only relays connection setup. Most players connect via the built-in public STUN servers. Players on strict networks (some mobile carriers, offices) also need a TURN relay. To add one, set these on the Render service:

- `TURN_URLS` (comma-separated, e.g. `turn:global.relay.example.com:3478`)
- `TURN_USERNAME`
- `TURN_CREDENTIAL`

### Optional: frontend on Vercel

Vercel can't host persistent WebSocket connections, but it can serve the static client. `vercel.json` is preconfigured; set the environment variable `VITE_SERVER_URL` to the Render URL (e.g. `https://five-alive-multiplayer.onrender.com`) so the client connects to the Render server. Without it, a `*.vercel.app` deployment runs only the in-browser vs-AI mode.

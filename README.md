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

## Split Production Deployment (Vercel + Render)

Because Vercel serverless functions do not host persistent Socket.IO WebSocket rooms, deploy in two parts:

1. **Backend (Render)**: Create a Web Service from this repo using `render.yaml` (`npm install && npm run build`, start with `npm start`).
2. **Frontend (Vercel)**: Import this repo in Vercel (`vercel.json` is preconfigured) and set environment variable:
   - `VITE_SERVER_URL` = your Render service URL (e.g. `https://five-alive-server.onrender.com`)

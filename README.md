# Ajaia Docs — Frontend (React + Tailwind CSS + TipTap + Hey API)

## Prerequisites
- Node.js >= 20
- Backend API running on `http://localhost:3001` (see `../backend/README.md`)

## Setup & Run Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Development Server
```bash
npm run dev
```
- App URL: `http://localhost:5173`
- Vite automatically proxies `/api/*` requests to `http://localhost:3001`.

### 3. Production Build
```bash
npm run build
npm run preview
```

If deploying separately from the backend, set `VITE_API_URL` to your deployed backend URL (e.g. `https://your-api.onrender.com`) before running `npm run build`.

### 4. Regenerate OpenAPI Client (Hey API)
Whenever backend DTOs or endpoints change:
```bash
npm run openapi:export --workspace=backend
npm run codegen
```
This updates the typed SDK in `src/api/generated/`.

## FilmVerse + PixVerse CLI (Windows)

### 1) Install prerequisites

- Install Node.js 20+ (required by PixVerse CLI).
- Ensure `npm` is available in PowerShell.

### 2) Install PixVerse CLI

From any terminal:

```bash
npm install -g pixverse
pixverse --version
```

PixVerse CLI requires an active PixVerse subscription/credits.

### 3) Authenticate (OAuth login)

Run:

```bash
pixverse auth login
pixverse auth status --json
```

The CLI stores the token locally (not in this repo). Do not commit tokens.

### 4) Start FilmVerse local generation service

In this project folder:

```bash
cd filmverse-service
npm run start
```

Verify:

- `http://localhost:5174/`
- `http://localhost:5174/health`

### 5) Use from the web app

Open the FilmVerse page (Laragon URL). Use the in-app generator panel to create 1–15s clips and attach them as node segments.

### Optional: PixVerse Skills (for AI agents)

PixVerse Skills are not required to run FilmVerse, but useful if you want an AI agent to reliably compose PixVerse CLI commands.

- Repo: https://github.com/PixVerseAI/skills

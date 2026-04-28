# Automated Resume Selection System

This project is a runnable Node.js + Express app for ranking resumes against a job description. It uses TF-IDF vectorization and cosine similarity, then returns the top matches without exposing raw scores.

## Run

```bash
npm start
```

The app serves the web UI and API at:

```text
http://localhost:3001
```

## Development

```bash
npm run dev
```

## Project Layout

```text
files/server.js              Express API and NLP pipeline
files/public/index.html      Browser UI
files/firebase-server.js     Optional Firebase-backed server
files/FIREBASE_SETUP.md      Firebase setup notes
demo_project/                Earlier standalone copy
```

## API

- `GET /api/health` checks the server.
- `GET /api/session` creates a JWT session token.
- `POST /api/analyze` accepts a job description and up to 10 PDF/TXT resumes.

The default `npm start` uses the local Express/JWT server because it runs without Firebase credentials. Use `npm run start:firebase` only after adding Firebase service account configuration.

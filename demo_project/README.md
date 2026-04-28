# 🎯 Automated Resume Selection System (ARSS)

A production-grade NLP-powered resume screening tool that uses **TF-IDF vectorization** and **cosine similarity** to surface the top 3 most relevant candidates for any job description — without displaying raw scores.

---

## ⚡ Quick Start

```bash
# 1. Install dependencies
cd resume-selector
npm install

# 2. Set up environment
cp .env.example .env
# Edit .env with your JWT secret

# 3. Run the server
npm start
# → http://localhost:3001

# For development with auto-reload:
npm run dev
```

---

## 🏗 Architecture

```
resume-selector/
├── server.js          # Express backend — NLP pipeline, JWT, security
├── package.json       # Dependencies
├── .env.example       # Environment template
└── public/
    └── index.html     # React 18 frontend (CDN — no build step needed)
```

---

## 🧠 NLP Pipeline

```
Job Description (text/PDF)
        │
        ▼
  Text Extraction (pdf-parse / raw text)
        │
        ▼
  Preprocessing
  ┌─────────────────────────────────────┐
  │ lowercase → remove special chars    │
  │ → tokenize → remove stopwords       │
  │ → Porter Stemming                   │
  └─────────────────────────────────────┘
        │
        ▼
  TF-IDF Vectorization
  (corpus = JD + all resumes)
        │
        ▼
  Cosine Similarity (JD vs each resume)
        │
        ▼
  Sort descending → Top 3 selected
        │
        ▼
  Results returned (no scores exposed)
```

---

## 🔒 Security Stack

| Layer         | Technology            | Purpose                              |
|---------------|-----------------------|--------------------------------------|
| HTTP Headers  | `helmet`              | XSS, clickjacking, MIME protection   |
| Rate Limiting | `express-rate-limit`  | 100 req/15min global; 20 for uploads |
| Auth Tokens   | `jsonwebtoken (JWT)`  | Stateless session tokens (1hr TTL)   |
| Password Hash | `bcryptjs`            | Ready for auth extension             |
| CORS          | `cors`                | Whitelisted origins only             |
| File Guard    | `multer`              | PDF/TXT only · 5MB · 10 files max    |

---

## 🎨 Frontend Stack

| Technology       | Version | Usage                      |
|------------------|---------|----------------------------|
| React            | 18      | UI components, state mgmt  |
| Tailwind CSS     | CDN     | Utility-first styling      |
| Lucide Icons     | Latest  | Consistent iconography     |
| JetBrains Mono   | Google  | Code/mono typography       |
| Syne             | Google  | Display/heading font       |

---

## 📡 API Reference

### `GET /api/health`
Returns service status.

### `GET /api/session`
Issues a JWT session token.
```json
{ "token": "eyJ...", "sessionId": "uuid-v4" }
```

### `POST /api/analyze`
**Headers:** `Authorization: Bearer <token>` (optional)  
**Body:** `multipart/form-data`

| Field           | Type    | Description                     |
|-----------------|---------|---------------------------------|
| `jobDescription`| string  | Job description text            |
| `jobDescFile`   | file    | OR upload a PDF/TXT JD file     |
| `resumes`       | files[] | 1–10 resume files (PDF or TXT)  |

**Response:**
```json
{
  "success": true,
  "totalProcessed": 7,
  "results": [
    { "rank": 1, "name": "Alice_Johnson_Resume", "preview": "Experienced software engineer…" },
    { "rank": 2, "name": "Bob_Smith_CV", "preview": "5+ years Python development…" },
    { "rank": 3, "name": "Carol_White_Resume", "preview": "Full-stack developer with…" }
  ],
  "warning": null
}
```

---

## 🚀 Production Deployment

```bash
# Set NODE_ENV and strong JWT secret
NODE_ENV=production
JWT_SECRET=<random-64-char-string>

# Use PM2 for process management
npm install -g pm2
pm2 start server.js --name arss
pm2 save
```

For HTTPS, place the app behind **nginx** or use **Caddy** as a reverse proxy.

---

## 📦 Dependencies

```
express          — Web framework
multer           — Multipart file upload handling
natural          — NLP: TF-IDF, stemming, tokenization
pdf-parse        — PDF text extraction
jsonwebtoken     — JWT session tokens
bcryptjs         — Password hashing (auth-ready)
helmet           — Security HTTP headers
cors             — Cross-origin resource sharing
express-rate-limit — API rate limiting
uuid             — Session ID generation
```

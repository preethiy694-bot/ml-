/**
 * Resume Selection System - Firebase Backend
 * Stack: Node.js + Express + Firebase + NLP (natural)
 */

const express = require("express");
const multer = require("multer");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { v4: uuidv4 } = require("uuid");
const natural = require("natural");
const pdfParse = require("pdf-parse");
const { db, storage, auth } = require("./firebase-config");

// ─── App Init ──────────────────────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 3001;

// ─── Security Middleware ────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "cdn.tailwindcss.com", "unpkg.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "fonts.googleapis.com", "cdn.tailwindcss.com"],
        fontSrc: ["'self'", "fonts.gstatic.com"],
        imgSrc: ["'self'", "data:"],
      },
    },
  })
);

app.use(cors());

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Static files
app.use(express.static(path.join(__dirname, "public")));

// ─── Multer Config (Memory Storage) ────────────────────────────────────────
const storage_multer = multer.memoryStorage();
const upload = multer({
  storage: storage_multer,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if ([".pdf", ".txt"].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${ext}`));
    }
  },
});

// ─── NLP Utilities ──────────────────────────────────────────────────────────
const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

const STOPWORDS = new Set([
  "a","about","above","after","again","against","all","am","an","and","any","are",
  "as","at","be","because","been","before","being","below","between","both","but",
  "by","can","did","do","does","doing","down","during","each","few","for","from",
  "further","get","got","had","has","have","having","he","her","here","him","his",
  "how","i","if","in","into","is","it","its","itself","just","me","more","most",
  "my","no","nor","not","of","off","on","once","only","or","other","our","out",
  "over","own","same","she","should","so","some","such","than","that","the","their",
  "them","then","there","these","they","this","those","through","to","too","under",
  "until","up","us","very","was","we","were","what","when","where","which","while",
  "who","whom","why","will","with","you","your","yours","yourself","also","would"
]);

function preprocessText(text) {
  if (!text || typeof text !== "string") return "";
  const lower = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const tokens = tokenizer.tokenize(lower) || [];
  const filtered = tokens.filter((t) => t.length > 1 && !STOPWORDS.has(t));
  const stemmed = filtered.map((t) => stemmer.stem(t));
  return stemmed.join(" ");
}

function buildTFIDF(documents) {
  const N = documents.length;
  const termDocFreq = {};

  documents.forEach((doc) => {
    const uniqueTerms = new Set(doc.split(" ").filter(Boolean));
    uniqueTerms.forEach((term) => {
      termDocFreq[term] = (termDocFreq[term] || 0) + 1;
    });
  });

  return documents.map((doc) => {
    const terms = doc.split(" ").filter(Boolean);
    const termCount = {};
    terms.forEach((t) => (termCount[t] = (termCount[t] || 0) + 1));

    const vector = {};
    Object.keys(termCount).forEach((term) => {
      const tf = termCount[term] / terms.length;
      const idf = Math.log((N + 1) / ((termDocFreq[term] || 0) + 1)) + 1;
      vector[term] = tf * idf;
    });
    return vector;
  });
}

function cosineSimilarity(vecA, vecB) {
  const allTerms = new Set([...Object.keys(vecA), ...Object.keys(vecB)]);
  let dot = 0, magA = 0, magB = 0;

  allTerms.forEach((term) => {
    const a = vecA[term] || 0;
    const b = vecB[term] || 0;
    dot += a * b;
    magA += a * a;
    magB += b * b;
  });

  const mag = Math.sqrt(magA) * Math.sqrt(magB);
  return mag === 0 ? 0 : dot / mag;
}

function extractPreview(text, maxLen = 300) {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length > 10);
  const preview = lines.slice(0, 5).join(" ");
  return preview.length > maxLen ? preview.substring(0, maxLen) + "…" : preview;
}

async function extractText(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".txt") {
    return file.buffer.toString("utf-8");
  } else if (ext === ".pdf") {
    try {
      const data = await pdfParse(file.buffer);
      return data.text || "";
    } catch (err) {
      console.error(`PDF parse error: ${err.message}`);
      return "";
    }
  }
  return "";
}

// ─── Firebase Auth Middleware ──────────────────────────────────────────────
async function verifyFirebaseToken(req, res, next) {
  const token = req.headers.authorization?.split("Bearer ")[1];
  if (!token) {
    return res.status(401).json({ error: "No auth token provided" });
  }

  try {
    const decodedToken = await auth.verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// ─── Routes ────────────────────────────────────────────────────────────────

// Health check
app.get("/api/health", (req, res) => {
  res.json({ 
    status: "ok", 
    service: "Resume Selection System (Firebase)", 
    version: "2.0.0" 
  });
});

// Firebase Auth - Get Session Token
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    // In production, use Firebase Auth REST API
    // For now, create an anonymous token
    const customToken = await auth.createCustomToken(uuidv4());
    res.json({ token: customToken });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Main Analysis Endpoint
app.post(
  "/api/analyze",
  upload.fields([
    { name: "resumes", maxCount: 10 },
    { name: "jobDescFile", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      console.log("📊 Analyze endpoint called");

      // Extract Job Description
      let jobDescText = "";
      if (req.files?.jobDescFile?.[0]) {
        jobDescText = await extractText(req.files.jobDescFile[0]);
      } else if (req.body?.jobDescription) {
        jobDescText = req.body.jobDescription;
      }

      if (!jobDescText || jobDescText.trim().length < 20) {
        return res.status(400).json({ error: "Job description too short" });
      }

      // Validate Resumes
      const resumeFiles = req.files?.resumes || [];
      if (resumeFiles.length === 0) {
        return res.status(400).json({ error: "No resumes uploaded" });
      }

      // Extract Resume Texts
      const resumeData = await Promise.all(
        resumeFiles.map(async (file) => {
          const rawText = await extractText(file);
          return {
            name: file.originalname.replace(/\.[^.]+$/, ""),
            rawText,
            preview: extractPreview(rawText),
          };
        })
      );

      const validResumes = resumeData.filter((r) => r.rawText.trim().length > 30);
      if (validResumes.length === 0) {
        return res.status(400).json({ error: "Could not extract text from files" });
      }

      // NLP Pipeline
      const processedJD = preprocessText(jobDescText);
      const processedResumes = validResumes.map((r) => preprocessText(r.rawText));
      const corpus = [processedJD, ...processedResumes];
      const tfidfVectors = buildTFIDF(corpus);

      const jdVector = tfidfVectors[0];
      const resumeVectors = tfidfVectors.slice(1);

      // Score Resumes
      const scored = validResumes.map((resume, i) => ({
        name: resume.name,
        preview: resume.preview,
        similarity: cosineSimilarity(jdVector, resumeVectors[i]),
      }));

      scored.sort((a, b) => b.similarity - a.similarity);
      const top3 = scored.slice(0, 3);

      const results = top3.map((r, idx) => ({
        rank: idx + 1,
        name: r.name,
        preview: r.preview,
      }));

      // Save to Firestore (optional)
      const sessionId = uuidv4();
      await db.collection("analyses").doc(sessionId).set({
        createdAt: new Date(),
        resumeCount: validResumes.length,
        results: results,
        timestamp: admin.firestore.FieldValue.serverTimestamp()
      });

      console.log(`✅ Analysis complete - saved to Firestore: ${sessionId}`);

      res.json({
        success: true,
        sessionId: sessionId,
        totalProcessed: validResumes.length,
        results: results,
      });
    } catch (err) {
      console.error("Analysis error:", err);
      res.status(500).json({ error: "Analysis failed" });
    }
  }
);

// Get Analysis Results from Firestore
app.get("/api/analysis/:sessionId", async (req, res) => {
  try {
    const doc = await db.collection("analyses").doc(req.params.sessionId).get();
    if (!doc.exists) {
      return res.status(404).json({ error: "Analysis not found" });
    }
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Error Handler
app.use((err, req, res, _next) => {
  console.error("Error:", err);
  res.status(500).json({ error: err.message || "Server error" });
});

// Fallback to React Frontend
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Start Server
app.listen(PORT, () => {
  console.log(`\n✅ Firebase Resume Selection System running at http://localhost:${PORT}`);
  console.log(`   Firebase Project: ml-resume-selection`);
  console.log(`   Database: Firestore`);
  console.log(`   Storage: Firebase Storage\n`);
});

module.exports = app;

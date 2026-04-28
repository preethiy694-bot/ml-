/**
 * Automated Resume Selection System - Backend
 * Stack: Node.js + Express + natural (TF-IDF) + pdf-parse
 * Security: JWT, bcryptjs, helmet, rate-limiting, CORS
 */

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const natural = require("natural");
const pdfParse = require("pdf-parse");

// ─── App Init ──────────────────────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || "resume-selector-jwt-secret-2024";

// ─── Security Middleware ────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "cdn.tailwindcss.com", "unpkg.com", "cdnjs.cloudflare.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "fonts.googleapis.com", "cdn.tailwindcss.com"],
        fontSrc: ["'self'", "fonts.gstatic.com"],
        imgSrc: ["'self'", "data:"],
      },
    },
  })
);

app.use(
  cors({
    origin: ["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3001"],
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

// Rate Limiting — 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});
app.use(limiter);

// Strict limit for upload route
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: "Upload limit reached. Try again in 15 minutes." },
});

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// ─── Static Files ───────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, "public")));

// ─── Multer Config (Memory Storage — no disk writes) ────────────────────────
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 }, // 5MB per file, max 10 files
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".txt"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${ext}. Only PDF and TXT are accepted.`));
    }
  },
});

// ─── JWT Utility ────────────────────────────────────────────────────────────
function generateSessionToken(sessionId) {
  return jwt.sign({ sessionId, role: "recruiter", iat: Date.now() }, JWT_SECRET, {
    expiresIn: "1h",
  });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

// ─── NLP Utilities ──────────────────────────────────────────────────────────
const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

// Extended stopwords list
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
  "who","whom","why","will","with","you","your","yours","yourself","also","would",
  "could","may","might","shall","been","do","does","has","have","had","is","are",
  "was","were","be","being","been","etc","eg","ie","via","per","vs","re","s","t",
]);

/**
 * Preprocess text: lowercase → tokenize → remove stopwords → stem
 */
function preprocessText(text) {
  if (!text || typeof text !== "string") return "";
  const lower = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const tokens = tokenizer.tokenize(lower) || [];
  const filtered = tokens.filter((t) => t.length > 1 && !STOPWORDS.has(t));
  const stemmed = filtered.map((t) => stemmer.stem(t));
  return stemmed.join(" ");
}

/**
 * Build TF-IDF vocabulary from a corpus of documents
 */
function buildTFIDF(documents) {
  const N = documents.length;
  const termDocFreq = {};

  // Count document frequencies
  documents.forEach((doc) => {
    const uniqueTerms = new Set(doc.split(" ").filter(Boolean));
    uniqueTerms.forEach((term) => {
      termDocFreq[term] = (termDocFreq[term] || 0) + 1;
    });
  });

  // Compute TF-IDF vectors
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

/**
 * Cosine similarity between two TF-IDF vectors
 */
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

/**
 * Extract a preview (first 200 non-empty chars of meaningful content)
 */
function extractPreview(rawText, maxLen = 300) {
  const lines = rawText
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 10);
  const preview = lines.slice(0, 5).join(" ");
  return preview.length > maxLen ? preview.substring(0, maxLen) + "…" : preview;
}

// ─── Text Extraction ─────────────────────────────────────────────────────────
async function extractText(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".txt") {
    return file.buffer.toString("utf-8");
  } else if (ext === ".pdf") {
    try {
      const data = await pdfParse(file.buffer);
      return data.text || "";
    } catch (err) {
      console.error(`PDF parse error for ${file.originalname}:`, err.message);
      return "";
    }
  }
  return "";
}

// ─── Routes ──────────────────────────────────────────────────────────────────

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "Automated Resume Selection System", version: "1.0.0" });
});

// Session init — issues a JWT for the session
app.get("/api/session", (req, res) => {
  const sessionId = uuidv4();
  const token = generateSessionToken(sessionId);
  res.json({ token, sessionId });
});

/**
 * POST /api/analyze
 * Accepts: jobDescription (text or file) + resumes (up to 10 PDF/TXT)
 * Returns: Top 3 matching resumes (no scores)
 */
app.post(
  "/api/analyze",
  uploadLimiter,
  upload.fields([
    { name: "resumes", maxCount: 10 },
    { name: "jobDescFile", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      console.log("\n📊 Analyze endpoint called");
      console.log("Headers:", req.headers);
      console.log("Body keys:", Object.keys(req.body));
      console.log("Files:", req.files ? Object.keys(req.files) : "none");
      
      // ── Verify JWT if provided ──────────────────────────────────────────
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7);
        const decoded = verifyToken(token);
        if (!decoded) {
          return res.status(401).json({ error: "Invalid or expired session token." });
        }
      }

      // ── Extract Job Description ─────────────────────────────────────────
      let jobDescText = "";

      if (req.files?.jobDescFile?.[0]) {
        jobDescText = await extractText(req.files.jobDescFile[0]);
      } else if (req.body?.jobDescription) {
        jobDescText = req.body.jobDescription;
      }

      console.log(`Job description length: ${jobDescText.length}`);

      if (!jobDescText || jobDescText.trim().length < 20) {
        return res.status(400).json({ error: "Job description is too short or missing." });
      }

      // ── Validate Resume Uploads ─────────────────────────────────────────
      const resumeFiles = req.files?.resumes || [];

      console.log(`Resume files count: ${resumeFiles.length}`);

      if (resumeFiles.length === 0) {
        return res.status(400).json({ error: "Please upload at least one resume." });
      }

      // ── Extract Resume Texts ────────────────────────────────────────────
      const resumeData = await Promise.all(
        resumeFiles.map(async (file) => {
          const rawText = await extractText(file);
          return {
            name: file.originalname.replace(/\.[^.]+$/, ""), // strip extension
            rawText,
            preview: extractPreview(rawText),
          };
        })
      );

      console.log(`Extracted ${resumeData.length} resumes`);
      resumeData.forEach((r, i) => {
        console.log(`  Resume ${i + 1}: ${r.name} (${r.rawText.length} chars)`);
      });

      // Filter out unreadable files
      const validResumes = resumeData.filter((r) => r.rawText.trim().length > 30);

      console.log(`Valid resumes: ${validResumes.length}`);

      if (validResumes.length === 0) {
        return res.status(400).json({ error: "Could not extract text from any uploaded file." });
      }

      // ── NLP Pipeline ───────────────────────────────────────────────────
      const processedJD = preprocessText(jobDescText);
      const processedResumes = validResumes.map((r) => preprocessText(r.rawText));

      console.log(`Preprocessed JD: ${processedJD.split(' ').length} terms`);
      console.log(`Preprocessed resumes: [${processedResumes.map(r => r.split(' ').length).join(', ')}] terms`);

      // Combine JD + resumes into one corpus for TF-IDF
      const corpus = [processedJD, ...processedResumes];
      const tfidfVectors = buildTFIDF(corpus);

      console.log(`TF-IDF vectors built: ${tfidfVectors.length} documents`);

      const jdVector = tfidfVectors[0];
      const resumeVectors = tfidfVectors.slice(1);

      // Compute cosine similarity for each resume vs JD
      const scored = validResumes.map((resume, i) => ({
        name: resume.name,
        preview: resume.preview,
        similarity: cosineSimilarity(jdVector, resumeVectors[i]),
      }));

      console.log("Scored resumes:", scored);

      // Sort descending by similarity
      scored.sort((a, b) => b.similarity - a.similarity);

      // Select top 3
      const top3 = scored.slice(0, 3);

      console.log("Top 3 scored resumes:", top3);

      // Strip scores before sending to frontend
      const results = top3.map((r, idx) => ({
        rank: idx + 1,
        name: r.name,
        preview: r.preview,
      }));

      console.log("Final results to send:", results);
      console.log("Response:", { success: true, totalProcessed: validResumes.length, results, warning: null });

      const warning =
        resumeFiles.length < 3
          ? `Only ${resumeFiles.length} resume(s) uploaded. Upload more for better comparison.`
          : null;

      return res.json({
        success: true,
        totalProcessed: validResumes.length,
        results,
        warning,
      });
    } catch (err) {
      console.error("❌ Analysis error:", err.message);
      console.error("Error stack:", err.stack);
      return res.status(500).json({ 
        success: false,
        error: "Internal server error during analysis.",
        details: process.env.NODE_ENV === "development" ? err.message : undefined
      });
    }
  }
);

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error("🔴 Error Handler:", err.message);
  
  // Always set JSON content type
  res.setHeader("Content-Type", "application/json");
  
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({ success: false, error: "Maximum 10 resumes allowed." });
    }
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ success: false, error: "File too large. Max 5MB per file." });
    }
    return res.status(400).json({ success: false, error: err.message });
  }
  if (err.message?.includes("File type not allowed")) {
    return res.status(400).json({ success: false, error: err.message });
  }
  console.error("Unhandled error:", err.message);
  res.status(500).json({ success: false, error: "Internal server error.", details: process.env.NODE_ENV === "development" ? err.message : undefined });
});

// ─── 404 & Frontend Fallback ───────────────────────────────────────────────────
app.use((req, res) => {
  // API routes that don't exist
  if (req.path.startsWith("/api/")) {
    res.setHeader("Content-Type", "application/json");
    return res.status(404).json({ success: false, error: "API endpoint not found." });
  }
  
  // Serve index.html for all other routes (SPA fallback)
  res.setHeader("Content-Type", "text/html");
  res.sendFile(path.join(__dirname, "public", "index.html"), (err) => {
    if (err) {
      console.error("Error serving index.html:", err.message);
      res.setHeader("Content-Type", "application/json");
      res.status(500).json({ success: false, error: "Failed to load page." });
    }
  });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n✅ Resume Selection System running at http://localhost:${PORT}`);
    console.log(`   API Health: http://localhost:${PORT}/api/health\n`);
  });
}

module.exports = app;

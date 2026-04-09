# 🔥 Firebase Integration Guide - Resume Selection System

## ✅ What's New in v2.0

### Backend Changes
- ✅ Integrated **Firebase Admin SDK**
- ✅ Replaced JWT with **Firebase Authentication**
- ✅ Store analysis results in **Firestore**
- ✅ Files can be uploaded to **Firebase Storage**
- ✅ Serverless-ready architecture

### Architecture
```
Frontend (React 18)
    ↓
Express Server (firebase-server.js)
    ├── NLP Analysis (TF-IDF)
    ├── Firebase Auth
    ├── Firestore (Store results)
    └── Firebase Storage (Optional)
```

## 🚀 Setup Steps

### Step 1: Download Firebase Service Account Key
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select Project: `ml-resume-selection`
3. Go to **Project Settings** → **Service Accounts**
4. Click **Generate New Private Key**
5. Save as `serviceAccountKey.json` in the project root

### Step 2: Set Environment Variables
Create a `.env` file in the project root:
```env
GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
FIREBASE_PROJECT_ID=ml-resume-selection
FIREBASE_STORAGE_BUCKET=ml-resume-selection.firebasestorage.app
```

### Step 3: Start the Firebase Server
```bash
cd files
npm install
npm start
```

The server will show:
```
✅ Firebase Resume Selection System running at http://localhost:3001
   Firebase Project: ml-resume-selection
   Database: Firestore
   Storage: Firebase Storage
```

## 📝 API Endpoints

### Health Check
```
GET /api/health
Response: { status: "ok", service: "...", version: "2.0.0" }
```

### Authentication
```
POST /api/auth/login
Body: { email, password }
Response: { token: "firebase-custom-token" }
```

### Resume Analysis
```
POST /api/analyze
Headers: 
  - Content-Type: multipart/form-data
  - Authorization: Bearer {firebaseToken} (optional)

Form Data:
  - jobDescription: "..." OR jobDescFile: <PDF/TXT>
  - resumes: [<PDF/TXT>, <PDF/TXT>, ...]

Response:
{
  "success": true,
  "sessionId": "uuid",
  "totalProcessed": 5,
  "results": [
    {
      "rank": 1,
      "name": "resume1.pdf",
      "preview": "..."
    },
    ...
  ]
}
```

### Get Analysis Results
```
GET /api/analysis/{sessionId}
Response: Analysis data stored in Firestore
```

## 🔐 Firebase Security

### Firestore Rules
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /analyses/{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

### Firebase Storage Rules
```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /resumes/{allPaths=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

## 📊 Data Structure (Firestore)

### Collection: `analyses`
```json
{
  "sessionId": "uuid",
  "createdAt": "2026-04-08T12:00:00Z",
  "resumeCount": 5,
  "results": [
    {
      "rank": 1,
      "name": "rohith.s-resume",
      "preview": "..."
    }
  ],
  "timestamp": "2026-04-08T12:00:00Z"
}
```

## 🌐 Frontend Integration

### 1. Add Firebase to index.html
```html
<script src="https://www.gstatic.com/firebasejs/10.5.0/firebase-app.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.5.0/firebase-auth.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.5.0/firebase-firestore.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.5.0/firebase-storage.js"></script>
<script src="firebase-init.js"></script>
```

### 2. Initialize Firebase (in React App)
```javascript
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const app = initializeApp(window.firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// Sign in anonymously
signInAnonymously(auth)
  .then((result) => {
    const token = await result.user.getIdToken();
    // Use token for API calls
  });
```

### 3. Make API Calls with Firebase Token
```javascript
const response = await fetch("/api/analyze", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
  },
  body: formData,
});

const data = await response.json();
// Save to Firestore if needed
```

## 🔄 Migration from v1 → v2

### What Changed
| Feature | v1 (Express) | v2 (Firebase) |
|---------|--------------|---------------|
| Auth | JWT | Firebase Auth |
| Database | Memory | Firestore |
| Storage | Memory | Firebase Storage |
| Hosting | Manual | Firebase Hosting ready |
| Scalability | Limited | Auto-scaling |

### Files
- **Old:** `server.js` → **New:** `firebase-server.js`
- **New:** `firebase-config.js` (Firebase initialization)
- **Updated:** `public/firebase-init.js` (Frontend config)

## 🚢 Deploy to Firebase

### Option 1: Firebase Hosting + Functions
```bash
npm install -g firebase-tools
firebase login
firebase init hosting
firebase deploy
```

### Option 2: Deploy as Cloud Function
1. Update `firebase-server.js` to export as function
2. Deploy via Firebase Console

## 📚 Useful Links
- [Firebase Console](https://console.firebase.google.com/)
- [Firebase Admin SDK Docs](https://firebase.google.com/docs/database/admin/start)
- [Firestore Documentation](https://firebase.google.com/docs/firestore)
- [Firebase Storage](https://firebase.google.com/docs/storage)

## 🆘 Troubleshooting

### "Cannot find serviceAccountKey.json"
- Ensure file is in project root
- Check `GOOGLE_APPLICATION_CREDENTIALS` env var

### Firebase connection error
- Verify Firebase project ID matches
- Check internet connection
- Verify firebaseConfig matches your project

### Firestore permission denied
- Update Firestore security rules
- Ensure user is authenticated
- Check Firebase Console rules

## ✨ Next Steps
1. ✅ Download service account key
2. ✅ Create `.env` file
3. ✅ Run `npm start`
4. ✅ Test the API
5. ✅ Deploy to Firebase Hosting

---

**Need Help?** Check the Firebase Console or documentation links above.

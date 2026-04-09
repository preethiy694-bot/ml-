/**
 * Firebase Configuration
 * Initialize Firebase app and services
 */

const admin = require("firebase-admin");
const path = require("path");

// Initialize Firebase Admin SDK
// Note: In production, use environment variables or service account key
admin.initializeApp({
  projectId: "ml-resume-selection",
  storageBucket: "ml-resume-selection.firebasestorage.app",
  databaseURL: "https://ml-resume-selection.firebaseio.com"
});

// Get references to Firebase services
const db = admin.firestore();
const storage = admin.storage();
const auth = admin.auth();

module.exports = {
  db,
  storage,
  auth,
  admin
};

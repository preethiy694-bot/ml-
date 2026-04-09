/**
 * Firebase Frontend Configuration
 * Add this to your HTML before the React app
 */

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCb6Q_mAPU-NUFHuY1VWiZ5c7pXWX06lNU",
  authDomain: "ml-resume-selection.firebaseapp.com",
  projectId: "ml-resume-selection",
  storageBucket: "ml-resume-selection.firebasestorage.app",
  messagingSenderId: "1031715348032",
  appId: "1:1031715348032:web:32ac26f495ba9f7f5889a5",
  measurementId: "G-CZ24TQ0TWV"
};

// Initialize Firebase (called from index.html)
window.firebaseConfig = firebaseConfig;

#!/usr/bin/env node
/**
 * Firebase Setup Helper Script
 * Run: node setup-firebase.js
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(question) {
  return new Promise(resolve => {
    rl.question(question, resolve);
  });
}

async function setupFirebase() {
  console.log('\n🔥 Firebase Setup Helper\n');
  console.log('This script will help you set up Firebase for the Resume Selection System.\n');

  // Check for service account key
  const serviceAccountPath = path.join(__dirname, 'serviceAccountKey.json');
  
  if (!fs.existsSync(serviceAccountPath)) {
    console.log('⚠️  serviceAccountKey.json not found!\n');
    console.log('Steps to get your Firebase service account key:');
    console.log('1. Go to https://console.firebase.google.com/');
    console.log('2. Select project: "ml-resume-selection"');
    console.log('3. Go to Project Settings → Service Accounts');
    console.log('4. Click "Generate New Private Key"');
    console.log('5. Save the JSON file as "serviceAccountKey.json" in this directory\n');
    
    const proceed = await ask('Have you placed serviceAccountKey.json? (yes/no): ');
    if (proceed.toLowerCase() !== 'yes') {
      console.log('❌ Setup cancelled. Please add serviceAccountKey.json first.\n');
      rl.close();
      process.exit(1);
    }
  } else {
    console.log('✅ serviceAccountKey.json found!\n');
  }

  // Create .env file
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    console.log('Creating .env file...\n');
    const envContent = `# Firebase Configuration
GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
FIREBASE_PROJECT_ID=ml-resume-selection
FIREBASE_STORAGE_BUCKET=ml-resume-selection.firebasestorage.app
NODE_ENV=development
PORT=3001
`;
    fs.writeFileSync(envPath, envContent);
    console.log('✅ .env file created!\n');
  } else {
    console.log('✅ .env file already exists\n');
  }

  // Test Firebase connection
  console.log('Testing Firebase connection...\n');
  try {
    const admin = require('firebase-admin');
    const serviceAccount = require('./serviceAccountKey.json');
    
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: 'ml-resume-selection',
    });

    console.log('✅ Firebase Admin SDK initialized successfully!');
    console.log('✅ Connected to project: ml-resume-selection\n');
  } catch (err) {
    console.log('❌ Firebase connection failed:', err.message, '\n');
  }

  console.log('🎉 Setup complete!\n');
  console.log('To start the server, run:');
  console.log('  npm start\n');
  
  rl.close();
}

setupFirebase();

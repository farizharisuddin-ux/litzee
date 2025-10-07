// src/lib/db.ts
import admin from 'firebase-admin';
import type { Auth } from 'firebase-admin/auth';
import type { Database } from 'firebase-admin/database';

// --- KONFIGURASI ---
// Nama unik untuk instance aplikasi kita. Ini mencegah konflik dengan
// inisialisasi default yang mungkin dilakukan oleh Firebase Frameworks.
const MY_NAMED_APP = 'MyCoreAppInstance';
const LOG_PREFIX = `[FirebaseAdmin:${MY_NAMED_APP}]`;

// --- SINGLETON INSTANCES ---
// Objek ini akan diekspor dan hanya akan diinisialisasi sekali.
const services = initializeFirebaseAdmin();
const adminApp = services.app;
const adminAuth = services.auth;
const adminDb = services.database;

/**
 * Fungsi utama untuk menginisialisasi Firebase Admin SDK atau mendapatkan instance yang sudah ada.
 * Didesain untuk hanya berjalan sekali saat modul ini pertama kali diimpor.
 */
function initializeFirebaseAdmin() {
  // Cek apakah aplikasi bernama kita sudah ada untuk mencegah inisialisasi ganda.
  const existingApp = admin.apps.find(app => app?.name === MY_NAMED_APP);
  if (existingApp) {
    console.log(`${LOG_PREFIX} Menggunakan instance aplikasi yang sudah ada.`);
    const app = existingApp;
    const auth = getFirebaseAuthInstance(app);
    const database = getFirebaseDbInstance(app);
    return { app, auth, database };
  }

  // Jika belum ada, lakukan inisialisasi baru.
  console.log(`${LOG_PREFIX} Belum ada instance. Melakukan inisialisasi baru...`);

  // 1. Dapatkan URL Database (Kritis)
  const databaseURL = process.env.FIREBASE_DATABASE_URL || process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  if (!databaseURL) {
    const errorMessage = `${LOG_PREFIX} FATAL ERROR: Database URL tidak ditemukan. Pastikan FIREBASE_DATABASE_URL atau NEXT_PUBLIC_FIREBASE_DATABASE_URL di-set di lingkungan server.`;
    console.error(errorMessage);
    throw new Error(errorMessage);
  }
  console.log(`${LOG_PREFIX} Menggunakan Database URL: ${databaseURL}`);

  // 2. Dapatkan Kredensial
  const credential = getAdminCredential();

  // 3. Inisialisasi Aplikasi Bernama
  try {
    const app = admin.initializeApp({
      credential,
      databaseURL,
    }, MY_NAMED_APP); // <- Inisialisasi dengan NAMA UNIK

    console.log(`${LOG_PREFIX} Inisialisasi aplikasi baru berhasil.`);
    const auth = getFirebaseAuthInstance(app);
    const database = getFirebaseDbInstance(app);
    return { app, auth, database };

  } catch (initError: any) {
    const errorMessage = `${LOG_PREFIX} FATAL ERROR: Gagal menginisialisasi Firebase Admin App. Error: ${initError.message}`;
    console.error(errorMessage, initError);
    throw new Error(errorMessage);
  }
}

/**
 * Menentukan kredensial yang akan digunakan berdasarkan lingkungan.
 */
function getAdminCredential(): admin.credential.Credential {
  // Untuk pengembangan lokal, kita bisa menggunakan file JSON yang diset sebagai string di env var.
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY_JSON) {
    console.log(`${LOG_PREFIX} Menggunakan kredensial dari environment variable FIREBASE_SERVICE_ACCOUNT_KEY_JSON (untuk pengembangan lokal).`);
    try {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY_JSON);
      return admin.credential.cert(serviceAccount);
    } catch (e: any) {
      const errorMessage = `${LOG_PREFIX} FATAL ERROR: Gagal mem-parsing FIREBASE_SERVICE_ACCOUNT_KEY_JSON. Pastikan formatnya benar. Error: ${e.message}`;
      console.error(errorMessage);
      throw new Error(errorMessage);
    }
  }

  // Untuk produksi di Google Cloud (Cloud Run, dll.), ADC adalah cara terbaik dan teraman.
  // ADC akan secara otomatis menggunakan GOOGLE_APPLICATION_CREDENTIALS jika di-set, atau
  // metadata server jika berjalan di lingkungan Google Cloud.
  console.log(`${LOG_PREFIX} Menggunakan Application Default Credentials (ADC). Ini adalah metode standar untuk Cloud Run.`);
  return admin.credential.applicationDefault();
}

/**
 * Helper untuk mendapatkan instance Firebase Auth dengan penanganan error.
 */
function getFirebaseAuthInstance(app: admin.app.App): Auth | undefined {
  try {
    return admin.auth(app);
  } catch (e: any) {
    console.error(`${LOG_PREFIX} Gagal mendapatkan instance Auth. Operasi Auth akan gagal. Error: ${e.message}`);
    return undefined;
  }
}

/**
 * Helper untuk mendapatkan instance Realtime Database dengan penanganan error.
 */
function getFirebaseDbInstance(app: admin.app.App): Database | undefined {
  if (!app.options.databaseURL) {
    console.error(`${LOG_PREFIX} Gagal mendapatkan instance Database karena databaseURL tidak ada di opsi aplikasi. Operasi RTDB akan gagal.`);
    return undefined;
  }
  try {
    return admin.database(app);
  } catch (e: any) {
    console.error(`${LOG_PREFIX} Gagal mendapatkan instance Database. Operasi RTDB akan gagal. Error: ${e.message}`);
    return undefined;
  }
}

// --- EKSPOR ---
// Ekspor instance yang sudah diinisialisasi untuk digunakan di seluruh aplikasi.
console.log(`${LOG_PREFIX} Inisialisasi selesai. Mengekspor instance...`);

if (!adminDb) {
  console.error(`${LOG_PREFIX} PERINGATAN KRITIS SAAT EKSPOR: Instance 'adminDb' adalah UNDEFINED. Semua operasi Realtime Database akan gagal.`);
}
if (!adminAuth) {
  console.warn(`${LOG_PREFIX} PERINGATAN SAAT EKSPOR: Instance 'adminAuth' adalah UNDEFINED.`);
}

export { adminAuth, adminDb };
export default adminApp; // Ekspor app jika perlu diakses langsung
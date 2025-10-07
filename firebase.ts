
// src/lib/firebase.ts
import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider, browserLocalPersistence, setPersistence } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getStorage } from 'firebase/storage';
// Analytics is removed for now to isolate other issues, can be re-added later
// import { getAnalytics, type Analytics } from "firebase/analytics";

const LOG_PREFIX = "[Firebase Client Config]";

console.log(`${LOG_PREFIX} Reading environment variables at runtime (in browser or during server-side rendering of client components):`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_API_KEY: ${process.env.NEXT_PUBLIC_FIREBASE_API_KEY ? "SET (value hidden)" : "NOT SET or EMPTY - Auth will fail!"}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: ${process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_PROJECT_ID: ${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: ${process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: ${process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_APP_ID: ${process.env.NEXT_PUBLIC_FIREBASE_APP_ID}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: ${process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_DATABASE_URL: ${process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ? `SET to "${process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL}"` : "NOT SET or EMPTY - Realtime Database operations will FAIL!"}`);
console.log(`${LOG_PREFIX}   - NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY: ${process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY ? "SET (value hidden)" : "NOT SET or EMPTY - App Check will fail!"}`);

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

console.log(`${LOG_PREFIX} Constructed firebaseConfig for initialization:`, {
    ...firebaseConfig,
    apiKey: firebaseConfig.apiKey ? "SET (value hidden for security)" : "NOT SET or EMPTY - Firebase Auth WILL FAIL!",
    databaseURL: firebaseConfig.databaseURL || "NOT SET or EMPTY - Firebase RTDB WILL FAIL!"
});

let app: FirebaseApp;
let appCheckInstance: AppCheck | null = null;
// let analyticsInstance: Analytics | null = null; // Analytics removed for now

if (!firebaseConfig.apiKey) {
  const apiKeyErrorMsg = `${LOG_PREFIX} CRITICAL ERROR: NEXT_PUBLIC_FIREBASE_API_KEY is missing or empty. Firebase client-side services, especially Auth, WILL FAIL. Please set this environment variable.`;
  console.error(apiKeyErrorMsg);
}

if (!firebaseConfig.databaseURL) {
    const dbUrlErrorMsg = `${LOG_PREFIX} CRITICAL ERROR: NEXT_PUBLIC_FIREBASE_DATABASE_URL is missing or empty in firebaseConfig. Firebase Realtime Database WILL FAIL. Please set this environment variable. It should look like: https://your-project-id-default-rtdb.firebaseio.com`;
    console.error(dbUrlErrorMsg);
}

if (!process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY) {
  console.warn(`${LOG_PREFIX} WARNING: NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY is NOT SET. Firebase App Check will likely fail or not initialize correctly, leading to auth errors like 'auth/firebase-app-check-token-is-invalid'.`);
}

if (!getApps().length) {
  try {
    app = initializeApp(firebaseConfig);
    console.log(`${LOG_PREFIX} Firebase app initialized successfully. Project ID: ${app.options.projectId}. Database URL from app options: ${app.options.databaseURL}`);
    
    // Initialize App Check
    if (process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY) {
      try {
        // Ensure this is only run in the browser
        if (typeof window !== 'undefined') {
          (window as any).FIREBASE_APPCHECK_DEBUG_TOKEN = false; // Ensure debug token is not used in production builds
          appCheckInstance = initializeAppCheck(app, {
            provider: new ReCaptchaV3Provider(process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY),
            isTokenAutoRefreshEnabled: true,
          });
          console.log(`${LOG_PREFIX} Firebase App Check initialized successfully with reCAPTCHA v3 provider.`);
        } else {
          console.log(`${LOG_PREFIX} Firebase App Check SKIPPED (server environment).`);
        }
      } catch (appCheckError: any) {
        console.error(`${LOG_PREFIX} ERROR: Firebase App Check initialization failed. Error: ${appCheckError.message}. This will likely cause auth errors. Ensure reCAPTCHA v3 site key is correct and API is enabled.`);
        appCheckInstance = null;
      }
    } else {
      console.warn(`${LOG_PREFIX} Firebase App Check NOT initialized because NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY is missing.`);
    }

  } catch (e: any) {
    console.error(`${LOG_PREFIX} CRITICAL: Firebase app initialization failed. Error: ${e.message}`);
    console.error(`${LOG_PREFIX} Config used during failed initialization:`, { 
        ...firebaseConfig, 
        apiKey: firebaseConfig.apiKey ? "HIDDEN" : "MISSING",
        databaseURL: firebaseConfig.databaseURL || "MISSING"
    });
    // @ts-ignore
    app = undefined; 
  }
} else {
  app = getApp();
  console.log(`${LOG_PREFIX} Using existing Firebase app instance.`);
  if (app && app.options) {
      console.log(`${LOG_PREFIX} Existing app's configured Database URL: ${app.options.databaseURL}`);
      // Attempt to initialize App Check if it wasn't done on first init (e.g. hot reload)
      if (!appCheckInstance && typeof window !== 'undefined' && process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY) {
          try {
            (window as any).FIREBASE_APPCHECK_DEBUG_TOKEN = false;
            appCheckInstance = initializeAppCheck(app, {
                provider: new ReCaptchaV3Provider(process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY),
                isTokenAutoRefreshEnabled: true,
            });
            console.log(`${LOG_PREFIX} Firebase App Check initialized for existing app instance.`);
          } catch (e:any) {
             console.error(`${LOG_PREFIX} Firebase App Check re-initialization for existing app failed: ${e.message}`);
          }
      }
  } else {
      console.warn(`${LOG_PREFIX} Existing app instance or its options are unexpectedly undefined.`);
  }
}

if (!app!) { 
  const initErrorMsg = `${LOG_PREFIX} CRITICAL ERROR: Firebase app object is not initialized (app is undefined). Cannot get Firebase services (Auth, Database, Storage). This usually means initializeApp() failed earlier due to missing/invalid config (API Key or Database URL) or network issues. Check previous logs.`;
  console.error(initErrorMsg);
  throw new Error(initErrorMsg);
}

const authInstance = getAuth(app);
try {
    setPersistence(authInstance, browserLocalPersistence)
      .then(() => {
        console.log(`${LOG_PREFIX} Firebase Auth persistence set to browserLocalPersistence.`);
      })
      .catch((error) => {
        console.warn(`${LOG_PREFIX} Failed to set Firebase Auth persistence:`, error.message);
      });
} catch (e: any) {
    console.warn(`${LOG_PREFIX} Error setting auth persistence (possibly due to SSR):`, e.message);
}

const clientRtdbInstance = getDatabase(app); 
const storageInstance = getStorage(app);
const googleProviderInstance = new GoogleAuthProvider();

// Analytics removed for now
// const initAnalytics = () => {
//   if (app && typeof window !== 'undefined') {
//     if (!analyticsInstance) {
//         try {
//             analyticsInstance = getAnalytics(app);
//             console.log("[Firebase Analytics] Initialized.");
//         } catch (e: any) {
//             console.error("[Firebase Analytics] Failed to initialize:", e.message);
//             analyticsInstance = null;
//         }
//     }
//     return analyticsInstance;
//   }
//   if (!app) {
//       console.warn("[Firebase Analytics] Firebase app not initialized. Analytics disabled.");
//   }
//   return null;
// };

export {
  app,
  authInstance as auth,
  clientRtdbInstance as clientRtdb,
  storageInstance as storage,
  googleProviderInstance as googleProvider,
  appCheckInstance as appCheck, // Export appCheck instance
  // initAnalytics, // Analytics removed for now
};

    
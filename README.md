
# Firebase Studio

This is a NextJS starter in Firebase Studio.

To get started, take a look at src/app/page.tsx.

## Firebase Setup and Environment Variables (CRITICAL FOR DEPLOYMENT)

This project uses Firebase for authentication, Realtime Database, storage, and potentially other services. **Correctly setting up environment variables is absolutely crucial for both local development and successful deployment to Firebase App Hosting.**

**Understanding Environment Variable Types:**

*   **`NEXT_PUBLIC_...` Variables (Client-Side & Build Time):** These are embedded into your client-side JavaScript bundle. They are needed by the Firebase Client SDK (for Auth, client-side RTDB access, etc.). **Crucially, even though they are "public," Firebase App Hosting needs them set in its backend environment during the build process.**
*   **Server-Side Secrets (Backend Only):** These are for the Firebase Admin SDK and other backend services (like Genkit API keys). They should NEVER be exposed in client-side code.
    *   `GOOGLE_APPLICATION_CREDENTIALS`: Path to your service account key file (recommended for deployed environments, used by Firebase Admin SDK).
    *   `FIREBASE_SERVICE_ACCOUNT_KEY_JSON`: Inline JSON string for service account key (alternative for local development, used by Firebase Admin SDK if `GOOGLE_APPLICATION_CREDENTIALS` is not set).
    *   `GOOGLE_GENAI_API_KEY`: For Genkit AI features.
    *   Payment Gateway Keys (if used).

---

**1. Local Development Setup (Using `.env.local`)**

*   Create a file named `.env.local` in the **root directory** of your project.
*   This file is **gitignored** by default and should **NEVER** be committed if it contains secrets.
*   Add all your Firebase configuration and secret keys to this file:

    ```env
    # .env.local (GITIGNORED - FOR LOCAL DEVELOPMENT ONLY)

    # --- Client-Side Firebase SDK Configuration ---
    # Get these from Firebase Console: Project settings > General > Your apps > Web app > Firebase SDK snippet > Config
    NEXT_PUBLIC_FIREBASE_API_KEY="YOUR_API_KEY" # CRITICAL for Auth
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="YOUR_PROJECT_ID.firebaseapp.com"
    NEXT_PUBLIC_FIREBASE_PROJECT_ID="YOUR_PROJECT_ID"
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="YOUR_PROJECT_ID.appspot.com"
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="YOUR_MESSAGING_SENDER_ID"
    NEXT_PUBLIC_FIREBASE_APP_ID="YOUR_APP_ID"
    NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID="YOUR_MEASUREMENT_ID" # Optional

    # --- Shared Firebase Realtime Database URL (Used by Client SDK & Admin SDK) ---
    # CRITICAL for RTDB. MUST be in the format: https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com
    NEXT_PUBLIC_FIREBASE_DATABASE_URL="https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com" 

    # --- Server-Side Firebase Admin SDK Configuration (LOCAL ONLY) ---
    # OPTION 1 (Path to key file - recommended for consistency with deployed setup):
    # Download your service account key JSON file (e.g., my-genkit-key.json) and place it in your project (e.g., at the root).
    # Ensure it's in .gitignore.
    GOOGLE_APPLICATION_CREDENTIALS="./my-genkit-key.json" # Or the actual path to your key file

    # OPTION 2 (Easier, inline JSON - use if Option 1 is problematic locally):
    # CRITICAL: Ensure this is a SINGLE-LINE JSON string. Remove ALL newlines.
    # Get this from Firebase Console: Project settings > Service accounts > Generate new private key
    # The src/lib/db.ts will use this if GOOGLE_APPLICATION_CREDENTIALS (Option 1) is not set.
    # FIREBASE_SERVICE_ACCOUNT_KEY_JSON='{"type": "service_account", "project_id": "your-project-id", ...}'

    # --- Google AI API Key (LOCAL ONLY) ---
    GOOGLE_GENAI_API_KEY="YOUR_GOOGLE_GENERATIVE_AI_API_KEY"

    # --- Payment Gateway Keys (LOCAL ONLY) ---
    # Midtrans
    # MIDTRANS_SERVER_KEY="YOUR_MIDTRANS_SERVER_KEY"
    # MIDTRANS_CLIENT_KEY="YOUR_MIDTRANS_CLIENT_KEY"
    # MIDTRANS_IS_PRODUCTION="false" # or "true"
    # PayPal
    # PAYPAL_CLIENT_ID="YOUR_PAYPAL_CLIENT_ID"
    # PAYPAL_CLIENT_SECRET="YOUR_PAYPAL_CLIENT_SECRET"
    # PAYPAL_ENVIRONMENT="sandbox" # or "live"
    ```
*   **After creating or modifying `.env.local`, you MUST restart your Next.js development server (`npm run dev`) for the changes to take effect.**

---

**2. Firebase App Hosting Deployment Setup (CRITICAL)**

For your deployed application on Firebase App Hosting to work, you **MUST** configure these environment variables. The recommended way to handle the Firebase Admin SDK service account key is using Google Cloud Secret Manager and referencing it via `GOOGLE_APPLICATION_CREDENTIALS`.

*   **Step 1: Store Your Service Account Key in Google Cloud Secret Manager**
    1.  Go to the Google Cloud Console -> Security -> Secret Manager.
    2.  Enable the Secret Manager API if it's not already enabled.
    3.  Click "Create secret".
    4.  Give your secret a name (e.g., `firebase-service-account-key` or `my-genkit-key-secret`). Let's assume you named it `my-genkit-key-secret-id` for this example.
    5.  For the "Secret value", paste the **entire content** of your service account JSON file (e.g., `my-genkit-key.json`).
    6.  Click "Create secret". Note the **Secret ID** (e.g., `my-genkit-key-secret-id`) and your **Project ID**.

*   **Step 2: Grant App Hosting Access to the Secret**
    1.  In the Google Cloud Console, go to IAM & Admin -> IAM.
    2.  Find the principal (service account) used by your Firebase App Hosting backend. This usually looks like `PROJECT_NUMBER-compute@developer.gserviceaccount.com` or a service account specific to App Hosting. You can find this in the App Hosting backend details in the Firebase console.
    3.  Click "Grant Access".
    4.  Add the principal.
    5.  Assign the role **"Secret Manager Secret Accessor"**.
    6.  Set a condition (optional but recommended) to only allow access to the specific secret you created (e.g., `my-genkit-key-secret-id`).

*   **Step 3: Configure `apphosting.yaml`**
    Modify your `apphosting.yaml` file (located at the root of your project, or `/workspace/apphosting.yaml` in your current setup) to:
    1.  Make the secret content available to your application.
    2.  Set the `GOOGLE_APPLICATION_CREDENTIALS` environment variable to the path `/mnt/secrets/genkit-key/my-genkit-key.json` as you requested.

    ```yaml
    # apphosting.yaml (or workspace/apphosting.yaml)
    # ... (other configurations like runConfig, runtime)

    env:
      # This makes the content of your secret (ID: 'my-genkit-key-secret-id')
      # available to your application. App Hosting typically mounts it at /run/secrets/my-genkit-key-secret-id
      # The variable name 'SVC_ACCT_MOUNT_PATH_CONFIG' is arbitrary here and primarily for internal YAML reference.
      - variable: SVC_ACCT_MOUNT_PATH_CONFIG 
        secret: my-genkit-key-secret-id  # <<<--- REPLACE THIS with your actual Secret Manager ID for the key JSON
        availability:
          - RUNTIME

      # GOOGLE_APPLICATION_CREDENTIALS is set to the specific path you requested.
      # You MUST ensure that the content of the secret 'my-genkit-key-secret-id' (referenced above)
      # is actually available at this exact path: /mnt/secrets/genkit-key/my-genkit-key.json at runtime.
      # If you are relying *solely* on App Hosting's default secret mounting via the 'secret:' key above,
      # the file would be at /run/secrets/my-genkit-key-secret-id, NOT this /mnt/... path.
      # This /mnt/... path implies a custom Cloud Run volume mount or similar setup for the secret,
      # or that the path is otherwise made valid by App Hosting.
      - variable: GOOGLE_APPLICATION_CREDENTIALS
        value: "/mnt/secrets/genkit-key/my-genkit-key.json" # Your requested path
        availability:
          - RUNTIME
      
      # Add other necessary environment variables here, which will be set in the App Hosting Console (see Step 4)
      # - variable: NEXT_PUBLIC_FIREBASE_DATABASE_URL
      #   value: "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com" # Example, set in console
      #   availability:
      #     - BUILD
      #     - RUNTIME
      # - variable: GOOGLE_GENAI_API_KEY
      #   secret: your-google-genai-api-key-secret-id # If API key is also in Secret Manager
      #   availability:
      #     - RUNTIME

    # ...
    ```
    **Important Note on the path `/mnt/secrets/genkit-key/my-genkit-key.json`:**
    Firebase App Hosting, by default, mounts secrets referenced in `apphosting.yaml` (like `secret: my-genkit-key-secret-id`) to the path `/run/secrets/my-genkit-key-secret-id`. If you set `GOOGLE_APPLICATION_CREDENTIALS` to `/mnt/secrets/genkit-key/my-genkit-key.json`, you must ensure that the service account key file's content (from the secret `my-genkit-key-secret-id`) is indeed present at that specific `/mnt/...` path during runtime. This might require additional Cloud Run configuration if it's not handled automatically by App Hosting in a way that makes the file appear at your custom `/mnt/...` path. For simplicity, using the default `/run/secrets/YOUR_SECRET_ID` path for `GOOGLE_APPLICATION_CREDENTIALS` is often more straightforward if you are not doing custom Cloud Run volume mounts.

*   **Step 4: Configure Environment Variables in Firebase App Hosting Console**
    You'll still need to set client-side Firebase config and potentially other server-side keys in the Firebase Console.
    *   **Navigate to Firebase Console:** Build > App Hosting > Your Backend Service > Environment variables tab.
    *   **Add the following variables (these are still critical):**
        *   `NEXT_PUBLIC_FIREBASE_API_KEY` (CLIENT-SIDE - CRITICAL FOR AUTH)
        *   `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (CLIENT-SIDE)
        *   `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (CLIENT-SIDE)
        *   `NEXT_PUBLIC_FIREBASE_DATABASE_URL` (CLIENT-SIDE & SERVER-SIDE - CRITICAL FOR RTDB)
            *   **Value:** `https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com`. Ensure correct format.
        *   `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (CLIENT-SIDE)
        *   `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` (CLIENT-SIDE)
        *   `NEXT_PUBLIC_FIREBASE_APP_ID` (CLIENT-SIDE)
        *   `GOOGLE_GENAI_API_KEY` (SERVER-SIDE SECRET - CRITICAL FOR GENKIT)
            *   You can set this directly or manage it via Secret Manager and reference it in `apphosting.yaml`.
        *   Payment Gateway Keys (SERVER-SIDE SECRETS - if applicable)

*   **Save Changes and Redeploy:** After adding/updating these variables in the Firebase App Hosting console and `apphosting.yaml`, save them. Trigger a new deployment (`firebase deploy`) for these changes to take effect.

---

**Troubleshooting Firebase Initialization Errors:**

*   **Client-Side `auth/invalid-api-key`:**
    *   **Local:** Check `NEXT_PUBLIC_FIREBASE_API_KEY` in `.env.local`. Restart dev server.
    *   **Deployment:** Ensure `NEXT_PUBLIC_FIREBASE_API_KEY` is correctly set in your App Hosting backend's environment variables. Redeploy.
*   **Client-Side "Cannot parse Firebase url" for RTDB:**
    *   **Local:** Check `NEXT_PUBLIC_FIREBASE_DATABASE_URL` in `.env.local`. Ensure it's the correct format (e.g., `https://your-project-id-default-rtdb.firebaseio.com`). Restart dev server.
    *   **Deployment:** Ensure `NEXT_PUBLIC_FIREBASE_DATABASE_URL` is correctly set in your App Hosting backend's environment variables with the correct format. Redeploy.
*   **Server-Side Connection Issues / 404 Errors on Deployed App / Admin SDK Failures:**
    *   This usually means the Firebase Admin SDK (`src/lib/db.ts`) failed to initialize.
    *   **Check Cloud Run Logs:**
        1.  In Firebase Console > App Hosting > Your Backend, find the link to "View in Cloud Run".
        2.  Go to the "LOGS" tab for that Cloud Run service.
        3.  Look for logs prefixed with `[Firebase Admin]` from `src/lib/db.ts`. These logs will detail if credentials (`GOOGLE_APPLICATION_CREDENTIALS` or fallback `FIREBASE_SERVICE_ACCOUNT_KEY_JSON`) or the database URL were found and if initialization succeeded or failed.
    *   **Verify App Hosting Setup:**
        *   Ensure `GOOGLE_APPLICATION_CREDENTIALS` is set to `/mnt/secrets/genkit-key/my-genkit-key.json` (or your chosen path) in `apphosting.yaml` (or the Firebase console for the backend service if not using `apphosting.yaml` for this var).
        *   Ensure the secret referenced in `apphosting.yaml` (e.g., `my-genkit-key-secret-id`) exists in Secret Manager and contains the valid service account JSON.
        *   Ensure the App Hosting backend's service account has the "Secret Manager Secret Accessor" role for that secret.
        *   Meticulously check `NEXT_PUBLIC_FIREBASE_DATABASE_URL` in the App Hosting console.

**Node.js Version:**
This project is configured to use Node.js 20. Ensure your local environment and deployment environment (Firebase App Hosting) are compatible. The `apphosting.yaml` specifies `runtime: nodejs20`.

## Running Locally

1.  Install dependencies: `npm install`
2.  Create `.env.local` as described in "Local Development Setup" above.
    **CRITICALLY ENSURE YOU CORRECTLY SET ALL `NEXT_PUBLIC_FIREBASE_...` keys (especially `NEXT_PUBLIC_FIREBASE_API_KEY` and `NEXT_PUBLIC_FIREBASE_DATABASE_URL`), `GOOGLE_APPLICATION_CREDENTIALS` (if using Option 1 locally) OR `FIREBASE_SERVICE_ACCOUNT_KEY_JSON` (if using Option 2 locally), and `GOOGLE_GENAI_API_KEY` in `.env.local`.**
3.  Start the development server: `npm run dev`
    *   Check your terminal for logs from `src/lib/db.ts` (prefixed `[Firebase Admin]`).
    *   Check your browser's console for logs from `src/lib/firebase.ts` (prefixed `[Firebase Client Config]`).
    *   Firebase Emulators will also start if configured. Access the Emulator UI at `http://localhost:4000` (default).

## Deployment to Firebase

This project is configured for Firebase App Hosting.

1.  **Login to Firebase CLI:** `firebase login`
2.  **Select your Firebase Project:** `firebase use YOUR_FIREBASE_PROJECT_ID`
3.  **Build your Next.js App:** `npm run build` (While App Hosting often does its own build, a local build can catch errors earlier).
4.  **Deploy to Firebase:** `firebase deploy`
    **CRITICAL FOR SUCCESSFUL DEPLOYMENT:**
    *   Ensure your root `.env` file (if committed) **DOES NOT** contain secrets.
    *   Ensure your `apphosting.yaml` is correctly configured to use secrets from Secret Manager and that `GOOGLE_APPLICATION_CREDENTIALS` points to the correct path where the key file is mounted (e.g., `/mnt/secrets/genkit-key/my-genkit-key.json`).
    *   Ensure ALL other necessary environment variables (client-side `NEXT_PUBLIC_...`, `GOOGLE_GENAI_API_KEY`) are correctly set in the **Firebase App Hosting console for your backend.**

## Troubleshooting Firebase Authentication Errors (Client-Side)

### Error: `auth/unauthorized-domain`
If you encounter `FirebaseError: Firebase: Error (auth/unauthorized-domain).`, the domain you're using (localhost, preview URL, App Hosting URL) isn't authorized in Firebase Authentication settings.

**How to fix:**
1.  Go to Firebase Console > Your Project > Authentication > Sign-in method tab.
2.  Scroll to "Authorized domains".
3.  Click "Add domain" and enter the domain causing the error (e.g., `localhost`, `your-app-id.web.app`, your custom domain).
4.  Click "Add". Changes might take a few minutes.
# litzee

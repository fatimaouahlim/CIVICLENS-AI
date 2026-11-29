import { initializeApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  CustomProvider,
  type AppCheck,
} from "firebase/app-check";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

// Firebase configuration
// Replace with your Firebase project config
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY!,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN!,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID!,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID!,
  appId: import.meta.env.VITE_FIREBASE_APP_ID!,
};


// Initialize Firebase
const app = initializeApp(firebaseConfig);
if (import.meta.env.DEV) {
  console.info("[CivicLens] Firebase initialized.");
}

// Initialize App Check (with debug token support in development)
let appCheck: AppCheck | undefined;

if (typeof window !== "undefined") {
  if (import.meta.env.DEV) {
    self.FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN || true;
  }

  const recaptchaSiteKey = import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY;

  if (recaptchaSiteKey) {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } else if (import.meta.env.DEV) {
    // In local development, Firebase App Check exchanges self.FIREBASE_APPCHECK_DEBUG_TOKEN
    // directly with the App Check backend without invoking the underlying provider.
    appCheck = initializeAppCheck(app, {
      provider: new CustomProvider({
        getToken: async () => {
          throw new Error(
            "App Check debug token is inactive and VITE_FIREBASE_RECAPTCHA_SITE_KEY is not configured."
          );
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
  }
}

export { appCheck };

// Initialize services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;

// Indicate whether firebase appears to be configured with non-placeholder values
export const isFirebaseConfigured = () => {
  const placeholders = [
    "demo-api-key",
    "demo.firebaseapp.com",
    "demo-project",
    "demo.appspot.com",
    "000000000000",
    "1:000000000000:web:0000000000000000000000",
  ];

  return ![
    firebaseConfig.apiKey,
    firebaseConfig.authDomain,
    firebaseConfig.projectId,
    firebaseConfig.storageBucket,
    firebaseConfig.messagingSenderId,
    firebaseConfig.appId,
  ].some((v) => placeholders.includes(String(v)));
};

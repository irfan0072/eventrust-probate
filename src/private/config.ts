const v = import.meta.env;
/** Public identifiers, not secrets. Without them this build has no private workspace, and every private route says so. */
export const config = v.VITE_FIREBASE_API_KEY && v.VITE_FIREBASE_PROJECT_ID ? { apiKey: v.VITE_FIREBASE_API_KEY as string, projectId: v.VITE_FIREBASE_PROJECT_ID as string, authDomain: (v.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) ?? `${v.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`, appId: v.VITE_FIREBASE_APP_ID as string | undefined } : null;
/** Test builds only. The project must be a demo- project, so a live project can never use the emulator. */
export const emulator = v.VITE_FIREBASE_EMULATOR === 'true' && !!config?.projectId.startsWith('demo-');

import { initializeApp } from 'firebase/app';
import {
  applyActionCode, confirmPasswordReset, connectAuthEmulator, createUserWithEmailAndPassword, getMultiFactorResolver, initializeAuth, inMemoryPersistence, multiFactor, PhoneAuthProvider, PhoneMultiFactorGenerator,
  RecaptchaVerifier, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile, type MultiFactorError, type MultiFactorResolver, type User,
} from 'firebase/auth';
import { api } from './api';
import { config, emulator } from './config';

const app = initializeApp(config!);
/** Sign-in state is kept in memory only. After sign-in the browser holds one HttpOnly cookie that page code cannot read. */
export const auth = initializeAuth(app, { persistence: inMemoryPersistence });
if (emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); auth.settings.appVerificationDisabledForTesting = true; }

const TEXT: Record<string, string> = {
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.', 'auth/network-request-failed': 'The sign-in service could not be reached. Try again.', 'auth/weak-password': 'Choose a longer password.', 'auth/password-does-not-meet-requirements': 'The password does not meet the policy. Use at least 12 characters.',
  'auth/invalid-verification-code': 'That code is not correct.', 'auth/code-expired': 'That code has expired. Request a new one.', 'auth/expired-action-code': 'This link has expired. Request a new one.', 'auth/invalid-action-code': 'This link has expired or was already used. Request a new one.', 'auth/invalid-phone-number': 'Enter the number with its country code, for example +1 555 555 0100.', 'auth/requires-recent-login': 'Sign in again to continue.', 'auth/user-disabled': 'This account is disabled. Contact your administrator.',
};
/** The same words for a wrong password and an unknown address, so the form does not reveal who has an account. */
export const authMessage = (e: unknown) => TEXT[(e as { code?: string }).code ?? ''] ?? ((e as { code?: string }).code?.startsWith('auth/') ? 'The email address or password is not correct.' : e instanceof Error ? e.message : 'Something went wrong. Try again.');

const startSession = async (u: User) => { await api('POST', 'session', { idToken: await u.getIdToken(true) }); };
export type SignIn = { step: 'done' } | { step: 'verify' } | { step: 'code'; resolver: MultiFactorResolver };
export async function passwordSignIn(email: string, password: string): Promise<SignIn> {
  try { const { user } = await signInWithEmailAndPassword(auth, email, password); if (!user.emailVerified) return { step: 'verify' }; await startSession(user); return { step: 'done' }; }
  catch (e) { if ((e as { code?: string }).code === 'auth/multi-factor-auth-required') return { step: 'code', resolver: getMultiFactorResolver(auth, e as MultiFactorError) }; throw e; }
}
let captcha: RecaptchaVerifier | null = null;
/** A verifier belongs to one page element. Each request gets a new one, because the element is replaced when the form changes. */
const verifier = () => { try { captcha?.clear(); } catch { /* its element is already gone */ } const host = document.getElementById('recaptcha')!, spot = document.createElement('div'); host.replaceChildren(spot); return (captcha = new RecaptchaVerifier(auth, spot, { size: 'invisible' })); };
export const sendSignInCode = (r: MultiFactorResolver) => new PhoneAuthProvider(auth).verifyPhoneNumber({ multiFactorHint: r.hints[0], session: r.session }, verifier());
export async function finishSignIn(r: MultiFactorResolver, id: string, code: string) { const { user } = await r.resolveSignIn(PhoneMultiFactorGenerator.assertion(PhoneAuthProvider.credential(id, code))); await startSession(user); }
export const sendEnrollCode = async (phone: string) => new PhoneAuthProvider(auth).verifyPhoneNumber({ phoneNumber: phone.replace(/[\s()-]/g, ''), session: await multiFactor(auth.currentUser!).getSession() }, verifier());
export async function finishEnroll(id: string, code: string) { await multiFactor(auth.currentUser!).enroll(PhoneMultiFactorGenerator.assertion(PhoneAuthProvider.credential(id, code)), 'Phone'); await signOut(auth); }
export const signedInHere = () => !!auth.currentUser;
const back = () => ({ url: `${location.origin}/login` });
export async function register(name: string, email: string, password: string) { const { user } = await createUserWithEmailAndPassword(auth, email, password); await updateProfile(user, { displayName: name }); await sendEmailVerification(user, back()); await signOut(auth); }
export async function resendVerification() { if (auth.currentUser) await sendEmailVerification(auth.currentUser, back()); }
export async function requestReset(email: string) { try { await sendPasswordResetEmail(auth, email, back()); } catch (e) { const c = (e as { code?: string }).code; if (c !== 'auth/user-not-found' && c !== 'auth/invalid-email') throw e; } }
export const verifyEmail = (code: string) => applyActionCode(auth, code);
export const setPassword = (code: string, password: string) => confirmPasswordReset(auth, code, password);
export async function endSession() { try { await api('DELETE', 'session'); } finally { await signOut(auth); } }

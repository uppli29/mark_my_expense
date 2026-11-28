import {
    deleteUser,
    FirebaseAuthTypes,
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithCredential,
    signOut as firebaseSignOut,
} from '@react-native-firebase/auth';
import {
    GoogleSignin,
    isCancelledResponse,
    isErrorWithCode,
    isSuccessResponse,
    statusCodes,
} from '@react-native-google-signin/google-signin';
import { firebaseAuth } from './firebase';

const GOOGLE_WEB_CLIENT_ID =
    '529360841746-i6banq34f66f7ot6trnt4kb53m1suuhi.apps.googleusercontent.com';

let googleConfigured = false;

const ensureGoogleConfigured = () => {
    if (googleConfigured) return;
    GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
    });
    googleConfigured = true;
};

export interface AuthUser {
    uid: string;
    email: string | null;
    displayName: string | null;
}

const toAuthUser = (user: FirebaseAuthTypes.User | null): AuthUser | null => {
    if (!user) return null;
    return {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
    };
};

const mapAuthError = (error: unknown): Error => {
    if (isErrorWithCode(error)) {
        switch (error.code) {
            case statusCodes.IN_PROGRESS:
                return new Error('Google sign-in is already in progress.');
            case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
                return new Error('Google Play Services is not available or needs an update.');
            default:
                break;
        }
    }

    const code =
        typeof error === 'object' && error !== null && 'code' in error
            ? String((error as { code?: unknown }).code)
            : '';

    switch (code) {
        case 'auth/user-disabled':
            return new Error('This account has been disabled.');
        case 'auth/too-many-requests':
            return new Error('Too many attempts. Please try again later.');
        case 'auth/network-request-failed':
            return new Error('Network error. Please check your internet connection.');
        case 'auth/requires-recent-login':
            return new Error('Please sign out and sign in again before deleting your account.');
        default:
            return new Error('Google sign-in failed. Please try again.');
    }
};

export const authService = {
    getCurrentUser(): AuthUser | null {
        return toAuthUser(firebaseAuth.currentUser);
    },

    subscribeToAuthState(callback: (user: AuthUser | null) => void): () => void {
        return onAuthStateChanged(firebaseAuth, (user) => {
            callback(toAuthUser(user));
        });
    },

    /**
     * Launches native Google Sign-In and authenticates with Firebase.
     * Returns null if the user cancelled the picker.
     */
    async signInWithGoogle(): Promise<AuthUser | null> {
        ensureGoogleConfigured();
        try {
            await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
            const response = await GoogleSignin.signIn();

            if (isCancelledResponse(response)) {
                return null;
            }
            if (!isSuccessResponse(response)) {
                throw new Error('Google sign-in did not complete.');
            }

            const idToken = response.data.idToken;
            if (!idToken) {
                throw new Error('Google sign-in did not return an ID token.');
            }

            const googleCredential = GoogleAuthProvider.credential(idToken);
            const userCredential = await signInWithCredential(firebaseAuth, googleCredential);
            return toAuthUser(userCredential.user);
        } catch (error) {
            if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
                return null;
            }
            throw mapAuthError(error);
        }
    },

    async signOut(): Promise<void> {
        ensureGoogleConfigured();
        try {
            try {
                await GoogleSignin.signOut();
            } catch {
                // Ignore if Google session was already cleared.
            }
            await firebaseSignOut(firebaseAuth);
        } catch (error) {
            throw mapAuthError(error);
        }
    },

    async deleteCurrentAuthUser(): Promise<void> {
        const user = firebaseAuth.currentUser;
        if (!user) {
            throw new Error('No signed-in user to delete.');
        }
        try {
            await deleteUser(user);
            try {
                ensureGoogleConfigured();
                await GoogleSignin.signOut();
            } catch {
                // Ignore Google sign-out errors after account deletion.
            }
        } catch (error) {
            throw mapAuthError(error);
        }
    },
};

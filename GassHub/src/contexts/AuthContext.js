import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { auth, db, storage } from '../services/FirebaseConfig';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithCredential,
  linkWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncCamChatPublicProfile } from '../services/camChatPublicProfile';
import { CAM_CHAT_PUBLIC_PROFILES } from '../constants/camChatCollections';

const AuthContext = createContext();

const USERNAME_DOMAIN = 'gasshub.app';

function normalizeUsername(raw) {
  const s = String(raw || '').trim();
  return s
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
}

function usernameToEmail(username) {
  const n = normalizeUsername(username);
  return n ? `${n}@${USERNAME_DOMAIN}` : '';
}

function splitDisplayName(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ') || '',
  };
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userDetails, setUserDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  /** When true, MainApp should not auto-route to dashboard (multi-step signup in progress). */
  const [signupFlowActive, setSignupFlowActive] = useState(false);

  const upsertUserProfile = useCallback(async (uid, profile) => {
    const name = profile?.name || profile?.displayName || '';
    const { firstName, lastName } = splitDisplayName(name);
    const next = {
      uid,
      email: profile?.email || '',
      username: profile?.username || normalizeUsername(profile?.username || name) || '',
      name: name || `${firstName} ${lastName}`.trim(),
      firstName: profile?.firstName != null && profile.firstName !== '' ? profile.firstName : firstName,
      lastName: profile?.lastName != null && profile.lastName !== '' ? profile.lastName : lastName,
      phoneNumber: profile?.phoneNumber || '',
      dob: profile?.dob || '',
      gender: profile?.gender || '',
      level: profile?.level || '',
      programId: profile?.programId || profile?.departmentId || 'statistics',
      programName: profile?.programName || profile?.departmentName || 'Statistics',
      profilePhotoUrl: profile?.profilePhotoUrl || '',
      createdAt: profile?.createdAt || new Date().toISOString(),
    };

    await AsyncStorage.setItem('userDetails', JSON.stringify(next));
    setUserDetails(next);

    await setDoc(
      doc(db, 'users', uid),
      {
        ...next,
        departmentId: next.programId,
        departmentName: next.programName,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );

    try {
      const em = String(next.email || '').trim();
      const handle = em.includes('@') ? em.split('@')[0].toLowerCase() : 'member';
      await syncCamChatPublicProfile(uid, {
        ...next,
        displayName: next.name,
        handle,
        programLabel: next.programName || next.departmentName || '',
      });
    } catch (e) {
      console.warn('syncCamChatPublicProfile upsert', e);
    }

    return next;
  }, []);

  const uploadProfilePhotoFromUri = useCallback(async (uid, localUri) => {
    if (!uid || !localUri) return '';
    const response = await fetch(localUri);
    const blob = await response.blob();
    const storagePath = `profilePhotos/${uid}/avatar.jpg`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, blob, { contentType: blob.type || 'image/jpeg' });
    return getDownloadURL(storageRef);
  }, []);

  const signInWithGoogleIdToken = useCallback(async (idToken) => {
    try {
      const cred = GoogleAuthProvider.credential(idToken);
      const result = await signInWithCredential(auth, cred);
      return { success: true, user: result.user };
    } catch (error) {
      return { success: false, error: error?.message || 'Google sign-in failed' };
    }
  }, []);

  const signInWithAppleTokens = useCallback(async (identityToken, rawNonce = '') => {
    try {
      const provider = new OAuthProvider('apple.com');
      const cred = provider.credential({
        idToken: identityToken,
        rawNonce: rawNonce || undefined,
      });
      const result = await signInWithCredential(auth, cred);
      return { success: true, user: result.user };
    } catch (error) {
      return { success: false, error: error?.message || 'Apple sign-in failed' };
    }
  }, []);

  const signUp = useCallback(
    async (username, password, name, gender, level, programId, programName, phoneNumber, profilePhotoUrl = '') => {
      try {
        const email = usernameToEmail(username);
        if (!email) {
          return { success: false, error: 'Please enter a valid username' };
        }

        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        const storedProfile = await upsertUserProfile(user.uid, {
          email,
          username: normalizeUsername(username),
          name: name || username,
          gender,
          level,
          programId,
          programName,
          phoneNumber,
          profilePhotoUrl: profilePhotoUrl || '',
        });

        return { success: true, user, userDetails: storedProfile };
      } catch (error) {
        let errorMessage = 'Failed to create account';
        switch (error.code) {
          case 'auth/email-already-in-use':
            errorMessage = 'This username is already registered';
            break;
          case 'auth/invalid-email':
            errorMessage = 'Invalid username';
            break;
          case 'auth/weak-password':
            errorMessage = 'Password should be at least 6 characters';
            break;
          case 'auth/network-request-failed':
            errorMessage = 'Network error. Please check your connection';
            break;
          default:
            errorMessage = error.message;
        }
        return { success: false, error: errorMessage };
      }
    },
    [upsertUserProfile]
  );

  const signUpWithRealEmail = useCallback(
    async (realEmail, password, name, gender, level, programId, programName, phoneNumber, profilePhotoUrl = '') => {
      try {
        const email = String(realEmail || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return { success: false, error: 'Enter a valid email address' };
        }
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        const uname = normalizeUsername(email.split('@')[0] || name);
        const storedProfile = await upsertUserProfile(user.uid, {
          email,
          username: uname,
          name: name || uname,
          gender,
          level,
          programId,
          programName,
          phoneNumber,
          profilePhotoUrl: profilePhotoUrl || '',
        });
        return { success: true, user, userDetails: storedProfile };
      } catch (error) {
        let errorMessage = error.message || 'Failed to create account';
        if (error.code === 'auth/email-already-in-use') errorMessage = 'This email is already registered';
        return { success: false, error: errorMessage };
      }
    },
    [upsertUserProfile]
  );

  /** After Firebase phone credential sign-in, link internal username email + password to the same account. */
  const linkUsernamePasswordToCurrentUser = useCallback(
    async (username, password) => {
      const user = auth.currentUser;
      if (!user) return { success: false, error: 'Not signed in' };
      const email = usernameToEmail(username);
      if (!email) return { success: false, error: 'Invalid username' };
      try {
        const emailCred = EmailAuthProvider.credential(email, password);
        await linkWithCredential(user, emailCred);
        return { success: true };
      } catch (error) {
        return { success: false, error: error?.message || 'Could not link account' };
      }
    },
    []
  );

  const signIn = useCallback(async (identifier, password) => {
    try {
      const raw = String(identifier || '').trim();
      const email = raw.includes('@') ? raw.toLowerCase() : usernameToEmail(raw);
      if (!email) {
        return { success: false, error: 'Please enter your username or email' };
      }

      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      const storedDetails = await AsyncStorage.getItem('userDetails');
      if (storedDetails) {
        try {
          const parsed = JSON.parse(storedDetails);
          if (parsed && parsed.uid === user.uid) {
            setUserDetails(parsed);
          }
        } catch {
          /* ignore */
        }
      }

      return { success: true, user };
    } catch (error) {
      let errorMessage = 'Failed to sign in';
      switch (error.code) {
        case 'auth/user-not-found':
          errorMessage = 'No account found';
          break;
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          errorMessage = 'Incorrect password';
          break;
        case 'auth/invalid-email':
          errorMessage = 'Invalid username or email';
          break;
        case 'auth/user-disabled':
          errorMessage = 'This account has been disabled';
          break;
        case 'auth/network-request-failed':
          errorMessage = 'Network error. Please check your connection';
          break;
        default:
          errorMessage = error.message;
      }
      return { success: false, error: errorMessage };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      setUserDetails(null);
      setCurrentUser(null);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }, []);

  const resetPassword = useCallback(async (email) => {
    try {
      await sendPasswordResetEmail(auth, email);
      return { success: true, message: 'Password reset email sent successfully. Check your inbox.' };
    } catch (error) {
      let errorMessage = 'Failed to send reset email';
      switch (error.code) {
        case 'auth/invalid-email':
          errorMessage = 'Invalid email address';
          break;
        case 'auth/user-not-found':
          errorMessage = 'No account found with this email';
          break;
        case 'auth/network-request-failed':
          errorMessage = 'Network error. Please check your connection';
          break;
        default:
          errorMessage = error.message;
      }
      return { success: false, error: errorMessage };
    }
  }, []);

  const resetPasswordForIdentifier = useCallback(
    async (usernameOrEmail) => {
      const raw = String(usernameOrEmail || '').trim();
      const email = raw.includes('@') ? raw.toLowerCase() : usernameToEmail(raw);
      if (!email) {
        return { success: false, error: 'Enter your username or the email you used to register' };
      }
      return resetPassword(email);
    },
    [resetPassword]
  );

  const isAuthenticated = useCallback(() => currentUser !== null, [currentUser]);

  const getUserFirstName = useCallback(() => {
    if (userDetails?.firstName) return userDetails.firstName;
    if (userDetails?.name) return String(userDetails.name).trim().split(/\s+/)[0] || 'User';
    return 'User';
  }, [userDetails]);

  const getUserFirstNameAsync = useCallback(async () => {
    if (userDetails?.firstName) return userDetails.firstName;
    if (userDetails?.name) return String(userDetails.name).trim().split(/\s+/)[0] || 'User';
    const storedDetails = await AsyncStorage.getItem('userDetails');
    if (storedDetails) {
      try {
        const parsedDetails = JSON.parse(storedDetails);
        if (parsedDetails?.firstName) return parsedDetails.firstName;
        if (parsedDetails?.name) return String(parsedDetails.name).trim().split(/\s+/)[0] || 'User';
      } catch {
        /* ignore */
      }
    }
    return 'User';
  }, [userDetails]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);

      if (user) {
        let merged = null;
        const storedRaw = await AsyncStorage.getItem('userDetails');
        if (storedRaw) {
          try {
            const parsed = JSON.parse(storedRaw);
            if (parsed && parsed.uid === user.uid) {
              merged = parsed;
            }
          } catch {
            /* ignore */
          }
        }
        try {
          const snap = await getDoc(doc(db, 'users', user.uid));
          if (snap.exists()) {
            const d = snap.data() || {};
            const photo = d.profilePhotoUrl || d.photoURL || '';
            const displayName = d.name || [d.firstName, d.lastName].filter(Boolean).join(' ').trim();
            if (merged) {
              if (photo) merged.profilePhotoUrl = photo;
              if (d.firstName != null && d.firstName !== '') merged.firstName = d.firstName;
              if (d.lastName != null && d.lastName !== '') merged.lastName = d.lastName;
              if (displayName) merged.name = displayName;
              if (d.username != null && d.username !== '') merged.username = d.username;
              if (d.departmentName != null && d.departmentName !== '') merged.departmentName = d.departmentName;
              if (d.departmentId != null && d.departmentId !== '') merged.departmentId = d.departmentId;
              if (d.programName != null && d.programName !== '') merged.programName = d.programName;
              if (d.programId != null && d.programId !== '') merged.programId = d.programId;
              if (d.level != null && d.level !== '') merged.level = d.level;
              if (d.gender != null && d.gender !== '') merged.gender = d.gender;
              if (d.phoneNumber != null && d.phoneNumber !== '') merged.phoneNumber = d.phoneNumber;
              if (d.dob != null && d.dob !== '') merged.dob = d.dob;
              if (d.camChatDisplayName !== undefined) merged.camChatDisplayName = d.camChatDisplayName;
              if (d.camChatBannerUrl !== undefined) merged.camChatBannerUrl = d.camChatBannerUrl;
              merged.chatSoundsMuted = Boolean(d.chatSoundsMuted);
            } else {
              merged = {
                uid: user.uid,
                email: user.email || d.email || '',
                username: d.username || '',
                name: displayName || user.displayName || '',
                firstName: d.firstName || '',
                lastName: d.lastName || '',
                gender: d.gender || '',
                level: d.level || '',
                departmentId: d.departmentId || d.programId || '',
                departmentName: d.departmentName || d.programName || '',
                programId: d.programId || d.departmentId || '',
                programName: d.programName || d.departmentName || '',
                profilePhotoUrl: photo,
                phoneNumber: d.phoneNumber || '',
                dob: d.dob || '',
                camChatDisplayName: d.camChatDisplayName || '',
                camChatBannerUrl: d.camChatBannerUrl || '',
                chatSoundsMuted: Boolean(d.chatSoundsMuted),
                createdAt: d.createdAt || new Date().toISOString(),
              };
            }
          }
        } catch (e) {
          console.warn('Auth: could not load users doc', e);
        }

        /** CamChat Users directory: always upsert this account's public row when signed in (merged profile or Auth-only fallback). */
        try {
          if (user?.uid) {
            if (merged) {
              const em = String(merged.email || user.email || '').trim();
              const handle = em.includes('@') ? em.split('@')[0].toLowerCase() : 'member';
              await syncCamChatPublicProfile(user.uid, {
                ...merged,
                displayName: merged.name,
                handle,
                programLabel: merged.departmentName || merged.programName || '',
              });
            } else {
              const em = String(user.email || '').trim();
              const handle = em.includes('@') ? em.split('@')[0].toLowerCase() : 'member';
              const nm = String(user.displayName || '').trim() || handle || 'Member';
              await syncCamChatPublicProfile(user.uid, {
                uid: user.uid,
                email: em,
                name: nm,
                displayName: nm,
                handle,
                profilePhotoUrl: String(user.photoURL || '').trim(),
                departmentName: '',
                programName: '',
              });
            }
          }
        } catch (e) {
          console.warn('syncCamChatPublicProfile', e);
        }

        if (merged) {
          try {
            const pub = await getDoc(doc(db, CAM_CHAT_PUBLIC_PROFILES, user.uid));
            if (pub.exists()) merged.camChatStatsMerged = pub.data()?.stats || {};
          } catch (e) {
            console.warn('camChat public stats', e);
          }
          await AsyncStorage.setItem('userDetails', JSON.stringify(merged));
          setUserDetails(merged);
        }
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      userDetails,
      loading,
      signupFlowActive,
      setSignupFlowActive,
      signUp,
      signUpWithRealEmail,
      signIn,
      signInWithGoogleIdToken,
      signInWithAppleTokens,
      linkUsernamePasswordToCurrentUser,
      logout,
      resetPassword,
      resetPasswordForIdentifier,
      isAuthenticated,
      getUserFirstName,
      getUserFirstNameAsync,
      setUserDetails,
      upsertUserProfile,
      uploadProfilePhotoFromUri,
    }),
    [
      currentUser,
      userDetails,
      loading,
      signupFlowActive,
      signUp,
      signUpWithRealEmail,
      signIn,
      signInWithGoogleIdToken,
      signInWithAppleTokens,
      linkUsernamePasswordToCurrentUser,
      logout,
      resetPassword,
      resetPasswordForIdentifier,
      isAuthenticated,
      getUserFirstName,
      getUserFirstNameAsync,
      setUserDetails,
      upsertUserProfile,
      uploadProfilePhotoFromUri,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

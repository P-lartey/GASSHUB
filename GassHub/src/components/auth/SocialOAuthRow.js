import React, { useEffect, useMemo, useRef } from 'react';
import { Alert, Pressable, StyleSheet, View, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { GOOGLE_AUTH, getGoogleOAuthRedirectUri } from '../../constants/googleOAuth';

WebBrowser.maybeCompleteAuthSession();

/**
 * Google (account picker) + Apple + Mail entry.
 * @param {(idToken: string) => Promise<void>} onGoogleIdToken
 * @param {(identityToken: string, nonce: string) => Promise<void>} onAppleTokens
 * @param {() => void} [onMailPress] — e.g. start email signup branch
 * @param {boolean} [showMailIcon=true] — set false to show only Google + Apple
 */
export default function SocialOAuthRow({
  onGoogleIdToken,
  onAppleTokens,
  onMailPress,
  showMailIcon = true,
}) {
  const pendingGoogle = useRef(false);

  // Expo Go uses host.exp.exponent and exp:// redirects; native iOS/Android client IDs expect com.gasshub.app.
  // Use the Web client ID on all platforms in Expo Go so the ID token audience matches Firebase.
  const expoGo = useMemo(() => Constants.executionEnvironment === ExecutionEnvironment.StoreClient, []);

  const googleAuthConfig = useMemo(() => {
    const redirectUri = getGoogleOAuthRedirectUri();
    return {
      webClientId: GOOGLE_AUTH.webClientId,
      iosClientId: expoGo ? GOOGLE_AUTH.webClientId : GOOGLE_AUTH.iosClientId,
      androidClientId: expoGo ? GOOGLE_AUTH.webClientId : GOOGLE_AUTH.androidClientId,
      selectAccount: true,
      redirectUri,
    };
  }, [expoGo]);

  const [googleRequest, googleResponse, promptGoogle] = Google.useIdTokenAuthRequest(googleAuthConfig);

  useEffect(() => {
    if (!pendingGoogle.current || !googleResponse) return;
    if (googleResponse.type === 'dismiss' || googleResponse.type === 'cancel') {
      pendingGoogle.current = false;
      return;
    }
    if (googleResponse.type === 'error') {
      pendingGoogle.current = false;
      const p = googleResponse.params || {};
      const msg =
        p.error_description ||
        googleResponse.error?.message ||
        p.error ||
        googleResponse.errorCode ||
        'Authorization failed';
      Alert.alert(
        'Google sign-in',
        `${msg}\n\nIf you see Access blocked or redirect errors: Google Cloud Console → APIs & Services → Credentials → Web client → Authorized redirect URIs → add exactly:\n${getGoogleOAuthRedirectUri()}`
      );
      return;
    }
    if (googleResponse.type !== 'success') {
      pendingGoogle.current = false;
      return;
    }
    const idToken =
      googleResponse.params?.id_token ||
      googleResponse.authentication?.idToken ||
      googleResponse.authentication?.id_token;
    pendingGoogle.current = false;
    if (!idToken) {
      Alert.alert('Google sign-in', 'No ID token returned. Check OAuth client IDs in Firebase / Google Cloud.');
      return;
    }
    (async () => {
      try {
        await onGoogleIdToken(idToken);
      } catch (e) {
        Alert.alert('Google sign-in', e?.message || 'Something went wrong.');
      }
    })();
  }, [googleResponse, onGoogleIdToken]);

  const openGooglePicker = async () => {
    if (!googleRequest) {
      Alert.alert('Google', 'Auth request is still loading. Try again in a moment.');
      return;
    }
    pendingGoogle.current = true;
    await promptGoogle();
  };

  const openApple = async () => {
    if (Platform.OS !== 'ios') {
      Alert.alert('Apple', 'Sign in with Apple is only available on iOS.');
      return;
    }
    if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
      Alert.alert(
        'Apple Sign-In',
        'Expo Go issues Apple tokens for host.exp.exponent, but Firebase is set up for com.gasshub.app.\n\n' +
          'Use a development or production build of GassHub (same bundle ID as Firebase) to sign in with Apple.'
      );
      return;
    }
    try {
      const available = await AppleAuthentication.isAvailableAsync();
      if (!available) {
        Alert.alert('Apple', 'Sign in with Apple is not available on this device.');
        return;
      }
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!cred.identityToken) {
        Alert.alert('Apple', 'No identity token returned.');
        return;
      }
      const nonce = cred.nonce || '';
      await onAppleTokens(cred.identityToken, nonce);
    } catch (e) {
      if (e?.code === 'ERR_REQUEST_CANCELED' || e?.code === 'ERR_CANCELED') return;
      Alert.alert('Apple sign-in', e?.message || 'Something went wrong.');
    }
  };

  return (
    <View style={styles.socialRow}>
      <Pressable style={styles.socialIconBtn} onPress={openGooglePicker} disabled={!googleRequest}>
        <Ionicons name="logo-google" size={20} color="#FFFFFF" />
      </Pressable>
      <Pressable style={styles.socialIconBtn} onPress={openApple}>
        <Ionicons name="logo-apple" size={20} color="#FFFFFF" />
      </Pressable>
      {showMailIcon && onMailPress ? (
        <Pressable style={styles.socialIconBtn} onPress={onMailPress}>
          <Ionicons name="mail" size={20} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingTop: 6,
    paddingBottom: 8,
  },
  socialIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import { Platform } from 'react-native';
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { makeRedirectUri } from 'expo-auth-session';

// Google OAuth client IDs (Firebase / Google Cloud). Web client is required for Expo ID token flow.
// In Google Cloud Console → OAuth client (Web): add every redirect URI printed by the app in Expo Go
// (e.g. exp://… or gasshub://oauthredirect) under "Authorized redirect URIs".

export const GOOGLE_AUTH = {
  webClientId: '562686591984-7s0f4r9i85q1kptcj535arlg3eoscn4n.apps.googleusercontent.com',
  iosClientId: '562686591984-7qf9oaspj0jlvht9e7upv6q72jb236f8.apps.googleusercontent.com',
  androidClientId: '562686591984-7s0f4r9i85q1kptcj535arlg3eoscn4n.apps.googleusercontent.com',
  iosReversedClientId: 'com.googleusercontent.apps.562686591984-7qf9oaspj0jlvht9e7upv6q72jb236f8',
};

export function isStandaloneOrBare() {
  return (
    Constants.executionEnvironment === ExecutionEnvironment.Standalone ||
    Constants.executionEnvironment === ExecutionEnvironment.Bare
  );
}

/** True when running inside the Expo Go client (not a dev/standalone build). */
export function isExpoGo() {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

/**
 * Redirect URI must match an entry on the Web OAuth client's "Authorized redirect URIs".
 * - Standalone iOS: reversed client scheme (Google iOS client).
 * - Standalone Android: package:/oauthredirect.
 * - Expo Go: app scheme deep link (uses Web client ID for the token exchange).
 */
export function getGoogleOAuthRedirectUri() {
  if (isStandaloneOrBare() && Platform.OS === 'ios') {
    return `${GOOGLE_AUTH.iosReversedClientId}:/oauthredirect`;
  }
  if (isStandaloneOrBare() && Platform.OS === 'android') {
    return makeRedirectUri({
      native: `${Application.applicationId}:/oauthredirect`,
    });
  }
  return makeRedirectUri({
    scheme: Constants.expoConfig?.scheme ?? 'gasshub',
    path: 'oauthredirect',
  });
}

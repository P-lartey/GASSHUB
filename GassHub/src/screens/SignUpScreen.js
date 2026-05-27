import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Pressable,
  ActivityIndicator,
  InteractionManager,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db, auth, firebaseConfig } from '../services/FirebaseConfig';
import AnimatedLogoCard from '../components/auth/AnimatedLogoCard';
import SocialOAuthRow from '../components/auth/SocialOAuthRow';
import { Ionicons } from '@expo/vector-icons';
import FirebaseRecaptchaVerifierModal from '../components/auth/FirebaseRecaptchaVerifierModal';
import { PhoneAuthProvider, signInWithCredential } from 'firebase/auth';
import * as ImagePicker from 'expo-image-picker';

const LOGO_SRC = require('../../assets/images/gasslogo_display.png');
const USERNAME_DOMAIN = 'gasshub.app';

function normalizeSignupUsername(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
}

function toE164(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  let t = String(raw || '').trim().replace(/\s/g, '');
  if (t.startsWith('+')) return t;
  if (digits.startsWith('233')) return `+${digits}`;
  if (digits.startsWith('0') && digits.length > 1) return `+233${digits.slice(1)}`;
  if (digits.length > 0) return `+${digits}`;
  return '';
}

const SMS_SEND_FAILED_MESSAGE =
  'Failed to send the code. Please wait some time and try again, or continue with your Google account.';

const SMS_CODE_VERIFY_FAILED_MESSAGE =
  'That code did not work. Please wait and try again, or continue with your Google account.';

function formatPhoneAuthError() {
  return SMS_SEND_FAILED_MESSAGE;
}

const SignUpScreen = ({ navigation }) => {
  const [method, setMethod] = useState(null);
  const [signupEmail, setSignupEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);

  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedLevel, setSelectedLevel] = useState('');
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [profilePhotoUri, setProfilePhotoUri] = useState('');

  const recaptchaRef = useRef(null);
  const phoneVerificationIdRef = useRef('');
  const otpInputRef = useRef(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const {
    signUp,
    signUpWithRealEmail,
    signInWithGoogleIdToken,
    signInWithAppleTokens,
    linkUsernamePasswordToCurrentUser,
    upsertUserProfile,
    uploadProfilePhotoFromUri,
    setSignupFlowActive,
  } = useAuth();

  useEffect(() => {
    setSignupFlowActive(true);
    return () => setSignupFlowActive(false);
  }, [setSignupFlowActive]);

  useEffect(() => {
    const q = query(collection(db, 'departments'), orderBy('departmentName', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setDepartments(rows.filter((r) => r.status !== 'inactive'));
        setDepartmentsLoading(false);
      },
      () => {
        setDepartments([]);
        setDepartmentsLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const selectedDepartmentId = selectedDepartment?.departmentId || selectedDepartment?.id || '';
  const selectedDepartmentName = selectedDepartment?.departmentName || '';

  const formSteps = [
    { key: 'landing' },
    { key: 'emailCapture', gatedByMethod: 'email' },
    { key: 'phone', gatedByMethod: 'phone' },
    { key: 'otp', gatedByMethod: 'phone' },
    { key: 'name' },
    { key: 'photo' },
    { key: 'program' },
    { key: 'level' },
    { key: 'gender' },
    { key: 'password', oauthSkip: true },
    { key: 'confirmPassword', oauthSkip: true },
  ];

  const isOAuth = method === 'google' || method === 'apple';

  const getEffectiveStepsForMethod = (m) => {
    const oauth = m === 'google' || m === 'apple';
    return formSteps.filter((s) => {
      if (s.gatedByMethod && s.gatedByMethod !== m) return false;
      if (s.oauthSkip && oauth) return false;
      return true;
    });
  };

  const getEffectiveSteps = () => getEffectiveStepsForMethod(method);

  const activeStepKeyForFocus = getEffectiveStepsForMethod(method)[currentStep]?.key;
  useEffect(() => {
    if (activeStepKeyForFocus !== 'otp') return undefined;
    let cancelled = false;
    let timer;
    const task = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        if (!cancelled) otpInputRef.current?.focus?.();
      }, 220);
    });
    return () => {
      cancelled = true;
      if (typeof task?.cancel === 'function') task.cancel();
      if (timer) clearTimeout(timer);
    };
  }, [activeStepKeyForFocus, currentStep]);

  // Only clamp when the step index is out of range (e.g. switching method). Do NOT use Math.min(idx, …)
  // or landing (step 0) stays stuck when method becomes non-null in the same tick as advancing to step 1.
  useEffect(() => {
    const list = getEffectiveStepsForMethod(method);
    if (list.length === 0) return;
    setCurrentStep((idx) => (idx >= list.length ? list.length - 1 : idx));
  }, [method]);

  const levelOptions = [
    { id: '100', label: 'Level 100' },
    { id: '200', label: 'Level 200' },
    { id: '300', label: 'Level 300' },
    { id: '400', label: 'Level 400' },
    { id: 'postgraduate', label: 'Post Graduate' },
    { id: 'masters', label: 'Masters' },
  ];

  const animateToNextStep = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: -50, duration: 200, useNativeDriver: true }),
    ]).start(() => {
      setCurrentStep((prev) => prev + 1);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start();
    });
  };

  const validateCurrentStep = () => {
    const steps = getEffectiveSteps();
    const key = steps[currentStep]?.key;
    switch (key) {
      case 'landing':
        if (!method) {
          Alert.alert('Continue', 'Choose a method to continue.');
          return false;
        }
        break;
      case 'emailCapture': {
        const em = signupEmail.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
          Alert.alert('Error', 'Enter a valid email address');
          return false;
        }
        break;
      }
      case 'phone':
        if (!toE164(phoneNumber)) {
          Alert.alert('Error', 'Please enter a valid phone number with country code (e.g. +233…)');
          return false;
        }
        break;
      case 'otp':
        if (!otp.trim()) {
          Alert.alert('Error', 'Enter the SMS code');
          return false;
        }
        if (!isPhoneVerified) {
          Alert.alert('Verify', 'Tap Verify after the code is sent, or enter the correct code.');
          return false;
        }
        break;
      case 'name':
        if (!name.trim()) {
          Alert.alert('Error', 'Please enter your name');
          return false;
        }
        break;
      case 'photo':
        break;
      case 'program':
        if (!selectedDepartmentId) {
          Alert.alert('Error', 'Please select your program of study');
          return false;
        }
        break;
      case 'level':
        if (!selectedLevel.trim()) {
          Alert.alert('Error', 'Please select your current level');
          return false;
        }
        break;
      case 'gender':
        if (!gender.trim()) {
          Alert.alert('Error', 'Please select your gender');
          return false;
        }
        break;
      case 'password':
        if (isOAuth) break;
        if (!password) {
          Alert.alert('Error', 'Please enter a password');
          return false;
        }
        if (password.length < 6) {
          Alert.alert('Error', 'Password must be at least 6 characters long');
          return false;
        }
        break;
      case 'confirmPassword':
        if (isOAuth) break;
        if (!confirmPassword) {
          Alert.alert('Error', 'Please confirm your password');
          return false;
        }
        if (password !== confirmPassword) {
          Alert.alert('Error', 'Passwords do not match');
          return false;
        }
        break;
      default:
        break;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    if (currentStep < getEffectiveSteps().length - 1) animateToNextStep();
  };

  const validateForm = () => {
    if (!method) {
      Alert.alert('Error', 'Please choose how you want to continue');
      return false;
    }
    if (method === 'email') {
      const em = signupEmail.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
        Alert.alert('Error', 'Invalid email');
        return false;
      }
    }
    if (method === 'phone' && !isPhoneVerified) {
      Alert.alert('Error', 'Please verify your phone number with the SMS code');
      return false;
    }
    if (!name.trim()) {
      Alert.alert('Error', 'Please enter your name');
      return false;
    }
    if (!isOAuth) {
      if (!password || password.length < 6) {
        Alert.alert('Error', 'Please enter a valid password');
        return false;
      }
      if (password !== confirmPassword) {
        Alert.alert('Error', 'Passwords do not match');
        return false;
      }
    }
    if (!selectedDepartmentId) {
      Alert.alert('Error', 'Please select your program of study');
      return false;
    }
    if (!selectedLevel.trim()) {
      Alert.alert('Error', 'Please select your academic level');
      return false;
    }
    if (!gender.trim()) {
      Alert.alert('Error', 'Please select your gender');
      return false;
    }
    return true;
  };

  const handleSelectMethod = (m) => {
    setMethod(m);
    setIsPhoneVerified(false);
    setOtp('');
    phoneVerificationIdRef.current = '';
    if (m !== 'phone') setPhoneNumber('');
  };

  const jumpFromLandingToNextStep = (m) => {
    handleSelectMethod(m);
    const list = getEffectiveStepsForMethod(m);
    const landingIdx = list.findIndex((s) => s.key === 'landing');
    const nextIdx = landingIdx >= 0 ? Math.min(landingIdx + 1, list.length - 1) : 0;
    setCurrentStep(nextIdx);
    fadeAnim.setValue(1);
    slideAnim.setValue(0);
  };

  const handleSendOtp = async () => {
    const e164 = toE164(phoneNumber);
    if (!e164) {
      Alert.alert('Error', 'Enter a valid number with country code (e.g. +233XXXXXXXXX)');
      return;
    }
    setOtpBusy(true);
    try {
      const verifier = recaptchaRef.current;
      if (!verifier) {
        Alert.alert('Error', 'reCAPTCHA is not ready. Try again.');
        return;
      }
      const provider = new PhoneAuthProvider(auth);
      const verificationId = await provider.verifyPhoneNumber(e164, verifier);
      phoneVerificationIdRef.current = verificationId;
      // Go to OTP step first; a blocking Alert here steals focus so the code field never receives the keyboard.
      animateToNextStep();
      InteractionManager.runAfterInteractions(() => {
        setTimeout(() => otpInputRef.current?.focus?.(), 280);
      });
    } catch (e) {
      console.warn('SMS send failed', e?.code, e?.message);
      Alert.alert('SMS', formatPhoneAuthError());
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const code = otp.trim();
    if (!code || code.length < 4) {
      Alert.alert('Error', 'Enter the code from your SMS');
      return;
    }
    if (!phoneVerificationIdRef.current) {
      Alert.alert('Error', 'Request a new code first.');
      return;
    }
    setOtpBusy(true);
    try {
      const cred = PhoneAuthProvider.credential(phoneVerificationIdRef.current, code);
      await signInWithCredential(auth, cred);
      setIsPhoneVerified(true);
      Alert.alert('Verified', 'Your number is verified. Continue to finish your profile.');
      animateToNextStep();
    } catch (e) {
      console.warn('SMS verify failed', e?.code, e?.message);
      setIsPhoneVerified(false);
      Alert.alert('Verification', SMS_CODE_VERIFY_FAILED_MESSAGE);
    } finally {
      setOtpBusy(false);
    }
  };

  const pickProfilePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission', 'Allow photo access to set a profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setProfilePhotoUri(result.assets[0].uri);
    }
  };

  const onGoogleIdToken = async (idToken) => {
    const r = await signInWithGoogleIdToken(idToken);
    if (!r.success) {
      Alert.alert('Google', r.error);
      return;
    }
    handleSelectMethod('google');
    const u = r.user;
    if (u?.displayName) setName(u.displayName);
    setTimeout(() => setCurrentStep(1), 0);
  };

  const onAppleTokens = async (identityToken, nonce) => {
    const r = await signInWithAppleTokens(identityToken, nonce);
    if (!r.success) {
      Alert.alert('Apple', r.error);
      return;
    }
    handleSelectMethod('apple');
    const u = r.user;
    if (u?.displayName) setName(u.displayName);
    setTimeout(() => setCurrentStep(1), 0);
  };

  const handleSignUp = async () => {
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      const normUser = normalizeSignupUsername(name);
      let uid = auth.currentUser?.uid;
      let photoUrl = '';

      if (profilePhotoUri && uid) {
        try {
          photoUrl = await uploadProfilePhotoFromUri(uid, profilePhotoUri);
        } catch (e) {
          console.warn('Photo upload', e);
        }
      }

      if (method === 'phone' && uid) {
        if (!normUser) {
          Alert.alert('Error', 'Enter a name that can be used as a username (letters and numbers).');
          return;
        }
        const linkRes = await linkUsernamePasswordToCurrentUser(normUser, password);
        if (!linkRes.success) {
          Alert.alert('Account', linkRes.error);
          return;
        }
        if (profilePhotoUri && !photoUrl) {
          try {
            photoUrl = await uploadProfilePhotoFromUri(uid, profilePhotoUri);
          } catch (e) {
            console.warn('Photo upload', e);
          }
        }
        await upsertUserProfile(uid, {
          email: `${normUser}@${USERNAME_DOMAIN}`,
          username: normUser,
          name: name.trim(),
          gender,
          level: selectedLevel,
          programId: selectedDepartmentId || 'statistics',
          programName: selectedDepartmentName || 'Statistics',
          phoneNumber: toE164(phoneNumber),
          profilePhotoUrl: photoUrl,
        });
      } else if (method === 'google' || method === 'apple') {
        if (!uid) {
          Alert.alert('Error', 'Not signed in. Try the social button again.');
          return;
        }
        if (profilePhotoUri && !photoUrl) {
          try {
            photoUrl = await uploadProfilePhotoFromUri(uid, profilePhotoUri);
          } catch (e) {
            console.warn('Photo upload', e);
          }
        }
        const emailPart = (auth.currentUser?.email || '').split('@')[0] || 'user';
        await upsertUserProfile(uid, {
          email: auth.currentUser?.email || '',
          username: normUser || normalizeSignupUsername(emailPart) || 'user',
          name: name.trim() || auth.currentUser?.displayName || 'User',
          gender,
          level: selectedLevel,
          programId: selectedDepartmentId || 'statistics',
          programName: selectedDepartmentName || 'Statistics',
          phoneNumber: '',
          profilePhotoUrl: photoUrl || auth.currentUser?.photoURL || '',
        });
      } else if (method === 'email') {
        const res = await signUpWithRealEmail(
          signupEmail.trim(),
          password,
          name.trim(),
          gender,
          selectedLevel,
          selectedDepartmentId || 'statistics',
          selectedDepartmentName || 'Statistics',
          '',
          ''
        );
        if (!res.success) {
          Alert.alert('Sign up failed', res.error);
          return;
        }
        uid = res.user?.uid;
        if (profilePhotoUri && uid) {
          try {
            photoUrl = await uploadProfilePhotoFromUri(uid, profilePhotoUri);
          } catch (e) {
            console.warn('Photo upload', e);
          }
        }
        await upsertUserProfile(uid, {
          ...res.userDetails,
          profilePhotoUrl: photoUrl || res.userDetails?.profilePhotoUrl || '',
        });
        if (res.userDetails) await AsyncStorage.setItem('userDetails', JSON.stringify({ ...res.userDetails, profilePhotoUrl: photoUrl || res.userDetails.profilePhotoUrl }));
      } else {
        const result = await signUp(
          normUser,
          password,
          name.trim(),
          gender,
          selectedLevel,
          selectedDepartmentId || 'statistics',
          selectedDepartmentName || 'Statistics',
          '',
          ''
        );
        if (!result.success) {
          Alert.alert('Sign Up Failed', result.error);
          return;
        }
        uid = result.user?.uid;
        if (profilePhotoUri && uid) {
          try {
            photoUrl = await uploadProfilePhotoFromUri(uid, profilePhotoUri);
          } catch (e) {
            console.warn('Photo upload', e);
          }
          if (photoUrl) {
            const merged = { ...result.userDetails, profilePhotoUrl: photoUrl };
            await AsyncStorage.setItem('userDetails', JSON.stringify(merged));
            await upsertUserProfile(uid, merged);
          }
        } else if (result.userDetails) {
          await AsyncStorage.setItem('userDetails', JSON.stringify(result.userDetails));
        }
      }

      setSignupFlowActive(false);
      Alert.alert('Success', 'Account created successfully!', [
        { text: 'OK', onPress: () => navigation.navigate('dashboard') },
      ]);
    } catch (_e) {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const steps = getEffectiveSteps();
  const stepKey = steps[currentStep]?.key;
  const isLast = currentStep === steps.length - 1;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#000000" barStyle="light-content" />

      <FirebaseRecaptchaVerifierModal
        ref={recaptchaRef}
        firebaseConfig={firebaseConfig}
        attemptInvisibleVerification={false}
        title="Verify to receive SMS"
      />

      <KeyboardAvoidingView
        style={styles.mainContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <ScrollView
          style={styles.scrollContainer}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <AnimatedLogoCard size={98} radius={24} logoSource={LOGO_SRC} />
            <Text style={styles.heroTitle}>GASSHUB</Text>
            <Text style={styles.heroSubtitle}>Next Gen of Students.</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.progressRow}>
              {steps.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.progressPill,
                    idx <= currentStep ? styles.progressPillActive : null,
                    idx === currentStep ? styles.progressPillCurrent : null,
                  ]}
                />
              ))}
            </View>

            <Animated.View
              style={[
                styles.animatedFormContainer,
                { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
              ]}
            >
              {stepKey === 'landing' && (
                <View>
                  <SocialOAuthRow
                    onGoogleIdToken={onGoogleIdToken}
                    onAppleTokens={onAppleTokens}
                    showMailIcon={false}
                  />

                  <View style={styles.orRow}>
                    <View style={styles.orLine} />
                    <Text style={styles.orText}>or</Text>
                    <View style={styles.orLine} />
                  </View>

                  <TouchableOpacity
                    style={styles.outlineEmailButton}
                    onPress={() => jumpFromLandingToNextStep('email')}
                    activeOpacity={0.9}
                  >
                    <Ionicons name="mail-outline" size={18} color="#1D9BF0" />
                    <Text style={styles.outlineEmailButtonText}>Continue with email</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.primaryButton, styles.landingPhoneButton]}
                    onPress={() => jumpFromLandingToNextStep('phone')}
                    activeOpacity={0.9}
                  >
                    <Ionicons name="call" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Continue with Phone</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.loginWithUsername} onPress={() => navigation.navigate('SignIn')}>
                    <Text style={styles.loginWithUsernameText}>Login with username</Text>
                    <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.7)" />
                  </TouchableOpacity>
                </View>
              )}

              {stepKey === 'emailCapture' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Continue with email</Text>
                  <Text style={styles.stepHint}>Use the email you want for this account.</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="you@example.com"
                    placeholderTextColor="rgba(255,255,255,0.45)"
                    value={signupEmail}
                    onChangeText={setSignupEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoFocus
                  />
                </View>
              )}

              {stepKey === 'phone' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Enter your phone number</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="+233XXXXXXXXX"
                    placeholderTextColor="rgba(255,255,255,0.45)"
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                    keyboardType="phone-pad"
                    autoFocus
                  />
                  <TouchableOpacity
                    style={[styles.primaryButton, otpBusy && styles.disabledButton]}
                    onPress={handleSendOtp}
                    disabled={otpBusy}
                    activeOpacity={0.9}
                  >
                    {otpBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Send code</Text>}
                  </TouchableOpacity>
                </View>
              )}

              {stepKey === 'otp' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Verify your number</Text>
                  <Text style={styles.stepHint}>Enter the SMS code sent to {toE164(phoneNumber) || 'your phone'}</Text>
                  <TextInput
                    ref={otpInputRef}
                    style={styles.input}
                    placeholder="Verification code"
                    placeholderTextColor="rgba(255,255,255,0.45)"
                    value={otp}
                    onChangeText={(t) => {
                      setOtp(t.replace(/\D/g, '').slice(0, 8));
                      setIsPhoneVerified(false);
                    }}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    textContentType="oneTimeCode"
                    importantForAutofill="yes"
                    showSoftInputOnFocus
                    editable={!otpBusy}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    style={[styles.primaryButton, otpBusy && styles.disabledButton]}
                    onPress={handleVerifyOtp}
                    disabled={otpBusy}
                    activeOpacity={0.9}
                  >
                    {otpBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Verify</Text>}
                  </TouchableOpacity>
                </View>
              )}

              {stepKey === 'name' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>What is your name?</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="John Smith"
                    placeholderTextColor="rgba(255,255,255,0.45)"
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    autoFocus
                    onSubmitEditing={handleNext}
                    returnKeyType="next"
                  />
                  <Text style={styles.stepHint}>For phone/email signup this becomes your username for sign in.</Text>
                </View>
              )}

              {stepKey === 'photo' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Add a profile pic</Text>
                  <Text style={styles.stepHint}>Optional — crop after you choose (square).</Text>
                  <TouchableOpacity style={styles.photoPickBtn} onPress={pickProfilePhoto} activeOpacity={0.9}>
                    {profilePhotoUri ? (
                      <Text style={styles.photoPickText}>Change profile pic</Text>
                    ) : (
                      <Text style={styles.photoPickText}>Add a profile pic</Text>
                    )}
                  </TouchableOpacity>
                  {profilePhotoUri ? <Text style={styles.photoOk}>Photo selected ✓</Text> : null}
                </View>
              )}

              {stepKey === 'program' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Program of study</Text>
                  {departmentsLoading ? (
                    <Text style={styles.helperText}>Loading programs…</Text>
                  ) : departments.length === 0 ? (
                    <Text style={styles.helperText}>No programs found right now.</Text>
                  ) : (
                    <View style={styles.chipColumn}>
                      {departments.map((d) => {
                        const id = d.departmentId || d.id;
                        const isSelected = (selectedDepartmentId || '') === id;
                        const label = d.departmentName || d.departmentCode || 'Program';
                        return (
                          <Pressable
                            key={id}
                            onPress={() => setSelectedDepartment(d)}
                            style={[styles.chip, styles.chipBlock, isSelected && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {stepKey === 'level' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Current Level</Text>
                  <View style={styles.chipColumn}>
                    {levelOptions.map((level) => {
                      const isSelected = selectedLevel === level.id;
                      return (
                        <Pressable
                          key={level.id}
                          onPress={() => setSelectedLevel(level.id)}
                          style={[styles.chip, styles.chipBlock, isSelected && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{level.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {stepKey === 'gender' && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Gender</Text>
                  <View style={styles.genderContainer}>
                    <Pressable
                      onPress={() => setGender('Male')}
                      style={[styles.genderButton, gender === 'Male' && styles.genderButtonActive]}
                    >
                      <Text style={[styles.genderText, gender === 'Male' && styles.genderTextActive]}>Male</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setGender('Female')}
                      style={[styles.genderButton, gender === 'Female' && styles.genderButtonActive]}
                    >
                      <Text style={[styles.genderText, gender === 'Female' && styles.genderTextActive]}>Female</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {stepKey === 'password' && !isOAuth && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Create a password</Text>
                  <View style={styles.passwordRow}>
                    <TextInput
                      style={[styles.input, styles.passwordInput]}
                      placeholder="Password"
                      placeholderTextColor="rgba(255,255,255,0.45)"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoFocus
                      onSubmitEditing={handleNext}
                      returnKeyType="next"
                    />
                    <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                      <Ionicons name={showPassword ? 'eye' : 'eye-off'} size={18} color="rgba(255,255,255,0.7)" />
                    </Pressable>
                  </View>
                </View>
              )}

              {stepKey === 'confirmPassword' && !isOAuth && (
                <View style={styles.step}>
                  <Text style={styles.stepTitle}>Confirm password</Text>
                  <View style={styles.passwordRow}>
                    <TextInput
                      style={[styles.input, styles.passwordInput]}
                      placeholder="Confirm password"
                      placeholderTextColor="rgba(255,255,255,0.45)"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showConfirmPassword}
                      autoFocus
                      returnKeyType="done"
                    />
                    <Pressable onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeBtn}>
                      <Ionicons name={showConfirmPassword ? 'eye' : 'eye-off'} size={18} color="rgba(255,255,255,0.7)" />
                    </Pressable>
                  </View>
                </View>
              )}
            </Animated.View>

            {stepKey !== 'landing' &&
            stepKey !== 'phone' &&
            stepKey !== 'otp' &&
            !(stepKey === 'password' && isOAuth) &&
            !(stepKey === 'confirmPassword' && isOAuth) ? (
              <TouchableOpacity
                style={[styles.primaryButton, isLast && isLoading ? styles.disabledButton : null]}
                onPress={isLast ? handleSignUp : handleNext}
                disabled={isLast && isLoading}
                activeOpacity={0.9}
              >
                <Text style={styles.primaryButtonText}>
                  {isLast ? (isLoading ? 'Creating…' : 'Create account') : 'Continue'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account?</Text>
              <TouchableOpacity onPress={() => navigation.navigate('SignIn')}>
                <Text style={styles.footerLink}>Sign in</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  mainContainer: { flex: 1 },
  scrollContainer: { flex: 1 },
  hero: { alignItems: 'center', paddingTop: 64, paddingBottom: 18, paddingHorizontal: 22 },
  heroTitle: {
    marginTop: 16,
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  heroSubtitle: { marginTop: 8, color: 'rgba(255,255,255,0.68)', fontSize: 14, textAlign: 'center' },
  card: {
    marginTop: 10,
    marginHorizontal: 18,
    marginBottom: 28,
    backgroundColor: '#0B0E13',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 16,
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 14 },
  progressPill: { height: 6, width: 10, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.16)' },
  progressPillActive: { backgroundColor: 'rgba(29,155,240,0.55)' },
  progressPillCurrent: { width: 26, backgroundColor: '#1D9BF0' },
  animatedFormContainer: { minHeight: 210 },
  step: { paddingVertical: 8 },
  stepTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.25 },
  stepHint: { marginTop: 8, marginBottom: 14, color: 'rgba(255,255,255,0.62)', fontSize: 13, lineHeight: 18 },
  input: {
    backgroundColor: '#000000',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  helperText: { marginTop: 10, color: 'rgba(255,255,255,0.65)', fontSize: 13 },
  outlineEmailButton: {
    marginTop: 16,
    backgroundColor: '#000000',
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#1D9BF0',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    minHeight: 48,
  },
  outlineEmailButtonText: { color: '#1D9BF0', fontSize: 18, fontWeight: '900' },
  landingPhoneButton: { marginTop: 12 },
  primaryButton: {
    marginTop: 16,
    backgroundColor: '#1D9BF0',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    minHeight: 48,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  disabledButton: { opacity: 0.65 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, marginBottom: 6 },
  orLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.10)' },
  orText: {
    color: 'rgba(255,255,255,0.55)',
    fontWeight: '800',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  loginWithUsername: {
    marginTop: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  loginWithUsernameText: { color: 'rgba(255,255,255,0.70)', fontWeight: '800', fontSize: 13 },
  chipRow: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  chipColumn: { flexDirection: 'column', gap: 10, paddingVertical: 8, width: '100%' },
  chipBlock: { alignSelf: 'stretch', borderRadius: 14 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#000000',
  },
  chipActive: { backgroundColor: '#1D9BF0', borderColor: '#1D9BF0' },
  chipText: { color: 'rgba(255,255,255,0.75)', fontWeight: '800', fontSize: 13 },
  chipTextActive: { color: '#FFFFFF' },
  genderContainer: { flexDirection: 'row', gap: 10, marginTop: 12 },
  genderButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: '#000000',
    borderColor: 'rgba(255,255,255,0.14)',
  },
  genderButtonActive: { backgroundColor: '#1D9BF0', borderColor: '#1D9BF0' },
  genderText: { fontSize: 14, fontWeight: '900', color: 'rgba(255,255,255,0.78)' },
  genderTextActive: { color: '#FFFFFF' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  passwordInput: { flex: 1 },
  eyeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  footerRow: { marginTop: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  footerText: { color: 'rgba(255,255,255,0.66)', fontSize: 14 },
  footerLink: { color: '#1D9BF0', fontWeight: '900', fontSize: 14 },
  photoPickBtn: {
    marginTop: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(29,155,240,0.5)',
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: 'rgba(29,155,240,0.12)',
  },
  photoPickText: { color: '#1D9BF0', fontWeight: '800', fontSize: 16 },
  photoOk: { marginTop: 10, color: 'rgba(255,255,255,0.7)', fontSize: 14 },
});

export default SignUpScreen;

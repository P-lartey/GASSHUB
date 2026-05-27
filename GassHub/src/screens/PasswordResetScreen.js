import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView as RNSafeArea, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import AnimatedLogoCard from '../components/auth/AnimatedLogoCard';
import { Ionicons } from '@expo/vector-icons';

const LOGO_SRC = require('../../assets/images/gasslogo_display.png');

const PasswordResetScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [identifier, setIdentifier] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const { resetPasswordForIdentifier } = useAuth();

  const validateForm = () => {
    if (!identifier.trim()) {
      Alert.alert('Error', 'Enter your username or email');
      return false;
    }
    return true;
  };

  const handleResetPassword = async () => {
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      const result = await resetPasswordForIdentifier(identifier.trim());
      if (result.success) {
        setIsSent(true);
        Alert.alert('Check your email', result.message, [{ text: 'OK', onPress: () => navigation.goBack() }]);
      } else {
        Alert.alert('Reset failed', result.error);
      }
    } catch (_e) {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <RNSafeArea style={styles.container} edges={['top']}>
      <StatusBar backgroundColor="#000000" barStyle="light-content" />

      <KeyboardAvoidingView
        style={styles.main}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()} hitSlop={12}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.header}>
            <AnimatedLogoCard size={88} radius={22} logoSource={LOGO_SRC} />
            <Text style={styles.title}>Reset password</Text>
            <Text style={styles.subtitle}>
              Enter the username or email for your account. We will send a reset link to the matching email.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Username or email</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. johnsmith or you@gmail.com"
              placeholderTextColor="rgba(255,255,255,0.45)"
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSent}
              keyboardType="email-address"
            />

            <TouchableOpacity
              style={[styles.primaryButton, (isLoading || isSent) && styles.primaryButtonDisabled]}
              onPress={handleResetPassword}
              disabled={isLoading || isSent}
              activeOpacity={0.9}
            >
              <Text style={styles.primaryButtonText}>
                {isLoading ? 'Sending…' : isSent ? 'Email sent' : 'Send reset link'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryLink} onPress={() => navigation.navigate('SignIn')}>
              <Text style={styles.secondaryLinkText}>Return to sign in</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </RNSafeArea>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  main: { flex: 1, backgroundColor: '#000000' },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 8 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  backText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  header: { alignItems: 'center', marginBottom: 22 },
  title: {
    marginTop: 14,
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 10,
    color: 'rgba(255,255,255,0.65)',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: '#0B0E13',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 18,
  },
  label: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: {
    backgroundColor: '#000000',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginBottom: 18,
  },
  primaryButton: {
    backgroundColor: '#1D9BF0',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
  },
  primaryButtonDisabled: { opacity: 0.55 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  secondaryLink: { marginTop: 18, alignItems: 'center' },
  secondaryLinkText: { color: 'rgba(255,255,255,0.7)', fontSize: 15, fontWeight: '700' },
});

export default PasswordResetScreen;

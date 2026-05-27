import React, { useState, useRef, useEffect } from 'react';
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
  Animated
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import AnimatedLogoCard from '../components/auth/AnimatedLogoCard';

const LOGO_SRC = require('../../assets/images/gasslogo_display.png');

const SignInScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const glowAnimation = useRef(new Animated.Value(0)).current;
  
  const { signIn } = useAuth();
  
  useEffect(() => {
    const blinkAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnimation, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: false,
        }),
        Animated.timing(glowAnimation, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: false,
        }),
      ])
    );
    
    blinkAnimation.start();
    
    return () => {
      blinkAnimation.stop();
    };
  }, []);

  const validateForm = () => {
    if (!username.trim()) {
      Alert.alert('Error', 'Please enter your username or email');
      return false;
    }
    
    if (!password) {
      Alert.alert('Error', 'Please enter your password');
      return false;
    }
    
    return true;
  };

  const handleSignIn = async () => {
    if (!validateForm()) return;
    
    setIsLoading(true);
    
    try {
      const result = await signIn(username, password);
      
      if (result.success) {
        // Navigate to dashboard on successful sign-in
        navigation.navigate('dashboard');
        console.log('Sign in successful');
      } else {
        Alert.alert('Sign In Failed', result.error);
      }
    } catch (_e) {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar 
        backgroundColor="#000000" 
        barStyle="light-content" 
      />
      
      <KeyboardAvoidingView 
        style={styles.mainContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <ScrollView 
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 28 }]}>
            <View style={styles.logoWrap}>
              <AnimatedLogoCard size={98} radius={24} logoSource={LOGO_SRC} />
            </View>
              
            <Animated.Text
              style={[
                styles.brandTitle,
                {
                  textShadowRadius: glowAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [4, 14],
                  }),
                  opacity: glowAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.82, 1],
                  }),
                },
              ]}
            >
              GASSHUB
            </Animated.Text>
            <Text style={styles.subtitle}>Next Gen of Students.</Text>
          </View>
              
          <View style={[styles.card, { marginBottom: Math.max(insets.bottom, 12) + 20 }]}>
            <Text style={styles.cardTitle}>Sign in</Text>
            <Text style={styles.cardHint}>Use your username or the email on your account.</Text>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Username or email</Text>
              <TextInput
                style={styles.input}
                placeholder="Username or email"
                placeholderTextColor="rgba(255,255,255,0.45)"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor="rgba(255,255,255,0.45)"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>

            <TouchableOpacity
              style={styles.forgotPasswordContainer}
              onPress={() => navigation.navigate('PasswordReset')}
            >
              <Text style={styles.forgotPasswordText}>Forgot password?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.primaryButton, isLoading && styles.disabledButton]}
              onPress={handleSignIn}
              disabled={isLoading}
              activeOpacity={0.9}
            >
              <Text style={styles.primaryButtonText}>
                {isLoading ? 'Signing in…' : 'Sign in'}
              </Text>
            </TouchableOpacity>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Don’t have an account?</Text>
              <TouchableOpacity onPress={() => navigation.navigate('SignUp')}>
                <Text style={styles.footerLink}>Sign up</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  mainContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#000000',
    paddingHorizontal: 22,
    paddingBottom: 28,
  },
  header: {
    alignItems: 'center',
    paddingBottom: 22,
  },
  logoWrap: {
    marginBottom: 14,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
    textShadowColor: 'rgba(29,155,240,0.55)',
    textShadowOffset: { width: 0, height: 0 },
  },
  subtitle: {
    marginTop: 8,
    color: 'rgba(255,255,255,0.68)',
    fontSize: 14,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#0B0E13',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 18,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardHint: {
    marginTop: 6,
    marginBottom: 16,
    color: 'rgba(255,255,255,0.62)',
    fontSize: 13,
    lineHeight: 18,
  },
  inputContainer: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 8,
  },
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
  forgotPasswordContainer: {
    alignSelf: 'flex-end',
    marginTop: 2,
    marginBottom: 16,
  },
  forgotPasswordText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.70)',
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: '#1D9BF0',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 4,
  },
  disabledButton: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  footerRow: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  footerText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.66)',
  },
  footerLink: {
    fontSize: 14,
    color: '#1D9BF0',
    fontWeight: '800',
  },
});

export default SignInScreen;
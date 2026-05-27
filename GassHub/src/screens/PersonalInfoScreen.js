import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { APP_SHELL } from '../theme/appShellTheme';
import AppScreenHeader from '../components/AppScreenHeader';
import { db, storage } from '../firebaseConfig';

const emptyToPlaceholder = (v, fallback = '—') => {
  const s = v != null ? String(v).trim() : '';
  return s || fallback;
};

const PersonalInfoScreen = ({ navigation, onBackPress }) => {
  const { colors, isDarkMode } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const { userDetails, setUserDetails, currentUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

  const buildUserData = useCallback(() => {
    const rawName = String(userDetails?.name || '').trim();
    const nameParts = rawName ? rawName.split(/\s+/) : [];
    return {
      firstName: userDetails?.firstName || nameParts[0] || '',
      lastName: userDetails?.lastName || nameParts.slice(1).join(' ') || '',
      email: userDetails?.email || '',
      gender: userDetails?.gender || '',
      phoneNumber: userDetails?.phoneNumber || '',
      level: userDetails?.level || '',
    };
  }, [userDetails]);

  const [userData, setUserData] = useState(buildUserData);

  useEffect(() => {
    if (!isEditing) {
      setUserData(buildUserData());
    }
  }, [userDetails, isEditing, buildUserData]);

  const saveUserData = async () => {
    try {
      const fullName = `${userData.firstName} ${userData.lastName}`.trim();
      const updatedDetails = {
        ...userDetails,
        firstName: userData.firstName.trim(),
        lastName: userData.lastName.trim(),
        name: fullName || userDetails?.name || '',
        gender: userData.gender.trim(),
        phoneNumber: userData.phoneNumber.trim(),
        level: userData.level,
        email: userDetails?.email,
        departmentId: userDetails?.departmentId,
        departmentName: userDetails?.departmentName,
        profilePhotoUrl: userDetails?.profilePhotoUrl || '',
      };

      await AsyncStorage.setItem('userDetails', JSON.stringify(updatedDetails));
      setUserDetails(updatedDetails);
      const uid = currentUser?.uid || userDetails?.uid;
      if (uid) {
        await setDoc(
          doc(db, 'users', uid),
          {
            firstName: updatedDetails.firstName,
            lastName: updatedDetails.lastName,
            name: updatedDetails.name,
            gender: updatedDetails.gender,
            phoneNumber: updatedDetails.phoneNumber,
            level: updatedDetails.level,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      Alert.alert('Saved', 'Your personal information was updated.');
    } catch (error) {
      console.error('Error saving user data:', error);
      Alert.alert('Error', 'Failed to save changes. Please try again.');
    }
  };

  const cancelEdit = () => {
    setUserData(buildUserData());
    setIsEditing(false);
  };

  const saveAndClose = async () => {
    await saveUserData();
    setIsEditing(false);
  };

  const handleInputChange = (field, value) => {
    setUserData((prev) => ({ ...prev, [field]: value }));
  };

  const formatLevelDisplay = (level) => {
    if (!level) return '—';
    if (['100', '200', '300', '400'].includes(level)) return `Level ${level}`;
    if (level === 'postgraduate') return 'Postgraduate';
    if (level === 'masters') return 'Masters';
    return level;
  };

  const programLabel = emptyToPlaceholder(
    userDetails?.departmentName,
    'Not set — complete signup or contact support'
  );

  /**
   * Profile photo: Firebase Storage `profilePhotos/{uid}/avatar.jpg` + Firestore `users/{uid}.profilePhotoUrl`.
   * Storage rules should allow: read public or authed; write only if request.auth.uid == userId.
   */
  const pickProfilePhoto = async () => {
    const uid = currentUser?.uid || userDetails?.uid;
    if (!uid) {
      Alert.alert('Sign in required', 'Please sign in to update your profile photo.');
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to choose a profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.[0]?.uri) return;

    const asset = result.assets[0];
    setPhotoUploading(true);
    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const contentType = asset.mimeType || 'image/jpeg';
      const storagePath = `profilePhotos/${uid}/avatar.jpg`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, blob, { contentType });
      const url = await getDownloadURL(storageRef);

      const updated = {
        ...userDetails,
        uid,
        profilePhotoUrl: url,
        email: userDetails?.email || currentUser?.email || '',
      };

      await AsyncStorage.setItem('userDetails', JSON.stringify(updated));
      await setDoc(
        doc(db, 'users', uid),
        { profilePhotoUrl: url, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setUserDetails(updated);
      Alert.alert('Photo updated', 'Your profile picture has been saved.');
    } catch (e) {
      console.error('Profile photo upload:', e);
      Alert.alert('Upload failed', e?.message || 'Could not upload photo. Check your connection and try again.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const headerTrailing = isEditing ? (
    <View style={styles.headerTrailingRow}>
      <TouchableOpacity
        onPress={cancelEdit}
        style={[styles.headerEditBtn, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
        accessibilityLabel="Cancel editing"
      >
        <Ionicons name="close" size={22} color={th.textMuted} />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => saveAndClose()}
        style={[styles.headerEditBtn, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
        accessibilityLabel="Save changes"
      >
        <Ionicons name="checkmark" size={22} color={th.accent} />
      </TouchableOpacity>
    </View>
  ) : (
    <TouchableOpacity
      onPress={() => setIsEditing(true)}
      style={[styles.headerEditBtn, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
      accessibilityLabel="Edit details"
    >
      <Ionicons name="create-outline" size={22} color={th.accent} />
    </TouchableOpacity>
  );

  const renderField = (label, field, placeholder, keyboardType = 'default', editable = true) => (
    <View style={[styles.fieldRow, { borderBottomColor: th.border }]}>
      <Text style={[styles.fieldLabel, { color: th.textMuted }]}>{label}</Text>
      {isEditing && editable ? (
        <TextInput
          style={[
            styles.input,
            {
              color: th.text,
              borderColor: th.border,
              backgroundColor: isDarkMode ? 'rgba(255,255,255,0.05)' : '#f8fafc',
            },
          ]}
          value={userData[field]}
          onChangeText={(v) => handleInputChange(field, v)}
          placeholder={placeholder}
          placeholderTextColor={th.textMuted}
          keyboardType={keyboardType}
        />
      ) : (
        <Text style={[styles.fieldValue, { color: th.text }]}>
          {emptyToPlaceholder(userData[field], '—')}
        </Text>
      )}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title="Personal info"
        subtitle="Details from your account"
        onBack={onBackPress}
        navigation={navigation}
        trailing={headerTrailing}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.heroCard, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <View style={[styles.heroStripe, { backgroundColor: th.accent }]} />
          <View style={styles.heroInner}>
            <TouchableOpacity
              style={styles.avatarHit}
              onPress={pickProfilePhoto}
              disabled={photoUploading}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
            >
              <View style={[styles.avatarRing, { borderColor: th.accentSoft }]}>
                {userDetails?.profilePhotoUrl ? (
                  <Image
                    source={{ uri: userDetails.profilePhotoUrl }}
                    style={styles.avatarImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="person" size={36} color={th.accent} />
                )}
                {photoUploading ? (
                  <View style={[styles.avatarLoading, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
                    <ActivityIndicator color="#fff" />
                  </View>
                ) : null}
                <View
                  style={[
                    styles.cameraBadge,
                    { backgroundColor: th.accent, borderColor: th.surface },
                  ]}
                >
                  <Ionicons name="camera" size={14} color="#fff" />
                </View>
              </View>
            </TouchableOpacity>
            <View style={styles.heroText}>
              <Text style={[styles.heroName, { color: th.text }]}>
                {emptyToPlaceholder(
                  String(userDetails?.name || '').trim() ||
                    `${userData.firstName} ${userData.lastName}`.trim(),
                  'Your name'
                )}
              </Text>
              <Text style={[styles.heroMeta, { color: th.textMuted }]}>{formatLevelDisplay(userData.level)}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="school-outline" size={20} color={th.accent} />
            <Text style={[styles.cardTitle, { color: th.text }]}>Program of study</Text>
          </View>
          <Text style={[styles.programName, { color: th.text }]}>{programLabel}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="id-card-outline" size={20} color={th.accent} />
            <Text style={[styles.cardTitle, { color: th.text }]}>Your details</Text>
          </View>
          {renderField('First name', 'firstName', 'First name')}
          {renderField('Surname', 'lastName', 'Surname')}
          {renderField('Email', 'email', 'Email', 'email-address', false)}
          {renderField('Gender', 'gender', 'Gender')}
          {renderField('Phone', 'phoneNumber', 'Phone number', 'phone-pad')}
          <View style={[styles.fieldRow, { borderBottomWidth: 0 }]}>
            <Text style={[styles.fieldLabel, { color: th.textMuted }]}>Academic level</Text>
            <Text style={[styles.fieldValue, { color: th.text }]}>{formatLevelDisplay(userData.level)}</Text>
          </View>
        </View>

      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },
  headerTrailingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerEditBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginTop: 14,
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  heroStripe: { width: 4 },
  heroInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 16,
  },
  avatarHit: { marginRight: 14 },
  avatarRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
  },
  avatarLoading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 34,
  },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  heroText: { flex: 1, minWidth: 0 },
  heroName: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  heroMeta: { fontSize: 14, fontWeight: '600', marginTop: 6 },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    paddingBottom: 4,
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.1 },
  programName: {
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingBottom: 16,
    lineHeight: 24,
  },
  fieldRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  fieldValue: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default PersonalInfoScreen;

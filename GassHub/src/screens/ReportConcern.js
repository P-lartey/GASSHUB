import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { useTheme } from '../theme/ThemeContext';
import { APP_SHELL } from '../theme/appShellTheme';
import AppScreenHeader from '../components/AppScreenHeader';

const ReportConcern = ({ onBackPress, navigation }) => {
  const { colors, isDarkMode } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const [loading, setLoading] = useState(false);
  const [issueTypes, setIssueTypes] = useState([]);
  const [description, setDescription] = useState('');
  const [rating, setRating] = useState('');

  const issueTypeOptions = [
    'App not opening / crashing',
    'Login / account issues',
    'Course materials problem',
    'Chat / messaging issue',
    'Career centre issue',
    'Velli / AI assistant',
    'Slow performance',
    'UI / design feedback',
    'Other',
  ];

  const toggleIssueType = (type) => {
    if (issueTypes.includes(type)) {
      setIssueTypes(issueTypes.filter((t) => t !== type));
    } else {
      setIssueTypes([...issueTypes, type]);
    }
  };

  const handleSubmit = async () => {
    if (issueTypes.length === 0) {
      Alert.alert('Required', 'Please select at least one issue type.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Required', 'Please describe your issue in detail.');
      return;
    }
    if (!rating) {
      Alert.alert('Required', 'Please rate the app (1–5).');
      return;
    }

    setLoading(true);
    try {
      await addDoc(collection(db, 'concerns'), {
        issueTypes,
        description: description.trim(),
        rating: parseInt(rating, 10),
        status: 'new',
        submittedAt: Timestamp.now(),
        read: false,
      });

      Alert.alert('Thank you', "We've received your feedback and will review it soon.", [
        { text: 'OK', onPress: () => onBackPress && onBackPress() },
      ]);
    } catch (error) {
      console.error('Error submitting concern:', error);
      Alert.alert('Error', 'Could not submit. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title="Report a concern"
        subtitle="Private — reviewed by the GASSHUB team"
        onBack={onBackPress}
        navigation={navigation}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.introCard, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <View style={[styles.introStripe, { backgroundColor: th.accent }]} />
          <View style={styles.introBody}>
            <Text style={[styles.introTitle, { color: th.text }]}>{"We're listening"}</Text>
            <Text style={[styles.introText, { color: th.textMuted }]}>
              Share bugs, accessibility issues, or ideas. The more detail you add (device, screen, what you
              expected), the faster we can help.
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <Text style={[styles.cardHeading, { color: th.text }]}>{"What's going on?"}</Text>
          <Text style={[styles.cardHint, { color: th.textMuted }]}>Select all that apply</Text>
          <View style={styles.chipWrap}>
            {issueTypeOptions.map((type) => {
              const selected = issueTypes.includes(type);
              return (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.chip,
                    {
                      borderColor: selected ? th.accent : th.border,
                      backgroundColor: selected ? th.accentSoft : 'transparent',
                    },
                  ]}
                  onPress={() => toggleIssueType(type)}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={18}
                    color={selected ? th.accent : th.textMuted}
                    style={styles.chipIcon}
                  />
                  <Text style={[styles.chipLabel, { color: th.text }]} numberOfLines={2}>
                    {type}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <Text style={[styles.cardHeading, { color: th.text }]}>Details</Text>
          <Text style={[styles.cardHint, { color: th.textMuted }]}>Required — be as specific as you can</Text>
          <TextInput
            style={[
              styles.textArea,
              {
                color: th.text,
                borderColor: th.border,
                backgroundColor: isDarkMode ? 'rgba(255,255,255,0.04)' : '#f8fafc',
              },
            ]}
            multiline
            numberOfLines={6}
            value={description}
            onChangeText={setDescription}
            placeholder="What happened, when, and what did you expect instead?"
            placeholderTextColor={th.textMuted}
            textAlignVertical="top"
          />
          <Text style={[styles.charCount, { color: th.textMuted }]}>{description.length} characters</Text>
        </View>

        <View style={[styles.card, { backgroundColor: th.surfaceElevated, borderColor: th.border }]}>
          <Text style={[styles.cardHeading, { color: th.text }]}>Overall app rating</Text>
          <Text style={[styles.cardHint, { color: th.textMuted }]}>Tap a star (1 = poor, 5 = excellent)</Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((num) => {
              const filled = parseInt(rating, 10) >= num;
              return (
                <TouchableOpacity
                  key={num}
                  style={[
                    styles.starBtn,
                    { borderColor: th.border, backgroundColor: filled ? th.accentSoft : 'transparent' },
                  ]}
                  onPress={() => setRating(String(num))}
                  accessibilityLabel={`${num} stars`}
                >
                  <Text style={[styles.starGlyph, filled && { color: '#f59e0b' }]}>★</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.submitBtn,
            { backgroundColor: th.accent, opacity: loading ? 0.65 : 1 },
          ]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.88}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitBtnText}>Submit</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 36 },
  introCard: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginTop: 12,
    marginBottom: 16,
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
  introStripe: { width: 3 },
  introBody: { flex: 1, padding: 16 },
  introTitle: { fontSize: 17, fontWeight: '800', marginBottom: 8, letterSpacing: -0.2 },
  introText: { fontSize: 14, lineHeight: 21, fontWeight: '500' },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  cardHeading: { fontSize: 16, fontWeight: '800', letterSpacing: -0.1 },
  cardHint: { fontSize: 13, fontWeight: '500', marginTop: 4, marginBottom: 14 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '48%',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  chipIcon: { marginRight: 8 },
  chipLabel: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    minHeight: 140,
    fontSize: 15,
    lineHeight: 22,
  },
  charCount: { fontSize: 12, textAlign: 'right', marginTop: 8, fontWeight: '500' },
  starsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  starBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starGlyph: { fontSize: 26, color: '#cbd5e1', fontWeight: '700' },
  submitBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

export default ReportConcern;

import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform, Linking, Dimensions, Pressable, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { APP_SHELL } from '../theme/appShellTheme';
import AppScreenHeader from '../components/AppScreenHeader';
import { useSkillDevelopment } from '../hooks/useFirestoreData';
import ResumeBuildingScreen from './ResumeBuildingScreen';
import InternshipBoardScreen from './InternshipBoardScreen';
import JobOpportunitiesScreen from './JobOpportunitiesScreen';
import { useMainTabBarScrollReporter } from '../contexts/MainTabBarScrollContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/** Ionicon names align with gasshub-admin `AdminLayout.jsx` (Sparkles, FileText, IdBadge, Briefcase). */
const CAREER_HUB_ITEMS = [
  { tab: 'skills', iconName: 'sparkles-outline', title: 'Skills', subtitle: 'Development' },
  { tab: 'resume', iconName: 'document-text-outline', title: 'Resume', subtitle: 'Building' },
  { tab: 'internships', iconName: 'id-card-outline', title: 'Internship', subtitle: 'Opportunities' },
  { tab: 'jobs', iconName: 'briefcase-outline', title: 'Jobs', subtitle: 'Opportunities' },
];

const CareersScreen = ({ navigation, onBackPress }) => {
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState('home');

  // Function to go back to home screen
  const goHome = () => {
    setActiveTab('home');
  };

  // Placeholder for the different sections
  const renderContent = () => {
    switch(activeTab) {
      case 'skills':
        // Render the skill development content inline instead of navigating
        return <SkillsDevelopmentContent goBack={goHome} />;
      case 'resume':
        return <ResumeBuildingContent goBack={goHome} />;
      case 'internships':
        return <InternshipOpportunitiesContent goBack={goHome} />;
      case 'jobs':
        return <JobOpportunitiesContent goBack={goHome} />;
      default:
        return <HomeContent setActiveTab={setActiveTab} />;
    }
  };

  // Update the header title based on active tab
  const getHeaderTitle = () => {
    switch(activeTab) {
      case 'skills':
        return 'Skill Development';
      case 'resume':
        return 'Resume Building';
      case 'internships':
        return 'Internship Opportunities';
      case 'jobs':
        return 'Job Opportunities';
      default:
        return 'Career Centre';
    }
  };

  // Update the back button behavior based on active tab
  const handleBackPress = () => {
    if (activeTab !== 'home') {
      goHome(); // Go back to home if we're in a section
    } else {
      onBackPress(); // Otherwise, go back to previous screen
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title={getHeaderTitle()}
        subtitle={activeTab === 'home' ? 'Resources and opportunities' : 'Career hub — back returns to sections'}
        onBack={handleBackPress}
        navigation={navigation}
      />
      {renderContent()}
    </View>
  );
};

// Circular Badge Component
const CircularBadge = ({ text, style, showLike = false }) => {
  return (
    <View style={[styles.circularBadge, style]}>
      {showLike && <Text style={styles.likeIcon}>🤍</Text>}
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
};

/**
 * Career hub tile — visually identical to the dashboard `QuickTile`:
 * hairline outer border, surfaceElevated background, 3px accent stripe on the left,
 * accent-soft icon ring, title + subtitle. Two per row.
 */
const CareerHubTile = ({ iconName, title, subtitle, onPress, isDarkMode }) => {
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const scale = React.useRef(new Animated.Value(1)).current;
  const onPressIn = () => Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      android_ripple={{ color: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }}
      style={styles.hubTilePressable}
      accessibilityRole="button"
      accessibilityLabel={`${title} ${subtitle}`}
    >
      <Animated.View
        style={[
          styles.hubTileCard,
          {
            transform: [{ scale }],
            backgroundColor: th.surfaceElevated,
            borderColor: th.border,
            shadowColor: '#000',
          },
        ]}
      >
        <View style={[styles.hubTileInner, { borderLeftColor: th.accent }]}>
          <View style={[styles.hubTileIconWrap, { backgroundColor: th.accentSoft }]}>
            <Ionicons name={iconName} size={22} color={th.accent} />
          </View>
          <Text style={[styles.hubTileTitle, { color: th.text }]}>{title}</Text>
          {!!subtitle && (
            <Text style={[styles.hubTileSub, { color: th.textMuted }]} numberOfLines={2}>
              {subtitle}
            </Text>
          )}
        </View>
      </Animated.View>
    </Pressable>
  );
};

// Home — 2-column grid of hub tiles, matching dashboard quick access
const HomeContent = ({ setActiveTab }) => {
  const { isDarkMode } = useTheme();
  const tabBarVerticalScroll = useMainTabBarScrollReporter();
  const onShellVerticalScroll = useCallback(
    (e) => {
      tabBarVerticalScroll?.onVerticalScroll?.(e);
    },
    [tabBarVerticalScroll]
  );

  return (
    <View style={styles.homeContainer}>
      <ScrollView
        style={styles.verticalScrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={onShellVerticalScroll}
        scrollEventThrottle={16}
      >
        <View style={styles.hubGrid}>
          {CAREER_HUB_ITEMS.map((item) => (
            <CareerHubTile
              key={item.tab}
              iconName={item.iconName}
              title={item.title}
              subtitle={item.subtitle}
              isDarkMode={isDarkMode}
              onPress={() => setActiveTab(item.tab)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

// Skills Development Content
const SkillsDevelopmentContent = ({ goBack }) => {
  const { colors, isDarkMode } = useTheme();
  const tabBarVerticalScroll = useMainTabBarScrollReporter();
  const onShellVerticalScroll = useCallback(
    (e) => {
      tabBarVerticalScroll?.onVerticalScroll?.(e);
    },
    [tabBarVerticalScroll]
  );

  // Get skill development data from Firestore - no fallback
  const { skills: skillDevData, loading: skillDevLoading, error: skillDevError } = useSkillDevelopment();
  
  // Use Firestore data exclusively
  const courses = (!skillDevLoading && !skillDevError && skillDevData && skillDevData.length > 0) ? skillDevData : [];
  
  const openURL = (url) => {
    if (url) {
      Linking.openURL(url);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={{ flex: 1, padding: 20 }}
        showsVerticalScrollIndicator={false}
        onScroll={onShellVerticalScroll}
        scrollEventThrottle={16}
      >
        <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.text, marginBottom: 10, textAlign: 'center' }}>
          Skill Development
        </Text>
        <Text style={{ fontSize: 16, fontWeight: '400', lineHeight: 22, color: colors.textSecondary, marginBottom: 20, textAlign: 'center' }}>
          Curated online courses for department-specific skill enhancement
        </Text>

        {skillDevLoading ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16 }}>Loading courses...</Text>
          </View>
        ) : courses.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16, textAlign: 'center' }}>
              No information available yet{String.fromCharCode(10)}Please check later
            </Text>
          </View>
        ) : (
          courses.map(course => (
          <View 
            key={course.course_id} 
            style={{
              backgroundColor: isDarkMode ? '#334155' : '#EBF8FF',
              borderRadius: 12,
              padding: 15,
              marginBottom: 15,
              borderWidth: 1,
              borderColor: isDarkMode ? '#475569' : '#FFFFFF'
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: 'bold', color: isDarkMode ? '#F1F5F9' : '#1E293B', marginBottom: 5 }}>
                  {course.title}
                </Text>
                <Text style={{ fontSize: 14, color: colors.primary, marginBottom: 8 }}>
                  {course.platform}
                </Text>
                <Text style={{ fontSize: 14, color: isDarkMode ? '#CBD5E1' : '#334155', marginBottom: 10, lineHeight: 20 }}>
                  {course.description}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
                  {course.category.map((cat, index) => (
                    <View 
                      key={index} 
                      style={{
                        backgroundColor: isDarkMode ? '#475569' : '#EBF8FF',
                        borderRadius: 20,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        marginRight: 8,
                        marginBottom: 5
                      }}
                    >
                      <Text style={{ fontSize: 12, color: isDarkMode ? '#E2E8F0' : '#475569' }}>
                        {cat}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
              {course.featured && (
                <CircularBadge text="FEATURED" style={{ 
                  position: 'absolute', 
                  top: 10, 
                  right: 10,
                  backgroundColor: '#F59E0B'
                }} />
              )}
            </View>
            
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={{ fontSize: 12, color: isDarkMode ? '#94A3B8' : '#64748B' }}>
                  Duration: {course.duration} • Level: {course.level}
                </Text>
                <Text style={{ fontSize: 14, fontWeight: 'bold', color: course.is_free ? '#10B981' : colors.primary, marginTop: 3 }}>
                  {course.is_free ? 'FREE' : course.cost}
                </Text>
              </View>
              <TouchableOpacity 
                style={{ backgroundColor: colors.primary, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 8 }}
                onPress={() => openURL(course.link || course.courseUrl || course.url)}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 }}>Enroll</Text>
              </TouchableOpacity>
            </View>
          </View>
        )))}
      </ScrollView>
    </View>
  );
};

// Resume Building Content - now using the dedicated screen component
const ResumeBuildingContent = ({ goBack }) => {
  return <ResumeBuildingScreen onBackPress={goBack} showHeader={false} />;
};

// Internship Opportunities Content - now using the dedicated screen component
const InternshipOpportunitiesContent = ({ goBack }) => {
  return <InternshipBoardScreen onBackPress={goBack} showHeader={false} />;
};

// Job Opportunities Content - now using the dedicated screen component
const JobOpportunitiesContent = ({ goBack }) => {
  return <JobOpportunitiesScreen onBackPress={goBack} showHeader={false} />;
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 0,
  },
  homeContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: 'transparent',
  },
  // Vertical Scroll Container
  verticalScrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 30,
  },
  /** 2-per-row grid mirroring DashboardScreen.styles.quickGrid (width - 52)/2 with 14px row gap. */
  hubGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  hubTilePressable: {
    width: (SCREEN_WIDTH - 52) / 2,
    marginBottom: 14,
  },
  hubTileCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    ...Platform.select({
      android: { elevation: 2 },
      default: {},
    }),
  },
  hubTileInner: {
    minHeight: 118,
    padding: 14,
    paddingLeft: 12,
    borderLeftWidth: 3,
  },
  hubTileIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  hubTileTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  hubTileSub: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  likeIcon: {
    color: '#FFFFFF',
    fontSize: 16,
    marginRight: 5,
  },
  badgeX: {
    color: '#FF0000',
    fontSize: 14,
    fontWeight: 'bold',
    marginRight: 5,
  },
  badgeText: {
    color: '#FF0000',
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  // Circular Badge Styles
  circularBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#FF0000',
    borderRadius: 25,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    zIndex: 5,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  sectionHeader: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  sectionDescription: {
    fontSize: 16,
    opacity: 0.7,
  },
  contentScroll: {
    flex: 1,
    padding: 20,
  },
  contentText: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 15,
  },
});

export default CareersScreen;
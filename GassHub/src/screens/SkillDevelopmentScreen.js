import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import AppScreenHeader from '../components/AppScreenHeader';
import { useSkillDevelopment } from '../hooks/useFirestoreData';
import VerticalFeedCard from '../components/VerticalFeedCard';

const SkillDevelopmentScreen = ({ navigation, onBackPress }) => {
  const { colors, isDarkMode } = useTheme();
  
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
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title="Skill Development"
        subtitle="Courses and resources"
        onBack={onBackPress}
        navigation={navigation}
      />

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.subtitle, { color: colors.textSecondary, marginBottom: 20, textAlign: 'center' }]}>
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
          courses.map((course, idx) => (
            <VerticalFeedCard
              key={course.course_id || course.id || `skill-${idx}`}
              isDarkMode={isDarkMode}
              sectionLabel="SKILL DEVELOPMENT"
              headerText={course.title}
              title={course.title}
              description={course.description}
              imageUrl={course.imageUrl || course.bannerImage || course.headerImage || ''}
              chips={Array.isArray(course.category) ? course.category : []}
              badgeText={course.featured ? 'FEATURED' : ''}
              metaLines={[
                `Platform: ${course.platform || 'N/A'}`,
                `Duration: ${course.duration || 'N/A'} • Level: ${course.level || 'N/A'}`,
                course.is_free ? 'FREE' : (course.cost || ''),
              ].filter(Boolean)}
              actionLabel="Enroll"
              onAction={() => openURL(course.link || course.courseUrl || course.url)}
              reactionSeed={idx + 1}
            />
          )))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 22,
  },
});

export default SkillDevelopmentScreen;
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, ActivityIndicator } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import AppScreenHeader from '../components/AppScreenHeader';
import { useJobOpportunities } from '../hooks/useFirestoreData';
import VerticalFeedCard from '../components/VerticalFeedCard';

const JobOpportunitiesScreen = ({ navigation, onBackPress, showHeader = true }) => {
  const { colors, isDarkMode } = useTheme();

  // Get job opportunities data from Firestore - no fallback
  const { jobs: firestoreJobs, loading, error } = useJobOpportunities();
  
  // Use Firestore data exclusively
  const jobs = (!loading && !error && firestoreJobs && firestoreJobs.length > 0) ? firestoreJobs : [];

  const openURL = (url) => {
    if (url) {
      Linking.openURL(url);
    }
  };

  // Show loading indicator while fetching data from Firestore
  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>        
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {showHeader && (
        <AppScreenHeader
          title="Job Opportunities"
          subtitle="Graduate and alumni roles"
          onBack={onBackPress}
          navigation={navigation}
        />
      )}

      <ScrollView style={[styles.content, !showHeader && { paddingTop: 20 }]} showsVerticalScrollIndicator={false}>
        <Text style={[styles.subtitle, { color: colors.textSecondary, marginBottom: 20, textAlign: 'center' }]}>
          Full-time job listings for graduates/alumni
        </Text>

        {jobs.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16, textAlign: 'center' }}>
              No information available yet{String.fromCharCode(10)}Please check later
            </Text>
          </View>
        ) : (
          jobs.map((job, idx) => (
            <VerticalFeedCard
              key={job.job_id || job.id || `job-${idx}`}
              isDarkMode={isDarkMode}
              sectionLabel="JOBS"
              headerText={job.title}
              title={job.title}
              description={job.description}
              imageUrl={job.imageUrl || job.bannerImage || job.headerImage || ''}
              chips={[
                ...(Array.isArray(job.requirements) ? job.requirements.slice(0, 3) : []),
                ...(Array.isArray(job.benefits) ? job.benefits.slice(0, 2) : []),
              ]}
              badgeText={job.is_urgent ? 'URGENT' : ''}
              metaLines={[
                `${job.company || 'N/A'} • ${job.location || 'N/A'}`,
                `${job.salary_range || ''}`.trim(),
                `Experience: ${job.experience_level || 'N/A'} • Type: ${job.job_type || 'N/A'}`,
                `Deadline: ${job.deadline || 'N/A'}`,
              ].filter(Boolean)}
              actionLabel="Apply"
              onAction={() => openURL(job.applyLink || job.apply_link)}
              reactionSeed={idx + 3}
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

export default JobOpportunitiesScreen;
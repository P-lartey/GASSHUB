import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import AppScreenHeader from '../components/AppScreenHeader';
import { useInternships } from '../hooks/useFirestoreData';
import VerticalFeedCard from '../components/VerticalFeedCard';

const InternshipBoardScreen = ({ navigation, onBackPress, showHeader = true }) => {
  const { colors, isDarkMode } = useTheme();
  
  // Get internship board data from Firestore
  const { internships: internshipData, loading: internshipLoading, error: internshipError } = useInternships();
  
  // Use Firestore data exclusively - no fallback
  const internships = (!internshipLoading && !internshipError && internshipData && internshipData.length > 0) ? internshipData : [];

  const openURL = (url) => {
    if (url) {
      Linking.openURL(url);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {showHeader && (
        <AppScreenHeader
          title="Internship Board"
          subtitle="Opportunities and applications"
          onBack={onBackPress}
          navigation={navigation}
        />
      )}

      <ScrollView style={[styles.content, !showHeader && { paddingTop: 20 }]} showsVerticalScrollIndicator={false}>
        <Text style={[styles.subtitle, { color: colors.textSecondary, marginBottom: 20, textAlign: 'center' }]}>
          Current internship opportunities with application details
        </Text>

        {internshipLoading ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16 }}>Loading internships...</Text>
          </View>
        ) : internships.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16, textAlign: 'center' }}>
              No information available yet{String.fromCharCode(10)}Please check later
            </Text>
          </View>
        ) : (
          internships.map((internship, idx) => (
            <VerticalFeedCard
              key={internship.internship_id || internship.id || `intern-${idx}`}
              isDarkMode={isDarkMode}
              sectionLabel="INTERNSHIP"
              headerText={internship.title}
              title={internship.title}
              description={internship.description}
              imageUrl={internship.imageUrl || internship.bannerImage || internship.headerImage || ''}
              chips={Array.isArray(internship.requirements) ? internship.requirements : []}
              badgeText={internship.is_featured ? 'FEATURED' : ''}
              metaLines={[
                internship.company ? `${internship.company} • ${internship.location || 'N/A'}` : internship.location,
                `Duration: ${internship.duration || 'N/A'} • Stipend: ${internship.stipend || 'N/A'}`,
                `Deadline: ${internship.deadline || 'N/A'}`,
              ].filter(Boolean)}
              actionLabel="Apply"
              onAction={() => openURL(internship.applyLink || internship.apply_link)}
              reactionSeed={idx + 2}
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

export default InternshipBoardScreen;
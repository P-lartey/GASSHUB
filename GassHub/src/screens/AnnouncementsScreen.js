import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl, Linking, Alert, ActivityIndicator } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import AppScreenHeader from '../components/AppScreenHeader';
import { useAnnouncements } from '../hooks/useFirestoreData';
import VerticalFeedCard from '../components/VerticalFeedCard';
import { useMainTabBarScrollReporter } from '../contexts/MainTabBarScrollContext';

// Announcements come exclusively from Firestore via useAnnouncements().
// No mock/fallback data — when there are no announcements the empty state is shown.

// Helper function to format dates
const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Priority badge component
const PriorityBadge = ({ priority, isDarkMode }) => {
  const priorityStyles = {
    emergency: { backgroundColor: '#DC2626', text: 'EMERGENCY' },
    high: { backgroundColor: '#EA580C', text: 'HIGH' },
    medium: { backgroundColor: '#CA8A04', text: 'MEDIUM' },
    low: { backgroundColor: '#65A30D', text: 'LOW' }
  };

  const style = priorityStyles[priority] || priorityStyles.low;

  return (
    <View style={[styles.priorityBadge, { backgroundColor: style.backgroundColor }]}>
      <Text style={styles.priorityText}>{style.text}</Text>
    </View>
  );
};

// Category badge component
const CategoryBadge = ({ category, isDarkMode }) => {
  const categoryStyles = {
    general: { backgroundColor: '#94A3B8', text: 'General' },
    urgent: { backgroundColor: '#DC2626', text: 'Urgent' },
    event: { backgroundColor: '#0D9488', text: 'Event' },
    academic: { backgroundColor: '#4338CA', text: 'Academic' },
    administrative: { backgroundColor: '#7E22CE', text: 'Admin' }
  };

  const style = categoryStyles[category] || categoryStyles.general;

  return (
    <View style={[styles.categoryBadge, { backgroundColor: style.backgroundColor }]}>
      <Text style={styles.categoryText}>{style.text}</Text>
    </View>
  );
};

// Attachment item component
const AttachmentItem = ({ attachment }) => {
  const handleAttachmentPress = () => {
    Alert.alert(
      'Open Attachment',
      `Would you like to open ${attachment.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open', onPress: () => Linking.openURL(attachment.url) }
      ]
    );
  };

  return (
    <TouchableOpacity 
      style={styles.attachmentItem}
      onPress={handleAttachmentPress}
    >
      <Text style={styles.attachmentIcon}>
        {attachment.type === 'pdf' ? '📄' : attachment.type === 'image' ? '🖼️' : '📎'}
      </Text>
      <View style={styles.attachmentInfo}>
        <Text style={styles.attachmentName}>{attachment.name}</Text>
        <Text style={styles.attachmentSize}>{attachment.size}</Text>
      </View>
      <Text style={styles.downloadIcon}>⬇️</Text>
    </TouchableOpacity>
  );
};

// Main Announcements Screen Component
const AnnouncementsScreen = ({ onBackPress, navigation }) => {
  const { colors, isDarkMode } = useTheme();
  
  // Get announcements from Firestore with error handling
  const announcementsHookResult = useAnnouncements();
  const firestoreAnnouncements = announcementsHookResult?.announcements || [];
  const announcementsLoading = announcementsHookResult?.loading || false;
  const announcementsError = announcementsHookResult?.error || null;

  // Use Firestore data exclusively — no mock fallback.
  const announcements = firestoreAnnouncements;
  
  const [refreshing, setRefreshing] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  const [showDetail, setShowDetail] = useState(false);

  const tabBarVerticalScroll = useMainTabBarScrollReporter();
  const onShellVerticalScroll = useCallback(
    (e) => {
      tabBarVerticalScroll?.onVerticalScroll?.(e);
    },
    [tabBarVerticalScroll]
  );

  // Handle refresh
  const onRefresh = () => {
    setRefreshing(true);
    // In a real app, we would refresh the Firestore data here
    // For now, we'll just simulate a refresh
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
  };



  const handleAnnouncementPress = (announcement) => {
    setSelectedAnnouncement(announcement);
    setShowDetail(true);
  };

  const closeDetail = () => {
    setShowDetail(false);
    setSelectedAnnouncement(null);
  };

  // Separate pinned and regular announcements
  const pinnedAnnouncements = announcements.filter(a => a.is_pinned);
  const regularAnnouncements = announcements.filter(a => !a.is_pinned);

  // Render detail view
  if (showDetail && selectedAnnouncement) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <AppScreenHeader
          title="Announcement"
          subtitle="Details"
          onBack={closeDetail}
          navigation={navigation}
        />

        <ScrollView 
          style={styles.detailContent}
          showsVerticalScrollIndicator={false}
          onScroll={onShellVerticalScroll}
          scrollEventThrottle={16}
        >
          {/* Priority and category badges */}
          <View style={styles.detailBadges}>
            <PriorityBadge priority={selectedAnnouncement.priority} isDarkMode={isDarkMode} />
            <CategoryBadge category={selectedAnnouncement.category} isDarkMode={isDarkMode} />
          </View>

          {/* Title */}
          <Text style={[
            styles.detailTitle, 
            { color: isDarkMode ? '#F1F5F9' : '#1E293B' }
          ]}>
            {selectedAnnouncement.title}
          </Text>

          {/* Author and date */}
          <View style={styles.detailAuthorSection}>
            <Text style={[
              styles.detailAuthorName, 
              { color: isDarkMode ? '#94A3B8' : '#64748B' }
            ]}>
              By {selectedAnnouncement.author_name}
            </Text>
            <Text style={[
              styles.detailPublishDate, 
              { color: isDarkMode ? '#94A3B8' : '#64748B' }
            ]}>
              Published: {formatDate(selectedAnnouncement.publish_date)}
            </Text>
            {selectedAnnouncement.expiry_date && (
              <Text style={[
                styles.detailExpiryDate, 
                { color: isDarkMode ? '#94A3B8' : '#64748B' }
              ]}>
                Expires: {formatDate(selectedAnnouncement.expiry_date)}
              </Text>
            )}
          </View>

          {/* Content */}
          <Text style={[
            styles.detailContentText, 
            { color: isDarkMode ? '#CBD5E1' : '#334155' }
          ]}>
            {selectedAnnouncement.content}
          </Text>

          {/* Attachments */}
          {selectedAnnouncement.attachments && selectedAnnouncement.attachments.length > 0 && (
            <View style={styles.attachmentsSection}>
              <Text style={[
                styles.attachmentsTitle, 
                { color: isDarkMode ? '#F1F5F9' : '#1E293B' }
              ]}>
                Attachments
              </Text>
              {selectedAnnouncement.attachments.map((attachment, index) => (
                <AttachmentItem key={index} attachment={attachment} />
              ))}
            </View>
          )}

          {/* Stats */}
          <View style={styles.statsSection}>
            <Text style={[
              styles.statsText, 
              { color: isDarkMode ? '#94A3B8' : '#64748B' }
            ]}>
              👁️ {selectedAnnouncement.read_count} views
            </Text>
            {selectedAnnouncement.allow_comments && (
              <Text style={[
                styles.statsText, 
                { color: isDarkMode ? '#94A3B8' : '#64748B' }
              ]}>
                💬 Comments enabled
              </Text>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  // Render list view
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title="Announcements"
        subtitle="Updates and notices"
        onBack={onBackPress}
        navigation={navigation}
      />

      <ScrollView 
        style={styles.content}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
        onScroll={onShellVerticalScroll}
        scrollEventThrottle={16}
      >
        {/* Pinned announcements section */}
        {pinnedAnnouncements.length > 0 && (
          <View style={styles.section}>
            <Text style={[
              styles.sectionTitle, 
              { color: isDarkMode ? '#F1F5F9' : '#1E293B' }
            ]}>
              🔴 Important Announcements
            </Text>
            {pinnedAnnouncements.map((announcement) => (
              <View key={announcement.id}>
              <VerticalFeedCard
                key={announcement.id}
                isDarkMode={isDarkMode}
                sectionLabel="ANNOUNCEMENT"
                headerText={announcement.title}
                title={announcement.title}
                description={announcement.content}
                imageUrl={announcement.headerImage || announcement.imageUrl || announcement.bannerImage || ''}
                metaLines={[
                  `By ${announcement.author_name || 'Admin'}`,
                  `Published: ${formatDate(announcement.publish_date)}`,
                  announcement.attachments?.length
                    ? `📎 ${announcement.attachments.length} attachment${announcement.attachments.length > 1 ? 's' : ''}`
                    : '',
                ].filter(Boolean)}
                badgeText={announcement.is_pinned ? 'PINNED' : (announcement.priority || '').toUpperCase()}
                actionLabel="Open"
                onAction={() => handleAnnouncementPress(announcement)}
              />
              </View>
            ))}
          </View>
        )}

        {/* Regular announcements section */}
        {regularAnnouncements.length > 0 && (
          <View style={styles.section}>
            <Text style={[
              styles.sectionTitle, 
              { color: isDarkMode ? '#F1F5F9' : '#1E293B' }
            ]}>
              📢 Latest Updates
            </Text>
            {regularAnnouncements.map((announcement) => (
              <View key={announcement.id}>
              <VerticalFeedCard
                key={announcement.id}
                isDarkMode={isDarkMode}
                sectionLabel="ANNOUNCEMENT"
                headerText={announcement.title}
                title={announcement.title}
                description={announcement.content}
                imageUrl={announcement.headerImage || announcement.imageUrl || announcement.bannerImage || ''}
                metaLines={[
                  `By ${announcement.author_name || 'Admin'}`,
                  `Published: ${formatDate(announcement.publish_date)}`,
                  announcement.attachments?.length
                    ? `📎 ${announcement.attachments.length} attachment${announcement.attachments.length > 1 ? 's' : ''}`
                    : '',
                ].filter(Boolean)}
                badgeText={(announcement.priority || '').toUpperCase()}
                actionLabel="Open"
                onAction={() => handleAnnouncementPress(announcement)}
              />
              </View>
            ))}
          </View>
        )}

        {/* Empty state */}
        {announcements.length === 0 && (
          announcementsLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.emptyStateText, { color: isDarkMode ? '#94A3B8' : '#64748B', marginTop: 12 }]}>
                Loading announcements...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={{ fontSize: 44, marginBottom: 12 }}>📢</Text>
              <Text style={[
                styles.emptyStateTitle,
                { color: isDarkMode ? '#F1F5F9' : '#1E293B' }
              ]}>
                No announcements yet
              </Text>
              <Text style={[
                styles.emptyStateText,
                { color: isDarkMode ? '#94A3B8' : '#64748B', textAlign: 'center', paddingHorizontal: 30, lineHeight: 20 }
              ]}>
                There are no announcements to display right now.{'\n'}New updates and notices will appear here.
              </Text>
            </View>
          )
        )}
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
    paddingHorizontal: 20,
  },
  detailContent: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
    marginTop: 10,
  },
  announcementCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  pinnedIndicator: {
    marginBottom: 8,
  },
  pinnedText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#DC2626',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  announcementTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    flex: 1,
    paddingRight: 10,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  authorSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  authorName: {
    fontSize: 12,
    fontWeight: '600',
  },
  publishDate: {
    fontSize: 12,
  },
  announcementPreview: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  footerSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  attachmentCount: {
    fontSize: 12,
  },
  detailBadges: {
    flexDirection: 'row',
    gap: 10,
    marginVertical: 15,
  },
  detailTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  detailAuthorSection: {
    marginBottom: 20,
  },
  detailAuthorName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 5,
  },
  detailPublishDate: {
    fontSize: 12,
    marginBottom: 2,
  },
  detailExpiryDate: {
    fontSize: 12,
  },
  detailContentText: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 20,
  },
  attachmentsSection: {
    marginBottom: 20,
  },
  attachmentsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  attachmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    marginBottom: 8,
  },
  attachmentIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  attachmentInfo: {
    flex: 1,
  },
  attachmentName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  attachmentSize: {
    fontSize: 12,
    color: '#64748B',
  },
  downloadIcon: {
    fontSize: 16,
  },
  statsSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  statsText: {
    fontSize: 12,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  emptyStateText: {
    fontSize: 14,
  },
});

export default AnnouncementsScreen;
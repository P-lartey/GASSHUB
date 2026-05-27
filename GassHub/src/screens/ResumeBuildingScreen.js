import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Modal } from 'react-native';
import WebView from 'react-native-webview';
import { useTheme } from '../theme/ThemeContext';
import AppScreenHeader from '../components/AppScreenHeader';
import { useResumeBuilding } from '../hooks/useFirestoreData';
import VerticalFeedCard from '../components/VerticalFeedCard';

const ResumeBuildingScreen = ({ navigation, onBackPress, showHeader = true }) => {
  const { colors, isDarkMode } = useTheme();
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedVideoUrl, setSelectedVideoUrl] = useState('');
  
  // Get resume building data from Firestore - no fallback
  const { resources: resumeData, loading: resumeLoading, error: resumeError } = useResumeBuilding();
  
  // Use Firestore data exclusively
  const resumeResources = (!resumeLoading && !resumeError && resumeData && resumeData.length > 0) ? resumeData : [];

  const openURL = (url) => {
    if (url) {
      Linking.openURL(url);
    }
  };

  const openVideoModal = (videoUrl) => {
    setSelectedVideoUrl(videoUrl);
    setModalVisible(true);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {showHeader && (
        <AppScreenHeader
          title="Resume Building"
          subtitle="Video tutorials and tools"
          onBack={onBackPress}
          navigation={navigation}
        />
      )}

      <ScrollView style={[styles.content, !showHeader && { paddingTop: 20 }]} showsVerticalScrollIndicator={false}>
        <Text style={[styles.subtitle, { color: colors.textSecondary, marginBottom: 20, textAlign: 'center' }]}>
          Video tutorials + external resume builder links
        </Text>

        {resumeLoading ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16 }}>Loading resources...</Text>
          </View>
        ) : resumeResources.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 16, textAlign: 'center' }}>
              No information available yet{String.fromCharCode(10)}Please check later
            </Text>
          </View>
        ) : (
          resumeResources.map((resource, idx) => (
            <VerticalFeedCard
              key={resource.resource_id || resource.id || `resume-${idx}`}
              isDarkMode={isDarkMode}
              sectionLabel="RESUME"
              title={resource.title}
              description={resource.description}
              imageUrl={resource.imageUrl || resource.bannerImage || resource.headerImage || ''}
              metaLines={[
                `Type: ${(resource.type || 'resource').toUpperCase()}`,
                `By ${resource.author || 'N/A'} • ${resource.category || 'General'}`,
              ]}
              actionLabel={resource.type === 'video' ? 'Watch' : resource.type === 'tool' ? 'Open Tool' : 'Download'}
              onAction={() => {
                if (resource.type === 'video') openVideoModal(resource.url);
                else openURL(resource.url || resource.file_url || resource.fileUrl);
              }}
              reactionSeed={idx + 1}
            />
          )))}
      </ScrollView>

      {/* Video Modal */}
      <Modal
        animationType="slide"
        transparent={false}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 60 }}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Career Development Video</Text>
            <TouchableOpacity 
              style={{ padding: 8 }}
              onPress={() => setModalVisible(false)}
            >
              <Text style={[styles.backButtonText, { color: colors.text, fontSize: 18 }]}>✕</Text>
            </TouchableOpacity>
          </View>
          
          <View style={{ flex: 1 }}>
            <WebView
              source={{ uri: selectedVideoUrl }}
              style={{ flex: 1 }}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              allowsFullscreenVideo={true}
            />
          </View>
          
          <View style={{ padding: 20 }}>
            <TouchableOpacity
              style={{ padding: 15, alignItems: 'center', marginTop: 10 }}
              onPress={() => setModalVisible(false)}
            >
              <Text style={[styles.backButtonText, { color: colors.text }]}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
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

export default ResumeBuildingScreen;
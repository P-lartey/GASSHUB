import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';

/** Matches campus chat "My privates" pill (`ChatScreen` privatePill / privatePillTxt). */
const PRIVATE_PILL_ACCENT = '#1d9bf0';
const PRIVATE_PILL_BG = 'rgba(29,155,240,0.18)';

/**
 * Modern File Preview Card Component
 * Inspired by Google's document/invoice viewer design
 * 
 * Features:
 * - Document preview area with rounded corners
 * - Dark info bar with file details and actions
 * - Hover effects and smooth animations
 * - Reusable for all file types (PDF, images, documents)
 */
const FilePreviewCard = ({
  file,
  onPress,
  onDownload,
  onCloudAction,
  isDarkMode = false,
  /** Tighter layout for inline chat bubbles */
  compact = false,
  /** Set false to hide the cloud icon (e.g. chat only needs download) */
  showCloudButton = true,
}) => {
  // Determine file type icon and color
  const getFileTypeInfo = () => {
    const fileType = (file.fileType || '').toLowerCase();
    
    if (fileType === 'pdf') {
      return { icon: 'document-text', color: '#2563eb', label: 'PDF' };
    } else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileType)) {
      return { icon: 'image', color: '#34A853', label: 'Image' };
    } else if (['doc', 'docx'].includes(fileType)) {
      return { icon: 'document', color: '#4285F4', label: 'Word' };
    } else if (['ppt', 'pptx'].includes(fileType)) {
      return { icon: 'easel', color: '#FBBC05', label: 'PowerPoint' };
    } else if (['xls', 'xlsx'].includes(fileType)) {
      return { icon: 'grid', color: '#34A853', label: 'Excel' };
    } else if (['mp4', 'avi', 'mov'].includes(fileType)) {
      return { icon: 'videocam', color: '#EA4335', label: 'Video' };
    } else {
      return { icon: 'document-attach', color: '#5F6368', label: 'File' };
    }
  };

  const typeMeta = getFileTypeInfo();
  const fileInfo = compact ? { ...typeMeta, color: PRIVATE_PILL_ACCENT } : typeMeta;

  // Get preview image URL or use placeholder
  const previewUrl = file.previewUrl || file.url || file.thumbnail;
  const hasPreview = previewUrl && typeof previewUrl === 'string' && previewUrl.startsWith('http');
  
  // State for loading and errors
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // Format file size
  const formatFileSize = (size) => {
    if (!size || size === 'Unknown') return '—';
    return size;
  };
  
  // Check if file is PDF
  const isPDF = (file.fileType || '').toLowerCase() === 'pdf';
  
  // Check if file is an image
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes((file.fileType || '').toLowerCase());
  
  // Render preview based on file type
  const renderPreview = () => {
    if (!hasPreview) {
      return (
        <View style={[styles.placeholderPreview, { backgroundColor: isDarkMode ? '#2D2D2D' : '#F8F9FA' }]}>
          <Ionicons name={fileInfo.icon} size={48} color={fileInfo.color} />
          <Text style={[styles.placeholderText, { color: isDarkMode ? '#9CA3AF' : '#6B7280' }]}>
            No Preview Available
          </Text>
        </View>
      );
    }
    
    // For PDFs, use WebView with Google Docs Viewer
    if (isPDF) {
      return (
        <>
          {isLoading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={fileInfo.color} />
            </View>
          )}
          <WebView
            source={{ uri: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(previewUrl)}` }}
            style={styles.webview}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            onLoadStart={() => setIsLoading(true)}
            onLoadEnd={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setHasError(true);
            }}
            scrollEnabled={false}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            bounces={false}
          />
          {hasError && (
            <View style={[styles.placeholderPreview, { backgroundColor: isDarkMode ? '#2D2D2D' : '#F8F9FA' }]}>
              <Ionicons name="document-text-outline" size={48} color={fileInfo.color} />
              <Text style={[styles.placeholderText, { color: isDarkMode ? '#9CA3AF' : '#6B7280' }]}>
                PDF Preview Unavailable
              </Text>
              <Text style={[styles.hintText, { color: isDarkMode ? '#6B7280' : '#9CA3AF' }]}>
                Tap to open
              </Text>
            </View>
          )}
        </>
      );
    }
    
    // For images, use Image component
    if (isImage) {
      return (
        <>
          {isLoading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={fileInfo.color} />
            </View>
          )}
          <Image
            source={{ uri: previewUrl }}
            style={styles.previewImage}
            resizeMode="cover"
            onLoadStart={() => setIsLoading(true)}
            onLoadEnd={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setHasError(true);
            }}
          />
          {hasError && (
            <View style={[styles.placeholderPreview, { backgroundColor: isDarkMode ? '#2D2D2D' : '#F8F9FA' }]}>
              <Ionicons name="image-outline" size={48} color={fileInfo.color} />
              <Text style={[styles.placeholderText, { color: isDarkMode ? '#9CA3AF' : '#6B7280' }]}>
                Image Preview Unavailable
              </Text>
            </View>
          )}
        </>
      );
    }
    
    // For other file types (PPT, DOC, etc.), show icon with file info
    return (
      <View style={[styles.placeholderPreview, { backgroundColor: isDarkMode ? '#2D2D2D' : '#F8F9FA' }]}>
        <Ionicons name={fileInfo.icon} size={56} color={fileInfo.color} />
        <Text style={[styles.placeholderText, { color: isDarkMode ? '#9CA3AF' : '#6B7280', fontWeight: '600' }]}>
          {file.name || 'Document'}
        </Text>
        <Text style={[styles.hintText, { color: isDarkMode ? '#6B7280' : '#9CA3AF' }]}>
          {compact ? 'Tap to open' : `Tap to view ${fileInfo.label}`}
        </Text>
      </View>
    );
  };

  return (
    <TouchableOpacity
      style={[
        styles.cardContainer,
        isDarkMode && styles.cardContainerDark,
        compact && styles.cardContainerCompact,
      ]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      {/* Top Section - Preview Area */}
      <View style={[styles.previewSection, compact && styles.previewSectionCompact]}>
        {renderPreview()}

        {/* Subtle overlay gradient at bottom of preview */}
        <View style={styles.previewOverlay} />

        {!compact && !isPDF ? (
          <View style={[styles.typeBadge, { backgroundColor: fileInfo.color }]}>
            <Text style={styles.typeBadgeText}>{fileInfo.label}</Text>
          </View>
        ) : null}
      </View>

      {/* Bottom Section - File Info Bar */}
      <View
        style={[
          styles.infoBar,
          compact
            ? isDarkMode
              ? styles.infoBarCompactDark
              : styles.infoBarCompactLight
            : isDarkMode
              ? styles.infoBarDark
              : styles.infoBarLight,
        ]}
      >
        {/* Left Side - File Icon and Name */}
        <View style={styles.fileInfoLeft}>
          <View style={[styles.fileIconContainer, { backgroundColor: compact ? PRIVATE_PILL_BG : `${fileInfo.color}20` }]}>
            <Ionicons name={fileInfo.icon} size={20} color={fileInfo.color} />
          </View>
          
          <View style={styles.fileNameContainer}>
            <Text 
              style={[
                styles.fileName,
                compact ? styles.fileNameCompact : isDarkMode && styles.fileNameDark,
              ]}
              numberOfLines={1}
              ellipsizeMode={compact ? 'tail' : 'middle'}
            >
              {file.name || 'Untitled File'}
            </Text>
            {file.size && (
              <Text style={[styles.fileSize, compact ? (isDarkMode ? styles.fileSizeCompactDark : styles.fileSizeCompactLight) : isDarkMode && styles.fileSizeDark]}>
                {formatFileSize(file.size)}
              </Text>
            )}
          </View>
        </View>

        {/* Right Side - Action Icons */}
        <View style={styles.actionIcons}>
          {/* Download Button */}
          <TouchableOpacity
            style={styles.iconButton}
            onPress={(e) => {
              e.stopPropagation();
              onDownload && onDownload(file);
            }}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
          >
            <Ionicons 
              name="cloud-download-outline" 
              size={22} 
              color={compact ? PRIVATE_PILL_ACCENT : isDarkMode ? '#E5E7EB' : '#FFFFFF'} 
            />
          </TouchableOpacity>

          {showCloudButton ? (
            <TouchableOpacity
              style={styles.iconButton}
              onPress={(e) => {
                e.stopPropagation();
                onCloudAction && onCloudAction(file);
              }}
              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
            >
              <Ionicons
                name="cloud-outline"
                size={22}
                color={compact ? PRIVATE_PILL_ACCENT : isDarkMode ? '#E5E7EB' : '#FFFFFF'}
              />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  // Card Container
  cardContainer: {
    borderRadius: 18,
    overflow: 'hidden',
    marginVertical: 8,
    marginHorizontal: 4,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  cardContainerDark: {
    ...Platform.select({
      ios: {
        shadowOpacity: 0.3,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  cardContainerCompact: {
    marginVertical: 2,
    marginHorizontal: 0,
    alignSelf: 'stretch',
    width: '100%',
    minWidth: 0,
  },

  // Preview Section
  previewSection: {
    position: 'relative',
    height: 150,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    width: '100%',
    alignSelf: 'stretch',
  },
  previewSectionCompact: {
    height: 118,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  placeholderPreview: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  placeholderText: {
    fontSize: 14,
    fontWeight: '500',
  },
  hintText: {
    fontSize: 12,
    marginTop: 4,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    zIndex: 10,
  },
  webview: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: 'transparent',
  },
  previewOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 40,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  typeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // Info Bar
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 64,
  },
  infoBarLight: {
    backgroundColor: '#1F2937',
  },
  infoBarDark: {
    backgroundColor: '#111827',
  },
  infoBarCompactLight: {
    backgroundColor: PRIVATE_PILL_BG,
  },
  infoBarCompactDark: {
    backgroundColor: 'rgba(29,155,240,0.14)',
  },

  // File Info Left
  fileInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },
  fileIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  fileNameContainer: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  fileNameDark: {
    color: '#F3F4F6',
  },
  fileNameCompact: {
    color: PRIVATE_PILL_ACCENT,
    fontWeight: '800',
  },
  fileSize: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '400',
  },
  fileSizeDark: {
    color: '#6B7280',
  },
  fileSizeCompactLight: {
    color: '#536471',
  },
  fileSizeCompactDark: {
    color: '#8B98A5',
  },

  // Action Icons
  actionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
});

export default FilePreviewCard;

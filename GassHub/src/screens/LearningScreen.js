import React, {useState, useCallback, useRef, useEffect} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
  RefreshControl,
  Image,
  Modal,
  Animated,
  Linking,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
  Share,
  StatusBar
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';

import AISearchScreen from './AISearchScreen';
import FilePreviewCard from '../components/FilePreviewCard';

import {useTheme} from '../theme/ThemeContext';
import { APP_SHELL } from '../theme/appShellTheme';
import AppScreenHeader from '../components/AppScreenHeader';
import { useMainTabBarScrollReporter } from '../contexts/MainTabBarScrollContext';

/** Admin upload page uses "Level {n}" in selects; emojis are tier hints for the student picker only */
const LEVEL_ROW_META = {
  100: { emoji: '📘', tagline: 'Foundation year' },
  200: { emoji: '📗', tagline: 'Intermediate study' },
  300: { emoji: '📙', tagline: 'Advanced courses' },
  400: { emoji: '🎓', tagline: 'Final year' },
};

const getLevelRowMeta = (levelId) =>
  LEVEL_ROW_META[levelId] || { emoji: '📚', tagline: 'Course materials' };
import { useCourseMaterials } from '../hooks/useFirestoreData';
import { useFirebaseStorage } from '../hooks/useFirebaseStorage';
import { useAuth } from '../contexts/AuthContext';

const LearningScreen = ({ navigation, onBackPress }) => {
  const {colors, isDarkMode, toggleTheme} = useTheme();
  const { userDetails } = useAuth();
  const departmentId = userDetails?.departmentId;
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [activeSemester, setActiveSemester] = useState('first');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [downloading, setDownloading] = useState({});
  const [expandedCourse, setExpandedCourse] = useState(null); // For collapse effect
  const [showAISearch, setShowAISearch] = useState(false); // For AI search modal
  const [webViewModalVisible, setWebViewModalVisible] = useState(false); // For WebView modal
  const [webViewUrl, setWebViewUrl] = useState(''); // URL for WebView
  const [previewLoading, setPreviewLoading] = useState({}); // Track loading state for previews
  const [previewMethod, setPreviewMethod] = useState({}); // Track which preview method to use
  const [webViewLoading, setWebViewLoading] = useState(false); // Track WebView loading state
  const [currentViewingFile, setCurrentViewingFile] = useState(null); // Track currently viewing file
  const [retryCount, setRetryCount] = useState(0); // Track retry attempts
  const [currentWebViewUrl, setCurrentWebViewUrl] = useState(''); // Track current WebView URL

  const tabBarVerticalScroll = useMainTabBarScrollReporter();
  const onShellVerticalScroll = useCallback(
    (e) => {
      tabBarVerticalScroll?.onVerticalScroll?.(e);
    },
    [tabBarVerticalScroll]
  );

  // Helper function to extract file extension
  const getFileExtension = (filename) => {
    if (!filename) return '';
    // Handle URLs by extracting filename first
    if (filename.includes('://')) {
      try {
        const url = new URL(filename);
        const pathname = url.pathname;
        const fileName = pathname.split('/').pop();
        return fileName.split('.').pop()?.toLowerCase() || '';
      } catch (e) {
        // If URL parsing fails, try to extract extension from the string
        const lastDotIndex = filename.lastIndexOf('.');
        if (lastDotIndex > -1) {
          const ext = filename.substring(lastDotIndex + 1).split(/[?#]/)[0];
          return ext.toLowerCase();
        }
        return '';
      }
    }
    // Handle regular filenames
    return filename.split('.').pop()?.toLowerCase() || '';
  };
  
  // Helper function to extract file ID from Google Drive/Docs URL
  const extractIdFromUrl = (url) => {
    try {
      const urlObj = new URL(url);
      if (urlObj.hostname.includes('drive.google.com')) {
        const params = new URLSearchParams(urlObj.search);
        return params.get('id') || '';
      } else if (urlObj.hostname.includes('docs.google.com')) {
        const parts = urlObj.pathname.split('/');
        return parts[parts.indexOf('d') + 1] || '';
      }
      return '';
    } catch {
      return '';
    }
  };
  
    const aiButtonScale = useRef(new Animated.Value(1)).current;
  
  // Get course materials from Firestore
  const { materials: courseMaterials, loading: materialsLoading, error: materialsError } = useCourseMaterials(departmentId);
  
  // Get Firebase Storage utilities
  const { getCourseMaterialsFromStorage, loading: storageLoading } = useFirebaseStorage();
  
  // State for storage materials
  const [storageMaterials, setStorageMaterials] = useState({});
  
  // Load materials from Firebase Storage when Firestore materials load
  useEffect(() => {
    if (!materialsLoading && courseMaterials && courseMaterials.length > 0) {
      // Load storage materials for each course
      courseMaterials.forEach(async (material) => {
        try {
          // Pass the entire material object which contains storagePath or level/semester/courseCode
          const storageFiles = await getCourseMaterialsFromStorage(material);
          if (storageFiles.length > 0) {
            setStorageMaterials(prev => ({
              ...prev,
              [material.id]: storageFiles
            }));
          }
        } catch (error) {
          console.log(`No storage materials found for ${material.courseCode || material.id}`);
        }
      });
    }
  }, [courseMaterials, materialsLoading]);
  
  // Debug logging for troubleshooting
  useEffect(() => {
    console.log('=== LEARNING SCREEN DEBUG ===');
    console.log('Course materials from hook:', courseMaterials);
    console.log('Storage materials:', storageMaterials);
    console.log('Loading state:', materialsLoading);
    console.log('Storage loading:', storageLoading);
    console.log('Error state:', materialsError);
    console.log('Number of materials:', courseMaterials?.length);
    if (courseMaterials && courseMaterials.length > 0) {
      console.log('First few materials:', courseMaterials.slice(0, 3));
      courseMaterials.forEach(mat => {
        console.log(`Material ${mat.courseCode || mat.title}:`, {
          hasFileUrl: !!mat.fileUrl,
          fileUrl: mat.fileUrl?.substring(0, 50) + '...',
          fileName: mat.fileName,
          fileSize: mat.fileSize,
          storagePath: mat.storagePath
        });
      });
    }
    console.log('================================');
  }, [courseMaterials, storageMaterials, materialsLoading, storageLoading, materialsError]);
  
  // Use Firestore data exclusively - no static fallback
  const effectiveCourseMaterials = (!materialsLoading && courseMaterials && courseMaterials.length > 0) ? courseMaterials : [];
  
  // Add default values for optional fields and ensure files array exists
  const materialsWithDefaults = effectiveCourseMaterials.map(material => {
    // Use ONLY the file from Firebase Firestore (admin upload metadata)
    // Do NOT include duplicate files from Storage folder listing
    let firestoreFiles = [];
      
    // Use direct fileUrl from admin upload (Firebase Storage URL with metadata)
    if (material.fileUrl) {
      console.log(`✅ Using Firebase file for ${material.courseCode || material.title}`);
      firestoreFiles = [
        {
          name: material.fileName || 'Course Material', // Use exact filename from Firebase
          url: material.fileUrl,
          type: 'file',
          fileType: getFileExtension(material.fileUrl),
          size: material.fileSize ? `${(material.fileSize / 1024 / 1024).toFixed(2)} MB` : 'Unknown',
          fromAdmin: true // Mark as from admin upload
        }
      ];
    }
    
    // Use ONLY Firestore files - NO duplicates from Storage
    const allFiles = firestoreFiles;
    
    return {
      ...material,
      // Map Firebase fields to app fields
      code: material.courseCode || material.code || 'Unknown Code',
      name: material.courseName || material.title || material.name || 'Untitled',
      title: material.courseName || material.title || material.name || 'Untitled',
      rating: typeof material.rating !== 'undefined' ? material.rating : 4.0, // Default rating for display
      color: material.color || '#3B82F6',
      level: material.level || '',
      semester: material.semester || '',
      files: allFiles.map(file => ({
        ...file,
        type: (file.type || 'slides').split('?')[0].split('#')[0], // Clean type from query parameters
        name: file.name || material.name || material.code || 'Course Material',
        url: file.url || file.previewUrl || material.fileUrl || 'https://images.unsplash.com/photo-1553877522-43269d4ea984?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=800&q=80',
        size: file.size || 'Unknown',
        downloads: file.downloads || 0,
        previewUrl: file.previewUrl || file.url || material.fileUrl || 'https://images.unsplash.com/photo-1553877522-43269d4ea984?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=800&q=80',
        fileType: file.fileType || getFileExtension(file.url || material.fileUrl || ''),
        pageCount: file.pageCount || 1,
        duration: file.duration || '0:00',
        // Add computed properties for preview
        isImage: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes((file.fileType || '').toLowerCase()) || ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(getFileExtension(file.url || material.fileUrl || '')),
        isPdf: (file.fileType || '').toLowerCase() === 'pdf' || getFileExtension(file.url || material.fileUrl || '') === 'pdf',
        isText: ['txt', 'md', 'csv'].includes((file.fileType || '').toLowerCase()) || ['txt', 'md', 'csv'].includes(getFileExtension(file.url || material.fileUrl || ''))
      }))
    };
  });
  
  
  // Group materials by course code to avoid duplicates
  const groupByCourseCode = (materials) => {
    const grouped = {};
    
    materials.forEach(material => {
      // Create a unique course code key (case-insensitive)
      const courseCodeKey = (material.code || 'UNKNOWN').toUpperCase().trim();
      
      if (!grouped[courseCodeKey]) {
        // First occurrence of this course code - create new course entry
        grouped[courseCodeKey] = {
          ...material,
          code: courseCodeKey,
          files: [...(material.files || [])]
        };
      } else {
        // Course code already exists - merge files into existing course
        grouped[courseCodeKey].files = [
          ...grouped[courseCodeKey].files,
          ...(material.files || [])
        ];
        
        // Update course name if current one is empty and new one has value
        if (!grouped[courseCodeKey].name && material.name) {
          grouped[courseCodeKey].name = material.name;
          grouped[courseCodeKey].title = material.title;
        }
      }
    });
    
    // Convert back to array
    return Object.values(grouped);
  };
  
  const learningData = {
    '100': {
      first: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '100' && 
        (material.semester || '').toLowerCase().includes('first')
      )),
      second: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '100' && 
        (material.semester || '').toLowerCase().includes('second')
      )),
    },
    '200': {
      first: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '200' && 
        (material.semester || '').toLowerCase().includes('first')
      )),
      second: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '200' && 
        (material.semester || '').toLowerCase().includes('second')
      )),
    },
    '300': {
      first: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '300' && 
        (material.semester || '').toLowerCase().includes('first')
      )),
      second: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '300' && 
        (material.semester || '').toLowerCase().includes('second')
      )),
    },
    '400': {
      first: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '400' && 
        (material.semester || '').toLowerCase().includes('first')
      )),
      second: groupByCourseCode(materialsWithDefaults.filter(material => 
        material.level === '400' && 
        (material.semester || '').toLowerCase().includes('second')
      )),
    },
  };

  // Debug logging for filtered data
  useEffect(() => {
    console.log('=== FILTERED LEARNING DATA (GROUPED BY COURSE CODE) ===');
    console.log('Total materials before grouping:', materialsWithDefaults.length);
    console.log('300 Level First Semester:', learningData['300'].first.length, 'unique courses');
    if (learningData['300'].first.length > 0) {
      console.log('300 Level First Semester courses:', learningData['300'].first.map(m => ({
        code: m.code,
        name: m.name,
        semester: m.semester,
        level: m.level,
        filesCount: m.files?.length || 0,
        fileNames: m.files?.map(f => f.name)
      })));
      
      // Log first course details
      const firstCourse = learningData['300'].first[0];
      console.log('FIRST COURSE DETAILS (ALL FILES GROUPED):', {
        id: firstCourse.id,
        code: firstCourse.code,
        name: firstCourse.name,
        files: firstCourse.files?.map(f => ({ 
          name: f.name, 
          url: f.url?.substring(0, 50) + '...',
          fromAdmin: f.fromAdmin
        }))
      });
    }
    console.log('===========================');
  }, [materialsWithDefaults]);

  const backPressTimer = useRef(null);
  const themeToggleTimer = useRef(null);

  // Back navigation with debouncing (simplified to avoid hook order issues)
  const handleBackPress = () => {
    // Clear any existing timer
    if (backPressTimer.current) {
      clearTimeout(backPressTimer.current);
    }
    
    // Set a timer to prevent accidental double taps
    backPressTimer.current = setTimeout(() => {
      onBackPress();
    }, 50); // Very short delay for responsiveness
  };

  // Theme toggle with debouncing (simplified to avoid hook order issues)
  const handleThemeToggle = () => {
    // Clear any existing timer
    if (themeToggleTimer.current) {
      clearTimeout(themeToggleTimer.current);
    }
    
    // Set a timer to prevent accidental double taps
    themeToggleTimer.current = setTimeout(() => {
      toggleTheme();
    }, 50); // Very short delay for responsiveness
  };

  // AI Button Animation
  const animateAiButton = () => {
    Animated.parallel([
      Animated.sequence([
        Animated.timing(aiButtonScale, {
          toValue: 1.05,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(aiButtonScale, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
    setShowAISearch(true);
  };

  // Static animation for the AI button (removed pulsing)
  useEffect(() => {
    // Button remains static without continuous pulsing
    return () => {};
  }, []);

  // Course materials are loaded exclusively from Firebase via useCourseMaterials.
  // When Firebase has no data, the screen falls through to the empty state below.
  const EMPTY_LEARNING_DATA = {
    '100': { first: [], second: [] },
    '200': { first: [], second: [] },
    '300': { first: [], second: [] },
    '400': { first: [], second: [] },
  };
  const allLearningData =
    courseMaterials && courseMaterials.length > 0 ? learningData : EMPTY_LEARNING_DATA;
  
  const getLevelCount = (levelId) => {
    const levelData = allLearningData[levelId];
    if (!levelData) return 0;
    return (levelData.first?.length || 0) + (levelData.second?.length || 0);
  };

  const levels = [
    { id: '100', name: 'Level 100', color: '#3B82F6', count: getLevelCount('100') },
    { id: '200', name: 'Level 200', color: '#10B981', count: getLevelCount('200') },
    { id: '300', name: 'Level 300', color: '#8B5CF6', count: getLevelCount('300') },
    { id: '400', name: 'Level 400', color: '#F59E0B', count: getLevelCount('400') },
  ];

  const semesters = [
    {id: 'first', name: 'First Semester'},
    {id: 'second', name: 'Second Semester'},
  ];

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 2000);
  };

  const handleDownload = async (file) => {
    try {
      const fileUrl = file.url || file.fileUrl || file.previewUrl;
      
      setDownloading(prev => ({...prev, [`${file.id}-${file.name}`]: true}));
      
      if (!fileUrl || typeof fileUrl !== 'string') {
        throw new Error(`Invalid file URL for ${file.name}`);
      }
      
      // Simplified download process - directly open URL
      await Linking.openURL(fileUrl);
      Alert.alert('Download Started', `${file.name} is being downloaded!`);
    } catch (error) {
      console.error('Download error:', error);
      Alert.alert('Error', `Failed to download ${file.name}: ${error.message}`);
    } finally {
      setDownloading(prev => ({...prev, [`${file.id}-${file.name}`]: false}));
    }
  };

  // Debug helper function for preview issues
  const debugPreviewInfo = (file) => {
    const fileUrl = file.url || file.fileUrl || file.previewUrl;
    console.log('=== PREVIEW DEBUG INFO ===');
    console.log('File name:', file.name);
    console.log('File type:', file.type);
    console.log('Is PDF:', file.isPdf);
    console.log('Is Image:', file.isImage);
    console.log('Is Text:', file.isText);
    console.log('File URL:', fileUrl);
    console.log('File extension:', file.fileType);
    console.log('Page count:', file.pageCount);
    console.log('Size:', file.size);
    console.log('========================');
  };
  
  // Debug helper function
  const debugFileUrl = (file) => {
    const fileUrl = file.url || file.fileUrl || file.previewUrl;
    console.log('=== FILE URL DEBUG ===');
    console.log('File name:', file.name);
    console.log('Original URL:', fileUrl);
    console.log('Cleaned File type:', getFileExtension(fileUrl));
    console.log('Raw file type from object:', file.type);
    console.log('Is Firebase URL:', fileUrl.includes('firebasestorage.googleapis.com'));
    console.log('Is Google Drive URL:', fileUrl.includes('drive.google.com'));
    
    if (fileUrl.includes('firebasestorage.googleapis.com')) {
      try {
        const urlObj = new URL(fileUrl);
        console.log('URL parameters:', Object.fromEntries(urlObj.searchParams));
      } catch (e) {
        console.log('Cannot parse URL');
      }
    }
    console.log('======================');
  };
  
  // Helper function to open in browser
  const handleOpenInBrowser = async (url) => {
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'Cannot open this URL');
      }
    } catch (error) {
      console.error('Browser open error:', error);
      Alert.alert('Error', 'Failed to open in browser');
    }
  };
  
  const handleOpenFullView = async (file) => {
    try {
      const fileUrl = file.url || file.fileUrl || file.previewUrl;
      
      if (!fileUrl || typeof fileUrl !== 'string') {
        Alert.alert('Error', `Invalid file URL for ${file.name}`);
        return;
      }
      
      // Validate URL format
      try {
        new URL(fileUrl);
      } catch (urlError) {
        Alert.alert('Error', `Invalid URL format for ${file.name}`);
        return;
      }
      
      let processedUrl = fileUrl;
      console.log('Original URL:', fileUrl);
      
      // Prevent processing the same URL multiple times
      if (fileUrl.includes('docs.google.com/gview')) {
        // Already processed for Google Docs Viewer, use as-is
        processedUrl = fileUrl;
        console.log('Using pre-processed Google Docs URL:', processedUrl);
      }
      
      // Special handling for Firebase Storage URLs
      if (fileUrl.includes('firebasestorage.googleapis.com')) {
        try {
          // Always use Google Docs Viewer for Firebase Storage URLs as primary method
          // This avoids the metadata vs file content issue entirely
          const encodedUrl = encodeURIComponent(fileUrl);
          processedUrl = `https://docs.google.com/gview?embedded=true&url=${encodedUrl}`;
          console.log('Using Google Docs Viewer for Firebase Storage URL:', processedUrl);
        } catch (urlError) {
          console.log('URL processing error:', urlError);
          // Fallback to direct URL if Google Docs fails
          processedUrl = fileUrl;
          console.log('Fallback to direct URL due to processing error:', processedUrl);
        }
      } else if (fileUrl.includes('drive.google.com')) {
        // Handle Google Drive URLs
        try {
          const urlObj = new URL(fileUrl);
          const fileId = extractIdFromUrl(fileUrl);
          if (fileId) {
            // Use Google Drive viewer for better display
            processedUrl = `https://drive.google.com/file/d/${fileId}/view?usp=drivesdk`;
          }
        } catch (error) {
          console.log('Google Drive URL processing error:', error);
        }
      }
      
      setWebViewUrl(processedUrl);
      setCurrentWebViewUrl(processedUrl); // Track current URL
      console.log('Setting WebView URL to:', processedUrl);
      setRetryCount(0); // Reset retry count for new file
      
      // Validate URL before opening
      try {
        new URL(processedUrl);
        // Prevent loading the same URL if already loaded
        if (webViewUrl === processedUrl && webViewModalVisible) {
          console.log('Same URL already loaded, skipping');
          return;
        }
        setWebViewModalVisible(true);
      } catch (urlError) {
        console.error('Invalid URL:', processedUrl, urlError);
        Alert.alert('Error', `Invalid URL format for ${file.name}`);
      }
    } catch (error) {
      console.error('Open error:', error);
      Alert.alert('Error', `Failed to open ${file.name}: ${error.message}`);
    }
  };

  
  const getFileNameFromUrl = (url) => {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;
      return pathname.split('/').pop() || 'Unknown File';
    } catch {
      return 'Unknown File';
    }
  };

  const getFileIcon = (type) => {
    const icons = {
      'slides': '📊',
      'textbook': '📚',
      'past-questions': '📝',
      'video': '🎥',
      'assignment': '📋',
    };
    return icons[type] || '📄';
  };

  const getFileTypeName = (type) => {
    const names = {
      'slides': 'SLIDES',
      'textbook': 'TEXTBOOK',
      'past-questions': 'PAST QUESTIONS',
      'video': 'VIDEO',
      'assignment': 'ASSIGNMENT',
    };
    return names[type] || 'FILE';
  };

  const MATERIAL_BLUE = '#2563eb';

  const renderTypeGlyph = (file, size = 26) => {
    if (file.type === 'textbook') {
      return <Ionicons name="book" size={size} color={MATERIAL_BLUE} style={{ marginRight: 12 }} />;
    }
    return <Text style={[styles.pdfIcon, { color: '#64748B' }]}>{getFileIcon(file.type)}</Text>;
  };

  const renderLevelButton = (level) => (
    <TouchableOpacity
      key={level.id}
      style={[
        styles.levelButton,
        {backgroundColor: isDarkMode ? colors.surface : '#EBF8FF', borderColor: colors.borderLight},
        selectedLevel === level.id && [styles.activeLevelButton, {backgroundColor: level.color}],
      ]}
      onPress={() => setSelectedLevel(level.id)}
    >
      <Text style={[
        styles.levelButtonText,
        {color: colors.textSecondary},
        selectedLevel === level.id && styles.activeLevelButtonText,
      ]}>
        {level.name}
      </Text>
      <Text style={[styles.levelCount, {color: colors.textMuted}]}>{level.count} courses</Text>
    </TouchableOpacity>
  );

  const renderSemesterTab = (semester) => {
    const active = activeSemester === semester.id;
    const blue = colors.primary;
    return (
      <TouchableOpacity
        key={semester.id}
        style={[
          styles.semesterTab,
          {
            backgroundColor: colors.background,
            borderColor: blue,
            borderWidth: active ? 2 : 1.5,
          },
        ]}
        onPress={() => setActiveSemester(semester.id)}
        activeOpacity={0.75}
      >
        <Text
          style={[
            styles.semesterTabText,
            { color: active ? blue : colors.textSecondary },
            active && styles.semesterTabTextActive,
          ]}
        >
          {semester.name}
        </Text>
      </TouchableOpacity>
    );
  };

  // Function to render file preview using native React Native components
  const renderFilePreview = (file) => {
    const fileId = file.id || file.name;
    const isLoading = previewLoading[fileId];
    
    // Debug information
    debugPreviewInfo(file);
    
    // For PDF files, show a decorated card with file information
    if (file.isPdf) {
      return (
        <View style={[styles.nativeFileCard, {backgroundColor: isDarkMode ? colors.surface : '#FFFFFF', borderColor: colors.border}]}>
          <View style={[styles.decoratedPreviewCard, {backgroundColor: isDarkMode ? '#1E293B' : '#F8FAFC'}]}>
            <View style={[styles.previewHeader, {backgroundColor: MATERIAL_BLUE + '15'}]}>
              <Ionicons name="document-text" size={26} color={MATERIAL_BLUE} style={{ marginRight: 12 }} />
              <View style={styles.previewHeaderText}>
                <Text style={[styles.previewTitle, {color: colors.text}]} numberOfLines={1}>
                  {file.name}
                </Text>
                <Text style={[styles.previewSubtitle, {color: colors.textSecondary}]}>
                  {file.fileType?.toUpperCase() || 'PDF'} ⬢ {file.size || 'Unknown Size'}
                </Text>
              </View>
            </View>
            
            {/* Preview Content Area */}
            <View style={styles.previewContent}>
              <View style={[styles.pagePreview, {backgroundColor: 'white', borderColor: colors.borderLight}]}>
                <Text style={[styles.pageText, {color: colors.textSecondary}]}>First Page Preview</Text>
              </View>
              
              <View style={styles.previewDetails}>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Pages:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.pageCount || 'N/A'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Type:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.type || 'Document'}</Text>
                </View>
                {file.duration && (
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Duration:</Text>
                    <Text style={[styles.detailValue, {color: colors.text}]}>{file.duration}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
          
          {/* Preview Info Footer */}
          <View style={[styles.previewFooter, {borderTopColor: colors.borderLight}]}>
            <Text style={[styles.previewFooterText, {color: colors.textSecondary}]}>
              Document preview available ⬢ Tap "Open Full" to view complete file
            </Text>
          </View>
        </View>
      );
    }
    
    // For image files, show a decorated card with image information
    if (file.isImage) {
      return (
        <View style={[styles.nativeFileCard, {backgroundColor: isDarkMode ? colors.surface : '#FFFFFF', borderColor: colors.border}]}>
          {/* File Type Badge */}
          <View style={[styles.fileTypeBadge, {backgroundColor: '#10B981'}]}>
            <Text style={styles.fileTypeBadgeText}>IMAGE FILE</Text>
          </View>
          
          {/* Decorated Image Preview Card */}
          <View style={[styles.decoratedPreviewCard, {backgroundColor: isDarkMode ? '#1E293B' : '#F8FAFC'}]}>
            {/* Image Icon Header */}
            <View style={[styles.previewHeader, {backgroundColor: '#10B981' + '15'}]}>
              <Text style={[styles.pdfIcon, {color: '#10B981'}]}>✅</Text>
              <View style={styles.previewHeaderText}>
                <Text style={[styles.previewTitle, {color: colors.text}]} numberOfLines={1}>
                  {file.name}
                </Text>
                <Text style={[styles.previewSubtitle, {color: colors.textSecondary}]}>
                  {file.fileType?.toUpperCase() || 'IMAGE'} ⬢ {file.size || 'Unknown Size'}
                </Text>
              </View>
            </View>
            
            {/* Preview Content Area */}
            <View style={styles.previewContent}>
              <View style={[styles.imagePlaceholder, {backgroundColor: 'white', borderColor: colors.borderLight}]}>
                <Text style={[styles.imageIcon, {color: '#10B981'}]}>🖼️</Text>
                <Text style={[styles.imageText, {color: colors.textSecondary}]}>Image Preview</Text>
                <Text style={[styles.imageHint, {color: colors.textSecondary}]}>Tap "Open Full" to view</Text>
              </View>
              
              <View style={styles.previewDetails}>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Format:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.fileType?.toUpperCase() || 'N/A'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Type:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.type || 'Image'}</Text>
                </View>
              </View>
            </View>
          </View>
          
          {/* Preview Info Footer */}
          <View style={[styles.previewFooter, {borderTopColor: colors.borderLight}]}>
            <Text style={[styles.previewFooterText, {color: colors.textSecondary}]}>
              Image preview available ⬢ Tap "Open Full" to view original size
            </Text>
          </View>
        </View>
      );
    }
      
    // For text files, show a decorated card with text information
    if (file.isText) {
      return (
        <View style={[styles.nativeFileCard, {backgroundColor: isDarkMode ? colors.surface : '#FFFFFF', borderColor: colors.border}]}>
          {/* File Type Badge */}
          <View style={[styles.fileTypeBadge, {backgroundColor: '#8B5CF6'}]}>
            <Text style={styles.fileTypeBadgeText}>TEXT DOCUMENT</Text>
          </View>
          
          {/* Decorated Text Preview Card */}
          <View style={[styles.decoratedPreviewCard, {backgroundColor: isDarkMode ? '#1E293B' : '#F8FAFC'}]}>
            {/* Text Icon Header */}
            <View style={[styles.previewHeader, {backgroundColor: '#8B5CF6' + '15'}]}>
              <Text style={[styles.pdfIcon, {color: '#8B5CF6'}]}>📄</Text>
              <View style={styles.previewHeaderText}>
                <Text style={[styles.previewTitle, {color: colors.text}]} numberOfLines={1}>
                  {file.name}
                </Text>
                <Text style={[styles.previewSubtitle, {color: colors.textSecondary}]}>
                  {file.fileType?.toUpperCase() || 'TEXT'} ⬢ {file.size || 'Unknown Size'}
                </Text>
              </View>
            </View>
            
            {/* Preview Content Area */}
            <View style={styles.previewContent}>
              <View style={[styles.textPlaceholder, {backgroundColor: 'white', borderColor: colors.borderLight}]}>
                <Text style={[styles.textIcon, {color: '#8B5CF6'}]}>📝</Text>
                <Text style={[styles.textText, {color: colors.textSecondary}]}>Text Document</Text>
                <Text style={[styles.textHint, {color: colors.textSecondary}]}>Tap "Open Full" to read content</Text>
              </View>
              
              <View style={styles.previewDetails}>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Format:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.fileType?.toUpperCase() || 'N/A'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Type:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.type || 'Text'}</Text>
                </View>
              </View>
            </View>
          </View>
          
          {/* Preview Info Footer */}
          <View style={[styles.previewFooter, {borderTopColor: colors.borderLight}]}>
            <Text style={[styles.previewFooterText, {color: colors.textSecondary}]}>
              Text preview available ⬢ Tap "Open Full" to view complete content
            </Text>
          </View>
        </View>
      );
    }
      
    // For other file types, show a decorated card with file information
    return (
      <View style={[styles.nativeFileCard, {backgroundColor: isDarkMode ? colors.surface : '#FFFFFF', borderColor: colors.border}]}>
        {/* File Type Badge */}
        <View style={[styles.fileTypeBadge, {backgroundColor: '#64748B'}]}>
          <Text style={styles.fileTypeBadgeText}>FILE DOCUMENT</Text>
        </View>
        
        {/* Decorated Generic Preview Card */}
        <View style={[styles.decoratedPreviewCard, {backgroundColor: isDarkMode ? '#1E293B' : '#F8FAFC'}]}>
          {/* Generic Icon Header */}
          <View style={[styles.previewHeader, {backgroundColor: '#64748B' + '15'}]}>
            {renderTypeGlyph(file, 26)}
            <View style={styles.previewHeaderText}>
              <Text style={[styles.previewTitle, {color: colors.text}]} numberOfLines={1}>
                {file.name}
              </Text>
              <Text style={[styles.previewSubtitle, {color: colors.textSecondary}]}>
                {file.fileType?.toUpperCase() || 'DOCUMENT'} ⬢ {file.size || 'Unknown Size'}
              </Text>
            </View>
          </View>
          
          {/* Preview Content Area */}
          <View style={styles.previewContent}>
            <View style={[styles.genericPlaceholder, {backgroundColor: 'white', borderColor: colors.borderLight}]}>
              {renderTypeGlyph(file, 32)}
              <Text style={[styles.genericText, {color: colors.textSecondary}]}>
                {file.fileType?.toUpperCase() || 'DOCUMENT'}
              </Text>
              <Text style={[styles.genericHint, {color: colors.textSecondary}]}>File Document</Text>
            </View>
            
            <View style={styles.previewDetails}>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Format:</Text>
                <Text style={[styles.detailValue, {color: colors.text}]}>{file.fileType?.toUpperCase() || 'N/A'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Type:</Text>
                <Text style={[styles.detailValue, {color: colors.text}]}>{file.type || 'Document'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Size:</Text>
                <Text style={[styles.detailValue, {color: colors.text}]}>{file.size || 'Unknown'}</Text>
              </View>
              {file.pageCount && (
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, {color: colors.textSecondary}]}>Pages:</Text>
                  <Text style={[styles.detailValue, {color: colors.text}]}>{file.pageCount}</Text>
                </View>
              )}
            </View>
          </View>
        </View>
        
        {/* Preview Info Footer */}
        <View style={[styles.previewFooter, {borderTopColor: colors.borderLight}]}>
          <Text style={[styles.previewFooterText, {color: colors.textSecondary}]}>
            File information available ⬢ Use "Open Full" or "Download" for access
          </Text>
        </View>
      </View>
    );
  };
    
  const renderFileCard = (file) => (
    <FilePreviewCard
      key={file.name}
      file={file}
      isDarkMode={isDarkMode}
      onPress={() => {
        const fileUrl = file.url || file.fileUrl || file.previewUrl;
        console.log('FilePreviewCard pressed for file:', file.name);
        console.log('File URL:', fileUrl);
        
        // Debug the file URL
        debugFileUrl(file);
        
        if (fileUrl && typeof fileUrl === 'string' && fileUrl.startsWith('http')) {
          handleOpenFullView(file);
        } else {
          Alert.alert('Error', 'This file is not available for viewing');
        }
      }}
      onDownload={(file) => {
        const fileUrl = file.url || file.fileUrl || file.previewUrl;
        if (fileUrl && typeof fileUrl === 'string' && fileUrl.startsWith('http')) {
          handleDownload(file);
        } else {
          Alert.alert('Error', 'This file is not available for download');
        }
      }}
      onCloudAction={(file) => {
        // Open in cloud storage or external viewer
        const fileUrl = file.url || file.fileUrl || file.previewUrl;
        if (fileUrl && typeof fileUrl === 'string' && fileUrl.startsWith('http')) {
          Linking.openURL(fileUrl).catch((err) => {
            console.error('Failed to open URL:', err);
            Alert.alert('Error', 'Unable to open file in browser');
          });
        } else {
          Alert.alert('Error', 'This file is not available');
        }
      }}
    />
  );

  const renderCourseCard = (course) => {
    const isExpanded = expandedCourse === course.id;
    
    return (
      <View key={course.id} style={[styles.courseCard, {backgroundColor: isDarkMode ? colors.surface : '#EBF8FF', borderColor: colors.borderLight}]}>
        {/* Course Header - Always visible, clickable to expand/collapse */}
        <TouchableOpacity 
          style={styles.courseHeader}
          onPress={() => setExpandedCourse(isExpanded ? null : course.id)}
        >
          <View style={styles.courseCodeContainer}>
            <Text style={[styles.courseCode, {color: colors.text}]}>{course.code}</Text>
            <Text style={[styles.courseName, {color: colors.textSecondary}]}>{course.name}</Text>
          </View>
          <View style={[styles.ratingContainer, {backgroundColor: isDarkMode ? '#FEF3C7' : '#FEF3C7'}]}>
            <Text style={styles.rating}>⭐ {course.rating}</Text>
          </View>
          <Text style={styles.expandIndicator}>{isExpanded ? '▲' : '▼'}</Text>
        </TouchableOpacity>

        {/* Expanded Content - Files section */}
        {isExpanded && (
          <View style={styles.expandedContent}>
            <View style={styles.filesSection}>
              <Text style={[styles.filesTitle, {color: colors.text}]}>Available Materials:</Text>
              {course.files.map(renderFileCard)}
            </View>

            <View style={[styles.courseStats, {backgroundColor: isDarkMode ? colors.surface : '#EBF8FF', borderColor: colors.borderLight}]}>
              <View style={styles.stat}>
                <Text style={[styles.statNumber, {color: colors.primary}]}>{course.files.length}</Text>
                <Text style={[styles.statLabel, {color: colors.textSecondary}]}>Files</Text>
              </View>
              <View style={styles.stat}>
                <Text style={[styles.statNumber, {color: colors.primary}]}>
                  {course.files.reduce((sum, file) => sum + file.downloads, 0).toLocaleString()}
                </Text>
                <Text style={[styles.statLabel, {color: colors.textSecondary}]}>Downloads</Text>
              </View>
              <View style={styles.stat}>
                <Text style={[styles.statNumber, {color: colors.primary}]}>{course.rating}</Text>
                <Text style={[styles.statLabel, {color: colors.textSecondary}]}>Rating</Text>
              </View>
            </View>
          </View>
        )}
      </View>
    );
  };

  // Generic level selection screen
  const renderLevelSelection = () => {
    const shellTh = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <AppScreenHeader
          title="Course Materials"
          subtitle="Select your level to access materials"
          onBack={onBackPress}
          navigation={navigation}
        />
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.levelSelectionContent}
          showsVerticalScrollIndicator={false}
          onScroll={onShellVerticalScroll}
          scrollEventThrottle={16}
        >
          <Text style={[styles.welcomeTitle, { color: colors.text }]}>Select Your Level</Text>
          <Text style={[styles.welcomeSubtitle, { color: colors.textSecondary }]}>
            Choose your academic level to access course materials
          </Text>

          <View style={styles.levelSelectGrid}>
            {levels.map((level) => {
              const meta = getLevelRowMeta(level.id);
              const courseLabel = `${level.count} ${level.count === 1 ? 'course' : 'courses'}`;
              return (
                <TouchableOpacity
                  key={level.id}
                  activeOpacity={0.88}
                  style={styles.levelGridTouchable}
                  onPress={() => setSelectedLevel(level.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Level ${level.id}, ${courseLabel}`}
                >
                  <View
                    style={[
                      styles.levelGridShell,
                      { backgroundColor: shellTh.surfaceElevated, borderColor: shellTh.border },
                    ]}
                  >
                    <View style={styles.levelGridBody}>
                      <View style={[styles.levelGridAccent, { backgroundColor: shellTh.accent }]} />
                      <View style={styles.levelGridContent}>
                        <View style={[styles.levelGridEmojiCircle, { backgroundColor: shellTh.accentSoft }]}>
                          <Text style={styles.levelGridEmoji} allowFontScaling={false}>
                            {meta.emoji}
                          </Text>
                        </View>
                        <Text style={[styles.levelGridTitle, { color: shellTh.text }]}>{`Level ${level.id}`}</Text>
                        <Text style={[styles.levelGridCount, { color: shellTh.textMuted }]}>{courseLabel}</Text>
                        <Text
                          style={[styles.levelGridTag, { color: shellTh.textMuted }]}
                          numberOfLines={2}
                        >
                          {meta.tagline}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Animated.View
            style={[styles.velliAssistantWrap, { transform: [{ scale: aiButtonScale }] }]}
          >
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={animateAiButton}
              onPressIn={() =>
                Animated.spring(aiButtonScale, { toValue: 0.97, useNativeDriver: true }).start()
              }
              onPressOut={() =>
                Animated.spring(aiButtonScale, { toValue: 1, friction: 5, useNativeDriver: true }).start()
              }
              style={styles.velliAssistantTouchable}
              accessibilityRole="button"
              accessibilityLabel="Open Velli, your AI learning assistant"
            >
              <View
                style={[
                  styles.velliAssistantShell,
                  { backgroundColor: shellTh.surfaceElevated, borderColor: shellTh.border },
                ]}
              >
                <View style={styles.velliAssistantInner}>
                  <View style={[styles.velliAssistantStripe, { backgroundColor: shellTh.accent }]} />
                  <Image
                    source={require('../../assets/images/xtra.jpg')}
                    style={[styles.velliAssistantAvatar, { borderColor: shellTh.border }]}
                    resizeMode="cover"
                  />
                  <View style={styles.velliAssistantTextCol}>
                    <Text style={[styles.velliAssistantGreeting, { color: shellTh.text }]}>
                      {"Hi, I'm Velli"}
                    </Text>
                    <Text style={[styles.velliAssistantSub, { color: shellTh.textMuted }]}>
                      Your AI learning assistant
                    </Text>
                  </View>
                  <Ionicons name="chatbubbles-outline" size={26} color={shellTh.accent} />
                </View>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </View>
    );
  };

  // Main render function for ALL levels (100, 200, 300, 400)
  const renderLevelDetail = (levelId) => {
    const currentCourses = allLearningData[levelId]?.[activeSemester] || [];
    
    // Filter courses based on search query
    const filteredCourses = currentCourses.filter(course => {
      const matchesCode = course.code?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesName = course.name?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCode || matchesName;
    });
    
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <AppScreenHeader
          title={`Level ${selectedLevel}`}
          subtitle={`${activeSemester === 'first' ? 'First' : 'Second'} semester`}
          onBack={() => setSelectedLevel(null)}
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
          {/* WhatsApp-style Search Bar */}
          <View style={[styles.searchContainer, { backgroundColor: isDarkMode ? '#333333' : '#f0f0f0' }]}>  
            <View style={styles.searchInputContainer}>
              <Text style={[styles.searchIcon, { color: isDarkMode ? '#888888' : '#666666' }]}>🔍</Text>
              <TextInput
                style={[
                  styles.searchInput,
                  {
                    color: colors.text,
                    flex: 1
                  }
                ]}
                placeholder="Search courses, materials..."
                placeholderTextColor={isDarkMode ? '#888888' : '#999999'}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity 
                  style={styles.clearButton}
                  onPress={() => setSearchQuery('')}
                >
                  <Text style={[styles.clearButtonText, { color: isDarkMode ? '#888888' : '#666666' }]}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Semester Tabs */}
          <Text style={[styles.sectionTitle, {color: colors.text}]}>Semesters</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.semestersContainer}
          >
            {semesters.map(renderSemesterTab)}
          </ScrollView>

          {/* Courses Count */}
          <View style={[styles.coursesCount, {backgroundColor: isDarkMode ? colors.surface : '#EBF8FF', borderColor: colors.borderLight}]}>
            <Text style={[styles.coursesCountText, {color: colors.primary}]}>
              {filteredCourses.length} courses available
            </Text>
            <Text style={[styles.coursesSubtitle, {color: colors.textSecondary}]}>
              Level {selectedLevel} ⬢ {activeSemester === 'first' ? 'First' : 'Second'} Semester
            </Text>
          </View>

          {/* Courses Grid with Collapse Effect */}
          {filteredCourses.length > 0 ? (
            <View style={styles.coursesGrid}>
              {filteredCourses.map(renderCourseCard)}
            </View>
          ) : materialsLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.emptyScreenText, {color: colors.textSecondary, textAlign: 'center', marginTop: 10}]}>
                Loading course materials...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={{fontSize: 44, textAlign: 'center', marginBottom: 12}}>📚</Text>
              <Text style={[styles.emptyScreenText, {color: colors.text, textAlign: 'center', fontSize: 18, fontWeight: '700', marginBottom: 8}]}>
                No course materials yet
              </Text>
              <Text style={[styles.emptyScreenText, {color: colors.textSecondary, textAlign: 'center', fontSize: 14, lineHeight: 20}]}>
                {searchQuery
                  ? `No courses match "${searchQuery}" for Level ${selectedLevel} ${activeSemester === 'first' ? 'First' : 'Second'} Semester.`
                  : `Materials for Level ${selectedLevel} ${activeSemester === 'first' ? 'First' : 'Second'} Semester haven't been uploaded yet.\nPlease check back later.`}
              </Text>
            </View>
          )}

          {/* Quick Stats */}
          <View style={styles.quickStats}>
            <Text style={[styles.statsTitle, {color: colors.text}]}>Learning Statistics</Text>
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, {backgroundColor: colors.primary}]}>
                <Text style={styles.statCardNumber}>
                  {currentCourses.length}
                </Text>
                <Text style={styles.statCardLabel}>Total Courses</Text>
              </View>
              <View style={[styles.statCard, {backgroundColor: colors.primary}]}>
                <Text style={styles.statCardNumber}>
                  {currentCourses.reduce((sum, course) => sum + course.files.length, 0)}
                </Text>
                <Text style={styles.statCardLabel}>Materials</Text>
              </View>
              <View style={[styles.statCard, {backgroundColor: colors.primary}]}>
                <Text style={styles.statCardNumber}>
                  {currentCourses.reduce((sum, course) => 
                    sum + course.files.reduce((fileSum, file) => fileSum + file.downloads, 0), 0
                  ).toLocaleString()}
                </Text>
                <Text style={styles.statCardLabel}>Downloads</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  };

  // Main conditional rendering
  const mainScreen = !selectedLevel ? renderLevelSelection() : renderLevelDetail(selectedLevel);
  
  return (
    <>
      {mainScreen}
      {/* AI Search Modal - available on both screens */}
      <Modal
        animationType="slide"
        transparent={false}
        visible={showAISearch}
        onRequestClose={() => setShowAISearch(false)}
      >
        <AISearchScreen onClose={() => setShowAISearch(false)} />
      </Modal>
      
      {/* WebView Modal for opening files */}
      <Modal
        animationType="slide"
        transparent={false}
        visible={webViewModalVisible}
        onRequestClose={() => {
          setWebViewModalVisible(false);
          setWebViewUrl('');
          setWebViewLoading(false);
          setRetryCount(0); // Reset retry count
          setCurrentWebViewUrl(''); // Reset current URL
        }}
      >
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, paddingTop: 40, backgroundColor: colors.background }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TouchableOpacity 
                style={{ 
                  backgroundColor: 'white',
                  paddingHorizontal: 16,
                  paddingVertical: 8,
                  borderRadius: 8,
                  elevation: 3,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                  minWidth: 100,
                  alignItems: 'center',
                  marginRight: 10
                }}
                onPress={() => {
                  // Open ChatGPT in browser
                  handleOpenInBrowser('https://chatgpt.com');
                }}
              >
                <Text style={[styles.headerTitle, { color: '#000000', fontSize: 18, fontWeight: '700', margin: 0 }]}>ChatGPT</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={{ 
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: '#FFFFFF',
                  justifyContent: 'center',
                  alignItems: 'center',
                  elevation: 3,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                  borderWidth: 1,
                  borderColor: '#E5E7EB'
                }}
                onPress={async () => {
                  try {
                    const shareOptions = {
                      message: `Check out this document: ${currentViewingFile?.name || 'Document'}\n${webViewUrl}`,
                      url: webViewUrl,
                      title: currentViewingFile?.name || 'Document'
                    };
                    
                    if (Platform.OS === 'android') {
                      delete shareOptions.title; // Android doesn't support title
                    }
                    
                    await Share.share(shareOptions);
                  } catch (error) {
                    console.error('Error sharing:', error);
                    Alert.alert('Error', 'Unable to share this document');
                  }
                }}
              >
                <Text style={{ color: '#000000', fontSize: 18, fontWeight: 'bold' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TouchableOpacity 
                style={{ padding: 8 }}
                onPress={() => {
                  setWebViewModalVisible(false);
                  setWebViewUrl('');
                  setWebViewLoading(false);
                  setRetryCount(0); // Reset retry count
                  setCurrentWebViewUrl(''); // Reset current URL
                }}
              >
                <Text style={[styles.backButtonText, { color: colors.text, fontSize: 18 }]}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>
          
          <View style={{ flex: 1 }}>
            {webViewLoading && (
              <View style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(255, 255, 255, 0.8)',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 1000
              }}>
                <ActivityIndicator size="large" color="#1E40AF" />
                <Text style={{ marginTop: 10, fontSize: 16, color: '#64748B' }}>Loading document...</Text>
              </View>
            )}
            
            {webViewUrl && webViewUrl.length > 0 ? (
              <WebView
                key={webViewUrl} // Force re-render when URL changes
                source={{ 
                  uri: webViewUrl,
                  headers: {
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.120 Mobile Safari/537.36',
                    'Cache-Control': 'no-cache'
                  }
                }}
                style={{ flex: 1 }}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                allowsFullscreenVideo={true}
                allowsInlineMediaPlayback={true}
                mediaPlaybackRequiresUserAction={false}
                scalesPageToFit={true}
                startInLoadingState={true}
                onLoadStart={() => {
                  // Prevent duplicate loading of the same URL
                  if (webViewLoading) {
                    console.log('WebView already loading, skipping duplicate load');
                    return;
                  }
                  setWebViewLoading(true);
                  // Set timeout to prevent indefinite loading
                  setTimeout(() => {
                    if (webViewLoading) {
                      setWebViewLoading(false);
                      console.log('WebView loading timeout');
                    }
                  }, 15000); // 15 second timeout
                }}
                onLoadEnd={() => setWebViewLoading(false)}
                onLoad={() => {
                  console.log('WebView content loaded successfully');
                  setWebViewLoading(false);
                }}
                onError={(syntheticEvent) => {
                  const { nativeEvent } = syntheticEvent;
                  console.warn('WebView error:', nativeEvent);
                  setWebViewLoading(false);
                  
                  // Check if this looks like JSON metadata being returned
                  if (nativeEvent.description && nativeEvent.description.includes('JSON')) {
                    console.log('Detected JSON metadata response, switching to Google Docs Viewer');
                    const encodedUrl = encodeURIComponent(webViewUrl);
                    setWebViewUrl(`https://docs.google.com/gview?embedded=true&url=${encodedUrl}`);
                    return;
                  }
                  
                  // Fallback to Google Docs Viewer for PDFs if direct loading fails
                  if (webViewUrl.includes('.pdf') && !webViewUrl.includes('docs.google.com') && retryCount < 2) {
                    const encodedUrl = encodeURIComponent(webViewUrl);
                    console.log('Retrying with Google Docs Viewer (attempt', retryCount + 1, ')');
                    setRetryCount(prev => prev + 1);
                    // Add a small delay to prevent rapid retries
                    setTimeout(() => {
                      setWebViewUrl(`https://docs.google.com/gview?embedded=true&url=${encodedUrl}`);
                    }, 1000);
                  }
                }}
                renderError={(errorDomain, errorCode, errorDesc) => (
                  <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ color: 'red' }}>Failed to load: {errorDesc}</Text>
                    <Text style={{ color: 'gray', marginTop: 10, fontSize: 12 }}>
                      Attempts: {retryCount}/2
                    </Text>
                    {/* Specific check for Firebase metadata issue */}
                    {(webViewUrl.includes('firebasestorage.googleapis.com') || errorDesc.includes('JSON') || errorDesc.includes('metadata')) && (
                      <Text style={{ color: 'orange', marginTop: 10, fontSize: 12, textAlign: 'center', paddingHorizontal: 20 }}>
                        Detected Firebase metadata issue. Trying alternative viewer...
                      </Text>
                    )}
                    <TouchableOpacity
                      style={{ marginTop: 20, padding: 10, backgroundColor: '#3B82F6', borderRadius: 5 }}
                      onPress={() => {
                        // Try opening in browser as fallback
                        Linking.openURL(webViewUrl).catch(() => {
                          Alert.alert('Error', 'Cannot open this file');
                        });
                      }}
                    >
                      <Text style={{ color: 'white' }}>Open in Browser Instead</Text>
                    </TouchableOpacity>
                  </View>
                )}
              />
            ) : (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' }}>
                <Text style={{ fontSize: 16, color: '#64748B' }}>No content to display</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative', // Required for z-index positioning
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 15, // Reduced from 20 for better fit on small screens
    paddingTop: 40, // Increased from 30 to push content down
    paddingBottom: 15,
    zIndex: 4, // Ensure header appears on top
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto', // Push to the right side
    gap: 8, // Add consistent spacing between elements
  },
  themeToggle: {
    padding: 8,
    marginRight: 0, // Removed since we're using gap
  },
  themeIcon: {
    fontSize: 20,
  },
  backButton: {
    padding: 8,
    marginLeft: 5, // Reduced margin for better spacing
  },
  backButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 18, // Slightly reduced font size for better fit
    fontWeight: 'bold',
    flexShrink: 1, // Allow title to shrink if needed
  },
  profileButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4, // Add shadow for better visibility on Android
  },
  profileEmojiContainer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    overflow: 'hidden',
  },
  profileEmoji: {
    fontSize: 20, // Increased slightly for better visibility
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    zIndex: 3, // Ensure content appears above white background
    position: 'relative', // Required for z-index to work
  },
  searchContainer: {
    flexDirection: 'row',
    marginTop: 15,
    marginBottom: 20,
    borderRadius: 25,
    paddingHorizontal: 15,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  searchInput: {
    fontSize: 16,
    paddingVertical: 8,
    minHeight: 40,
  },
  clearButton: {
    padding: 5,
    marginLeft: 10,
  },
  clearButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  levelsContainer: {
    marginBottom: 25,
  },
  levelButton: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 20,
    marginRight: 12,
    alignItems: 'center',
    borderWidth: 2,
    minWidth: 120,
  },
  activeLevelButton: {
    borderColor: '#1E40AF',
  },
  levelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  activeLevelButtonText: {
    color: '#FFFFFF',
  },
  levelCount: {
    fontSize: 12,
    marginTop: 4,
  },
  semestersContainer: {
    marginBottom: 20,
  },
  semesterTab: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 999,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  semesterTabText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.25,
  },
  semesterTabTextActive: {
    fontWeight: '800',
  },
  coursesCount: {
    alignItems: 'center',
    marginBottom: 20,
    paddingVertical: 15,
    borderRadius: 15,
    borderWidth: 2,
  },
  coursesCountText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  coursesSubtitle: {
    fontSize: 14,
  },
  coursesGrid: {
    marginBottom: 30,
  },
  emptyState: {
    paddingVertical: 50,
    alignItems: 'center',
    marginBottom: 30,
  },
  courseCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 2,
  },
  courseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  courseCodeContainer: {
    flex: 1,
  },
  courseCode: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  courseName: {
    fontSize: 14,
    lineHeight: 18,
  },
  ratingContainer: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rating: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#92400E',
  },
  expandIndicator: {
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  expandedContent: {
    marginTop: 15,
  },
  filesSection: {
    marginBottom: 16,
  },
  filesTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  // File Card Styles for Automatic Preview
  fileCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
  },
  fileHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  fileIcon: {
    fontSize: 20,
    marginRight: 12,
    marginTop: 2,
  },
  fileInfo: {
    flex: 1,
  },
  fileTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  fileMetadata: {
    fontSize: 12,
  },
  downloadCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  autoPreview: {
    position: 'relative',
    height: 200,
    marginVertical: 12,
    overflow: 'hidden',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  autoFadeOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  fileActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  openBtn: {
    flex: 1,
    padding: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  downloadBtn: {
    flex: 1,
    padding: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  courseStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  stat: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
  },
  quickStats: {
    marginBottom: 30,
  },
  statsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 15,
    alignItems: 'center',
    marginHorizontal: 6,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  statCardNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  statCardLabel: {
    fontSize: 12,
    color: '#E2E8F0',
    fontWeight: '600',
  },
  // Level Selection Styles
  levelSelectionContent: {
    padding: 15, // Reduced from 20 for better fit on small screens
    paddingTop: 20, // Adjusted for better spacing
  },
  welcomeTitle: {
    fontSize: 28, // Slightly reduced for better proportion
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
    marginTop: 20, // Adjusted margin
    paddingHorizontal: 10, // Add horizontal padding for text
  },
  welcomeSubtitle: {
    fontSize: 14, // Slightly reduced font size
    textAlign: 'center',
    marginBottom: 30, // Reduced margin
    paddingHorizontal: 20, // Add horizontal padding for text
    lineHeight: 20, // Better line height for readability
  },
  levelSelectGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  levelGridTouchable: {
    width: '48%',
    marginBottom: 12,
  },
  levelGridShell: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 152,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  levelGridBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  levelGridAccent: {
    width: 3,
  },
  levelGridContent: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelGridEmojiCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  levelGridEmoji: {
    fontSize: 22,
    lineHeight: 26,
  },
  levelGridTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  levelGridCount: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  levelGridTag: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 14,
    paddingHorizontal: 2,
  },
  velliAssistantWrap: {
    width: '100%',
    marginTop: 8,
    marginBottom: 8,
  },
  velliAssistantTouchable: {
    width: '100%',
  },
  velliAssistantShell: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  velliAssistantInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingRight: 14,
  },
  velliAssistantStripe: {
    width: 3,
    alignSelf: 'stretch',
    minHeight: 52,
  },
  velliAssistantAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginLeft: 12,
    borderWidth: 1,
  },
  velliAssistantTextCol: {
    flex: 1,
    marginLeft: 14,
    marginRight: 10,
    minWidth: 0,
  },
  velliAssistantGreeting: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  velliAssistantSub: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 18,
  },
  // Empty screen style
  emptyScreenText: {
    fontSize: 18,
    textAlign: 'center',
  },
  // Enhanced Header Styles to match dashboard
  enhancedHeaderWrapper: {
    position: 'relative',
    overflow: 'hidden',
  },
  curvedHeaderContainer: {
    height: 80,
    overflow: 'hidden',
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    zIndex: 0,
    marginTop: 30,
  },
  curvedHeaderImage: {
    width: '100%',
    height: '100%',
    zIndex: 0,
  },
  headerTextContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start', // Align to top
    paddingTop: 20, // Move to top
    paddingHorizontal: 20,
    zIndex: 1,
  },
  headerTitleText: {
    fontSize: 24, // Made smaller
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  gradientBlueTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 40,
    zIndex: 1,
  },
  gradientLayer1: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 40,
    backgroundColor: '#1E40AF',
  },
  gradientLayer2: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 40,
    backgroundColor: '#1E40AF',
    borderRadius: 0,
  },
  enhancedHeaderControls: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start', // Align to top
    paddingHorizontal: 20,
    paddingTop: 20, // Move to top
    zIndex: 2,
  },
  previewContainer: {
    flex: 1,
    position: 'relative',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  // Native File Card Styles
  nativeFileCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    marginVertical: 8,
  },
  
  fileTypeBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  
  fileTypeBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  
  previewContentArea: {
    position: 'relative',
  },
  
  nativeLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    zIndex: 10,
  },
  
  nativeLoadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
  },
  
  nativePdfPreview: {
    height: 200,
    backgroundColor: '#FFFFFF',
  },
  
  nativeWebView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  
  nativePreviewFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  
  fallbackIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  
  fallbackTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  
  fallbackSubtitle: {
    fontSize: 14,
  },
  
  previewFooter: {
    borderTopWidth: 1,
    padding: 12,
  },
  
  previewFooterText: {
    fontSize: 12,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  
  nativeImagePreview: {
    height: 200,
    position: 'relative',
  },
  
  nativePreviewImage: {
    width: '100%',
    height: '100%',
  },
  
  nativeTextPreview: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  
  textPreviewIcon: {
    fontSize: 32,
    marginBottom: 12,
  },
  
  textPreviewName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  
  textPreviewHint: {
    fontSize: 14,
    textAlign: 'center',
  },
  
  nativeGenericPreview: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  
  genericFileIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  
  genericFileType: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  
  genericPreviewText: {
    fontSize: 12,
  },

  // Decorated Preview Card Styles
  decoratedPreviewCard: {
    borderRadius: 12,
    overflow: 'hidden',
    margin: 8,
  },
  
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.1)',
  },
  
  pdfIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  
  previewHeaderText: {
    flex: 1,
  },
  
  previewTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  
  previewSubtitle: {
    fontSize: 12,
  },
  
  previewContent: {
    padding: 16,
  },
  
  pagePreview: {
    height: 120,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  
  pageNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  
  pageText: {
    fontSize: 14,
  },
  
  imagePlaceholder: {
    height: 120,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  
  imageIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  
  imageText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  
  imageHint: {
    fontSize: 12,
  },
  
  textPlaceholder: {
    height: 120,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  
  textIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  
  textText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  
  textHint: {
    fontSize: 12,
  },
  
  genericPlaceholder: {
    height: 120,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  
  genericIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  
  genericText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  
  genericHint: {
    fontSize: 12,
  },
  
  previewDetails: {
    gap: 8,
  },
  
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  
  detailLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
  },

  textPreview: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    padding: 10,
  },
  
  // Auto Preview Styles
  autoPreviewHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: 12,
  },
  
  previewBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
    overflow: 'hidden',
  },
  
  pdfPreviewContainer: {
    position: 'relative',
    backgroundColor: 'white',
    borderRadius: 12,
    overflow: 'hidden',
    minHeight: 250,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  
  pdfPreviewFrame: {
    width: '100%',
    height: 250,
    borderWidth: 0,
  },
  
  previewInfo: {
    marginTop: 12,
    alignItems: 'center',
  },
  
  previewInfoText: {
    fontSize: 13,
    textAlign: 'center',
  },
  
  genericPreview: {
    borderRadius: 12,
    minHeight: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '500',
  },

});

export default LearningScreen;

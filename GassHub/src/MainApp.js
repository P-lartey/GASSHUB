import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Dimensions,
  Modal,
  StatusBar,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import WebView from 'react-native-webview';
import MainTabBar from './components/MainTabBar';
import AppLaunchSplash from './components/AppLaunchSplash';
import SignInScreen from './screens/SignInScreen';
import SignUpScreen from './screens/SignUpScreen';
import PasswordResetScreen from './screens/PasswordResetScreen';
import DashboardScreen from './screens/DashboardScreen';
import LearningScreen from './screens/LearningScreen';
import CareersScreen from './screens/CareersScreen';
import AnnouncementsScreen from './screens/AnnouncementsScreen';
import ChatScreen from './screens/ChatScreen';
import CamChatHubHost from './components/camChat/CamChatHubHost';
import PrivateChatsListScreen from './screens/PrivateChatsListScreen';
import ProfileScreen from './screens/ProfileScreen';
import PersonalInfoScreen from './screens/PersonalInfoScreen';
import AboutUsScreen from './screens/AboutUsScreen';
import ReportConcernScreen from './screens/ReportConcern';
import { useTheme } from './theme/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { MainTabBarScrollContext } from './contexts/MainTabBarScrollContext';
import { useUnreadCounts } from './hooks/useUnreadCounts';
import { usePushNotificationBootstrap } from './hooks/useNotifications';
import { usePrivateDmRoster } from './hooks/usePrivateDmRoster';
import NotificationSettingsScreen from './screens/NotificationSettingsScreen';

const { height } = Dimensions.get('window');

const MAIN_TAB_KEYS = new Set(['dashboard', 'learning', 'careers', 'chat', 'announcements']);
/** Main tabs that show the bottom tab bar (excludes chat — full-bleed messaging). */
const TAB_BAR_CHROME_TABS = new Set(['dashboard', 'learning', 'careers', 'announcements']);
/** Space for flat icon tab bar + home indicator (keep in sync with MainTabBar layout). */
function useMainTabBottomInset() {
  const insets = useSafeAreaInsets();
  const base = 58 + Math.max(insets.bottom, 8);
  return base;
}

/** Slide tab bar off-screen (px) — tuned to bar height */
const TAB_BAR_HIDE_OFFSET = 78;

// Main App Component with Authentication
const MainAppContent = () => {
  const { isDarkMode, colors } = useTheme();
  const { isAuthenticated, loading, signupFlowActive, currentUser, userDetails } = useAuth();
  const { counts: tabBadgeCounts } = useUnreadCounts(currentUser);

  /** After auth resolves, keep branded splash briefly for signed-in users (cold open). */
  const [authLaunchHold, setAuthLaunchHold] = useState(true);
  useLayoutEffect(() => {
    if (loading) return undefined;
    if (currentUser && !signupFlowActive) {
      const t = setTimeout(() => setAuthLaunchHold(false), 2100);
      return () => clearTimeout(t);
    }
    setAuthLaunchHold(false);
    return undefined;
  }, [loading, currentUser?.uid, signupFlowActive]);

  const splashNeeded = loading || authLaunchHold;
  const [renderSplash, setRenderSplash] = useState(true);
  useEffect(() => {
    if (splashNeeded) {
      setRenderSplash(true);
      return undefined;
    }
    const id = setTimeout(() => setRenderSplash(false), 480);
    return () => clearTimeout(id);
  }, [splashNeeded]);
  const insets = useSafeAreaInsets();
  const mainTabBottomInset = useMainTabBottomInset();
  const [activeTab, setActiveTab] = useState('SignUp');
  /** Campus chat stack: campus feed | private list | 1:1 DM (ChatScreen in dm mode). */
  const [chatStack, setChatStack] = useState({ screen: 'campus' });
  /**
   * When true, campus ChatScreen may show CamChatEntrySplash (opening Chat from tab bar / home).
   * Cleared when user moves into private list or DMs, or returns from private list to campus, so the splash does not replay.
   */
  const [showCampusChatEntrySplash, setShowCampusChatEntrySplash] = useState(true);
  const [camChatHubMode, setCamChatHubMode] = useState(null);
  const [camChatUsersFocusUid, setCamChatUsersFocusUid] = useState(null);
  const [tabBarHidden, setTabBarHidden] = useState(false);
  const tabBarTranslateY = useRef(new Animated.Value(0)).current;
  const lastScrollAtBottomRef = useRef(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isWebViewModalVisible, setIsWebViewModalVisible] = useState(false);
  const [webViewUrl, setWebViewUrl] = useState('');
  const [isAnimating, setIsAnimating] = useState(false);
  const fadeAnim = useState(new Animated.Value(1))[0];
  const slideAnim = useState(new Animated.Value(0))[0];

  const rosterSelfForBadge = useMemo(() => {
    if (!currentUser || !userDetails) return null;
    const rawName = String(userDetails?.name || '').trim();
    const first = String(userDetails?.firstName || '').trim();
    const last = String(userDetails?.lastName || '').trim();
    const displayName =
      rawName || [first, last].filter(Boolean).join(' ') || first || 'Member';
    const email = String(currentUser?.email || userDetails?.email || '').trim();
    const handle = email.includes('@') ? email.split('@')[0].toLowerCase() : 'member';
    return {
      displayName,
      handle,
      profilePhotoUrl: String(userDetails?.profilePhotoUrl || '').trim(),
      programLabel:
        String(userDetails?.departmentName || userDetails?.programName || userDetails?.level || '').trim() ||
        'Program',
    };
  }, [currentUser, userDetails]);

  const { peers: dmRosterPeers } = usePrivateDmRoster(currentUser?.uid, rosterSelfForBadge);
  const privateDmUnreadTotal = useMemo(
    () =>
      dmRosterPeers.reduce((sum, p) => {
        const n = Number(p.unreadCount);
        return sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
      }, 0),
    [dmRosterPeers]
  );

  const pendingDmPeerUidRef = useRef(null);
  const openPrivateDmForPush = useCallback(
    (peerUid) => {
      const p = String(peerUid || '').trim();
      if (!p) return;
      if (!currentUser?.uid) {
        pendingDmPeerUidRef.current = p;
        return;
      }
      setActiveTab('chat');
      setShowCampusChatEntrySplash(false);
      setChatStack({ screen: 'privateDm', peer: { peerUid: p } });
    },
    [currentUser?.uid]
  );

  useEffect(() => {
    if (!currentUser?.uid || !pendingDmPeerUidRef.current) return;
    const pending = pendingDmPeerUidRef.current;
    pendingDmPeerUidRef.current = null;
    openPrivateDmForPush(pending);
  }, [currentUser?.uid, openPrivateDmForPush]);

  // Route off auth screens after login; do NOT force "dashboard" on every tab change (that broke navigation).
  useEffect(() => {
    if (!loading) {
      if (isAuthenticated() && !signupFlowActive) {
        const authOnlyScreens = ['SignUp', 'SignIn', 'PasswordReset'];
        if (authOnlyScreens.includes(activeTab)) {
          setActiveTab('dashboard');
        }
      } else if (!isAuthenticated()) {
        const allowUnauthenticatedScreen = ['SignUp', 'SignIn', 'PasswordReset'].includes(activeTab);
        if (!allowUnauthenticatedScreen) {
          setActiveTab('SignUp');
        }
      }
    }
  }, [isAuthenticated, loading, signupFlowActive, activeTab]);

  useEffect(() => {
    if (activeTab !== 'chat') {
      setCamChatHubMode(null);
      setCamChatUsersFocusUid(null);
    }
  }, [activeTab]);

  const closeCamChatHub = useCallback(() => {
    setCamChatHubMode(null);
    setCamChatUsersFocusUid(null);
  }, []);

  const handleCamChatHubOpenSub = useCallback((k) => {
    if (k === 'users') setCamChatUsersFocusUid(null);
    setCamChatHubMode(k);
  }, []);

  const openUserInCamChatDirectory = useCallback((uid) => {
    const u = String(uid || '').trim();
    if (!u) return;
    setCamChatUsersFocusUid(u);
    setCamChatHubMode('users');
  }, []);

  // Handle login success
  const handleLoginSuccess = () => {
    setActiveTab('dashboard');
    animateTransition();
  };

  // Handle logout
  const handleLogout = () => {
    setActiveTab('SignUp');
    animateTransition();
  };

  // Animation for screen transitions
  const animateTransition = () => {
    setIsAnimating(true);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      })
    ]).start(() => setIsAnimating(false));
  };

  // Reset animation values
  const resetAnimations = () => {
    fadeAnim.setValue(0);
    slideAnim.setValue(height);
  };

  // Handle tab changes with animations
  const handleTabChange = (tab) => {
    console.log('handleTabChange called with tab:', tab);
    if (tab !== activeTab) {
      console.log('Changing from', activeTab, 'to', tab);
      setActiveTab(tab);
      animateTransition();
    }
  };

  const openMainTabFromPush = useCallback(
    (tab) => {
      const t = String(tab || '').trim();
      if (!MAIN_TAB_KEYS.has(t)) return;
      if (t !== activeTab) {
        setActiveTab(t);
        animateTransition();
      }
    },
    [activeTab]
  );

  const { foregroundNotif, dismissForegroundBanner } = usePushNotificationBootstrap({
    uid: currentUser?.uid || null,
    onOpenPrivateDm: openPrivateDmForPush,
    onOpenMainTabFromPush: openMainTabFromPush,
    tabChatUnread: tabBadgeCounts.chat || 0,
    privateDmUnread: privateDmUnreadTotal,
  });

  useEffect(() => {
    if (activeTab !== 'chat') {
      setChatStack({ screen: 'campus' });
      setShowCampusChatEntrySplash(true);
    }
  }, [activeTab]);

  const showMainTabBar = MAIN_TAB_KEYS.has(activeTab) && !splashNeeded;
  const showTabBarChrome = TAB_BAR_CHROME_TABS.has(activeTab) && !splashNeeded;

  const hideTabBarAnimated = useCallback(() => {
    setTabBarHidden(true);
    Animated.timing(tabBarTranslateY, {
      toValue: TAB_BAR_HIDE_OFFSET,
      duration: 320,
      useNativeDriver: true,
    }).start();
  }, [tabBarTranslateY]);

  const showTabBarAnimated = useCallback(() => {
    setTabBarHidden(false);
    Animated.timing(tabBarTranslateY, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [tabBarTranslateY]);

  /** Hide tab bar when not scrolled to bottom; show when at bottom (or content fits). */
  const onMainVerticalScroll = useCallback(
    (e) => {
      if (!TAB_BAR_CHROME_TABS.has(activeTab)) return;
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      const scrollY = contentOffset.y;
      const vh = layoutMeasurement.height;
      const ch = contentSize.height;
      const threshold = 28;
      const atBottom = ch <= vh + 4 || scrollY + vh >= ch - threshold;
      if (atBottom === lastScrollAtBottomRef.current) return;
      lastScrollAtBottomRef.current = atBottom;
      if (atBottom) {
        showTabBarAnimated();
      } else {
        hideTabBarAnimated();
      }
    },
    [activeTab, showTabBarAnimated, hideTabBarAnimated]
  );

  useEffect(() => {
    if (!showMainTabBar) {
      tabBarTranslateY.setValue(0);
      setTabBarHidden(false);
      return;
    }
    if (!showTabBarChrome) {
      tabBarTranslateY.setValue(0);
      setTabBarHidden(false);
      return;
    }
    lastScrollAtBottomRef.current = true;
    showTabBarAnimated();
  }, [activeTab, showMainTabBar, showTabBarChrome, showTabBarAnimated, tabBarTranslateY]);

  const effectiveTabBarPad =
    activeTab === 'chat'
      ? Math.max(insets.bottom, 8)
      : showTabBarChrome
        ? tabBarHidden
          ? Math.max(insets.bottom, 6)
          : mainTabBottomInset
        : 0;

  const tabBarScrollContextValue = useMemo(
    () => ({ onVerticalScroll: onMainVerticalScroll }),
    [onMainVerticalScroll]
  );
  const screenPadStyle = effectiveTabBarPad ? { paddingBottom: effectiveTabBarPad } : {};
  const screenFill = { backgroundColor: colors.background };

  // While splash is up, skip mounting main UI (faster handoff, no tab bar flash).
  const renderActiveScreen = () => {
    if (splashNeeded) {
      return null;
    }

    switch (activeTab) {
      case 'SignIn':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <SignInScreen navigation={{ navigate: handleTabChange, goBack: () => handleTabChange('SignUp') }} />
          </Animated.View>
        );
      case 'SignUp':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <SignUpScreen navigation={{ navigate: handleTabChange, goBack: () => handleTabChange('SignUp') }} />
          </Animated.View>
        );
      case 'PasswordReset':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <PasswordResetScreen navigation={{ navigate: handleTabChange, goBack: () => handleTabChange('SignIn') }} />
          </Animated.View>
        );
      case 'dashboard':
        return (
          <Animated.View
            style={[
              styles.screenContainer,
              screenFill,
              screenPadStyle,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <DashboardScreen navigation={{ navigate: handleTabChange }} onLogout={handleLogout} />
          </Animated.View>
        );
      case 'learning':
        return (
          <Animated.View
            style={[
              styles.screenContainer,
              screenFill,
              screenPadStyle,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <LearningScreen
              navigation={{ navigate: handleTabChange }}
              onBackPress={() => handleTabChange('dashboard')}
            />
          </Animated.View>
        );
      case 'careers':
        return (
          <Animated.View
            style={[
              styles.screenContainer,
              screenFill,
              screenPadStyle,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <CareersScreen
              navigation={{ navigate: handleTabChange }}
              onBackPress={() => handleTabChange('dashboard')}
            />
          </Animated.View>
        );
      case 'announcements':
        return (
          <Animated.View
            style={[
              styles.screenContainer,
              screenFill,
              screenPadStyle,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <AnnouncementsScreen
              navigation={{ navigate: handleTabChange }}
              onBackPress={() => handleTabChange('dashboard')}
            />
          </Animated.View>
        );
      case 'chat':
        return (
          <Animated.View
            style={[
              styles.screenContainer,
              screenFill,
              screenPadStyle,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {chatStack.screen === 'privateList' ? (
              <PrivateChatsListScreen
                onBack={() => {
                  setShowCampusChatEntrySplash(false);
                  setChatStack({ screen: 'campus' });
                }}
                onSelectPeer={(peer) => {
                  setShowCampusChatEntrySplash(false);
                  setChatStack({ screen: 'privateDm', peer });
                }}
              />
            ) : chatStack.screen === 'privateDm' && chatStack.peer ? (
              <ChatScreen
                dmPeer={chatStack.peer}
                showCampusChatEntrySplash={false}
                onBackPress={() => setChatStack({ screen: 'privateList' })}
                onOpenCamChatHub={() => setCamChatHubMode('menu')}
                onOpenUserInDirectory={openUserInCamChatDirectory}
              />
            ) : (
              <ChatScreen
                showCampusChatEntrySplash={showCampusChatEntrySplash}
                onBackPress={() => handleTabChange('dashboard')}
                onOpenPrivateChats={() => {
                  setShowCampusChatEntrySplash(false);
                  setChatStack({ screen: 'privateList' });
                }}
                onOpenCamChatHub={() => setCamChatHubMode('menu')}
                onOpenUserInDirectory={openUserInCamChatDirectory}
              />
            )}
            <CamChatHubHost
              mode={camChatHubMode}
              usersFocusUserId={camChatUsersFocusUid}
              onClose={closeCamChatHub}
              onOpenSub={handleCamChatHubOpenSub}
            />
          </Animated.View>
        );
      case 'profile':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <ProfileScreen 
              navigation={{ navigate: handleTabChange }} 
              onBackPress={() => handleTabChange('dashboard')} 
            />
          </Animated.View>
        );
      case 'personal-info':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <PersonalInfoScreen 
              navigation={{ navigate: handleTabChange }} 
              onBackPress={() => handleTabChange('profile')} 
            />
          </Animated.View>
        );
      case 'AboutUs':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <AboutUsScreen 
              navigation={{ navigate: handleTabChange }} 
              onBackPress={() => handleTabChange('profile')} 
            />
          </Animated.View>
        );
      case 'report-concern':
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <ReportConcernScreen 
              navigation={{ navigate: handleTabChange }} 
              onBackPress={() => handleTabChange('profile')} 
            />
          </Animated.View>
        );
      case 'notification-settings':
        return (
          <Animated.View
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <NotificationSettingsScreen
              navigation={{
                goBack: () => handleTabChange('profile'),
                navigate: handleTabChange,
              }}
            />
          </Animated.View>
        );
      default:
        return (
          <Animated.View 
            style={[
              styles.screenContainer,
              screenFill,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <SignUpScreen navigation={{ navigate: handleTabChange, goBack: () => handleTabChange('SignUp') }} />
          </Animated.View>
        );
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: splashNeeded ? '#000000' : colors.background }]}
      edges={['top']}
    >
      <StatusBar
        barStyle={splashNeeded || isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={splashNeeded ? '#000000' : colors.background}
      />

      {foregroundNotif && currentUser && !splashNeeded ? (
        <Pressable
          onPress={dismissForegroundBanner}
          style={[
            styles.pushBanner,
            { backgroundColor: isDarkMode ? 'rgba(30,58,95,0.95)' : 'rgba(219,234,254,0.98)' },
          ]}
        >
          <Text
            style={[styles.pushBannerTitle, { color: isDarkMode ? '#f1f5f9' : '#0f172a' }]}
            numberOfLines={1}
          >
            {foregroundNotif.request?.content?.title || 'Notification'}
          </Text>
          <Text
            style={[styles.pushBannerBody, { color: isDarkMode ? '#94a3b8' : '#334155' }]}
            numberOfLines={2}
          >
            {foregroundNotif.request?.content?.body || ''}
          </Text>
        </Pressable>
      ) : null}

      <View
        style={[styles.mainStack, { backgroundColor: splashNeeded ? '#000000' : colors.background }]}
        pointerEvents={splashNeeded ? 'none' : 'auto'}
      >
        <MainTabBarScrollContext.Provider value={tabBarScrollContextValue}>
          {renderActiveScreen()}
        </MainTabBarScrollContext.Provider>
        {showTabBarChrome && tabBarHidden ? (
          <Pressable
            style={[styles.tabPeekStrip, { paddingBottom: Math.max(insets.bottom, 4) }]}
            onPress={() => {
              showTabBarAnimated();
            }}
            accessibilityRole="button"
            accessibilityLabel="Show navigation bar"
          >
            <View style={[styles.tabPeekPill, { backgroundColor: isDarkMode ? '#2a3140' : '#cbd5e1' }]} />
          </Pressable>
        ) : null}
        {showTabBarChrome ? (
          <Animated.View
            style={[
              styles.tabBarHost,
              {
                transform: [{ translateY: tabBarTranslateY }],
              },
            ]}
            pointerEvents="box-none"
          >
            <MainTabBar
              activeTab={activeTab}
              badgeCounts={tabBadgeCounts}
              onNavigate={(key) => {
                handleTabChange(key);
                showTabBarAnimated();
              }}
            />
          </Animated.View>
        ) : null}
      </View>

      {/* WebView Modal */}
      <Modal
        animationType="slide"
        transparent={false}
        visible={isWebViewModalVisible}
        onRequestClose={() => setIsWebViewModalVisible(false)}
      >
        <View style={styles.webViewContainer}>
          <View style={styles.webViewHeader}>
            <TouchableOpacity 
              style={styles.closeButton}
              onPress={() => setIsWebViewModalVisible(false)}
            >
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>
          </View>
          {webViewUrl ? (
            <WebView
              source={{ uri: webViewUrl }}
              style={styles.webView}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              startInLoadingState={true}
              scalesPageToFit={true}
            />
          ) : null}
        </View>
        </Modal>
      {renderSplash ? (
        <View style={styles.splashHost} pointerEvents="box-none">
          <AppLaunchSplash active={splashNeeded} />
        </View>
      ) : null}
    </SafeAreaView>
  );
};

// Main App Wrapper with Auth Provider
const MainApp = () => {
  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mainStack: {
    flex: 1,
    position: 'relative',
  },
  tabBarHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
  },
  tabPeekStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 99,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 6,
  },
  tabPeekPill: {
    width: 42,
    height: 5,
    borderRadius: 3,
    opacity: 0.85,
  },
  splashHost: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10001,
  },
  screenContainer: {
    flex: 1,
  },
  pushBanner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148,163,184,0.35)',
  },
  pushBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  pushBannerBody: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  webViewHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 10,
    backgroundColor: '#F8F9FA',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  closeButton: {
    padding: 10,
    backgroundColor: '#FF6B6B',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  webView: {
    flex: 1,
  },
});

export default MainApp;
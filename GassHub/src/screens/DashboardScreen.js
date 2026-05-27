import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  Image,
  Animated,
  ActivityIndicator,
  Pressable,
  Linking,
  Platform,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import {
  useSlideshowItems,
  useDashboardSettings,
  useDashboardQuickAccess,
  DEFAULT_QUICK_ACCESS_ITEMS,
  useInternships,
  useJobOpportunities,
  useSkillDevelopment,
} from '../hooks/useFirestoreData';
import { useUnreadCounts, UNREAD_TARGET_TO_SECTION } from '../hooks/useUnreadCounts';
import { APP_SHELL } from '../theme/appShellTheme';
import FeedDecorativeHeader from '../components/FeedDecorativeHeader';
import { ShinyBorderFrame } from '../components/chat/ShinyChatChrome';
import { useMainTabBarScrollReporter } from '../contexts/MainTabBarScrollContext';

const { width } = Dimensions.get('window');
/** Match horizontal padding of quick-access grid (`blockPad` 20 + card layout). */
const CONTENT_H_PAD = 20;
const CARD_WIDTH = width - CONTENT_H_PAD * 2;
const CARD_GAP = 12;
const ITEM_STRIDE = CARD_WIDTH + CARD_GAP;
const SIDE_INSET = CONTENT_H_PAD;

const TARGET_TO_IONICON = {
  learning: 'book-outline',
  careers: 'briefcase-outline',
  announcements: 'notifications-outline',
  chat: 'chatbubble-outline',
};

/** Match bottom tab bar glyphs; color comes from `th.accent` in QuickTile. */
function resolveQuickIcon(tile) {
  const target = tile.targetScreen;
  if (target === 'chat') return 'chatbubble-outline';
  if (target === 'announcements') return 'notifications-outline';
  const k = tile.iconKey && String(tile.iconKey).trim();
  if (k) return k;
  return TARGET_TO_IONICON[target] || 'apps-outline';
}

const DashboardScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { isDarkMode, toggleTheme } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const { getUserFirstNameAsync, currentUser } = useAuth();
  const [userName, setUserName] = useState('Student');
  const lastNav = useRef(0);

  /** Per-section unread counts (chat, learning, announcements, careers). */
  const { counts: unreadCounts, markSeen: markSectionSeen } = useUnreadCounts(currentUser);

  const headerAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;

  const { items: slideshowItems, loading: slideshowLoading } = useSlideshowItems();
  const { settings: dashSettings } = useDashboardSettings();
  const { items: quickAccessRemote, loading: quickLoading } = useDashboardQuickAccess();

  const { internships } = useInternships();
  const { jobs } = useJobOpportunities();
  const { skills } = useSkillDevelopment();

  const heroScrollRef = useRef(null);
  const [heroLogicalIndex, setHeroLogicalIndex] = useState(0);
  const autoTimer = useRef(null);

  const navigateWithDebounce = useCallback(
    (screen) => {
      const now = Date.now();
      if (now - lastNav.current < 450) return;
      lastNav.current = now;
      const section = UNREAD_TARGET_TO_SECTION[screen];
      if (section) {
        // Clear the unread badge as soon as the user opens that section.
        markSectionSeen(section);
      }
      navigation.navigate(screen);
    },
    [navigation, markSectionSeen]
  );

  const tabBarVerticalScroll = useMainTabBarScrollReporter();
  const onShellVerticalScroll = useCallback(
    (e) => {
      tabBarVerticalScroll?.onVerticalScroll?.(e);
    },
    [tabBarVerticalScroll]
  );

  useEffect(() => {
    getUserFirstNameAsync().then((n) => setUserName(n || 'Student'));
  }, [getUserFirstNameAsync]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerAnim, { toValue: 1, duration: 520, useNativeDriver: true }),
      Animated.timing(contentAnim, { toValue: 1, duration: 640, delay: 80, useNativeDriver: true }),
    ]).start();
  }, [headerAnim, contentAnim]);

  const n = slideshowItems.length;

  const syncHeroIndexFromOffset = useCallback(
    (offsetX) => {
      if (!n) return;
      const idx = Math.round(offsetX / ITEM_STRIDE);
      setHeroLogicalIndex(Math.max(0, Math.min(n - 1, idx)));
    },
    [n]
  );

  useEffect(() => {
    if (autoTimer.current) clearInterval(autoTimer.current);
    if (!n || slideshowLoading) return;
    autoTimer.current = setInterval(() => {
      setHeroLogicalIndex((prev) => {
        const next = n <= 1 ? 0 : (prev + 1) % n;
        try {
          heroScrollRef.current?.scrollTo({ x: next * ITEM_STRIDE, y: 0, animated: true });
        } catch {
          /* ignore */
        }
        return next;
      });
    }, 5200);
    return () => {
      if (autoTimer.current) clearInterval(autoTimer.current);
    };
  }, [n, slideshowLoading]);

  const quickTiles = useMemo(() => {
    const remote = (quickAccessRemote || []).filter((x) => x.active !== false);
    if (remote.length > 0) return remote;
    return DEFAULT_QUICK_ACCESS_ITEMS;
  }, [quickAccessRemote]);

  const trendingMix = useMemo(() => {
    const ti = (internships || []).slice(0, 4).map((x) => ({ ...x, _t: 'internship' }));
    const tj = (jobs || []).slice(0, 4).map((x) => ({ ...x, _t: 'job' }));
    const ts = (skills || []).slice(0, 4).map((x) => ({
      ...x,
      _t: 'skill',
      title: x.title || 'Skill resource',
      company: x.platform || 'Skill development',
    }));
    return [...ti, ...tj, ...ts].slice(0, 12);
  }, [internships, jobs, skills]);

  const trendingScrollRef = useRef(null);
  const [trendingLogicalIndex, setTrendingLogicalIndex] = useState(0);
  const trendingTimer = useRef(null);
  const trendCount = trendingMix.length;

  const syncTrendingIndexFromOffset = useCallback(
    (offsetX) => {
      if (!trendCount) return;
      const idx = Math.round(offsetX / ITEM_STRIDE);
      setTrendingLogicalIndex(Math.max(0, Math.min(trendCount - 1, idx)));
    },
    [trendCount]
  );

  useEffect(() => {
    setTrendingLogicalIndex(0);
    try {
      trendingScrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
    } catch {
      /* ignore */
    }
  }, [trendCount]);

  useEffect(() => {
    if (trendingTimer.current) clearInterval(trendingTimer.current);
    if (trendCount <= 1) return;
    trendingTimer.current = setInterval(() => {
      setTrendingLogicalIndex((prev) => {
        const next = trendCount <= 1 ? 0 : (prev + 1) % trendCount;
        try {
          trendingScrollRef.current?.scrollTo({ x: next * ITEM_STRIDE, y: 0, animated: true });
        } catch {
          /* ignore */
        }
        return next;
      });
    }, 5200);
    return () => {
      if (trendingTimer.current) clearInterval(trendingTimer.current);
    };
  }, [trendCount]);

  const onTrendingPress = useCallback(
    (row) => {
      if (row._t === 'skill') navigateWithDebounce('learning');
      else navigateWithDebounce('careers');
    },
    [navigateWithDebounce]
  );

  const getTrendingImageUri = useCallback((row) => {
    if (row._t === 'skill') {
      return String(row.imageUrl || row.bannerImage || row.headerImage || '').trim();
    }
    // Jobs & internships: same resolution as full feed cards — admin headerImage when set
    return String(
      row.imageUrl ||
        row.bannerImage ||
        row.headerImage ||
        row.bannerUrl ||
        row.companyLogo ||
        row.logoUrl ||
        ''
    ).trim();
  }, []);

  const todayLabel = useMemo(() => {
    const d = new Date();
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }, []);

  const openCta = (url) => {
    if (!url || !String(url).trim()) return;
    const u = String(url).trim();
    if (u.startsWith('http://') || u.startsWith('https://')) {
      Linking.openURL(u);
    } else {
      Linking.openURL(u).catch(() => {});
    }
  };

  const renderHero = ({ item }) => {
    const ctaLabel = item.ctaLabel || item.ctaText;
    const ctaUrl = item.ctaUrl || item.ctaLink;
    return (
      <View style={[styles.heroCard, { width: CARD_WIDTH }]}>
        <View style={styles.heroMediaWrap}>
          {item.mediaType === 'video' ? (
            <Video
              source={{ uri: item.mediaUrl }}
              style={StyleSheet.absoluteFill}
              resizeMode={ResizeMode.COVER}
              isLooping
              shouldPlay
              isMuted
            />
          ) : (
            <Image source={{ uri: item.mediaUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          )}
          <View style={styles.heroOverlay} />
          <View style={styles.heroFloatingBadge}>
            <Ionicons name="ribbon-outline" size={12} color="rgba(255,255,255,0.95)" style={styles.heroBadgeIcon} />
            <Text style={styles.heroBadgeText}>Featured</Text>
          </View>
          <View style={styles.heroTextBlock}>
            {!!item.title && <Text style={styles.heroTitle}>{item.title}</Text>}
            {!!item.description && (
              <Text style={styles.heroDesc} numberOfLines={3}>
                {item.description}
              </Text>
            )}
            {!!ctaLabel && !!ctaUrl && (
              <TouchableOpacity style={styles.heroCta} onPress={() => openCta(ctaUrl)} activeOpacity={0.85}>
                <Text style={styles.heroCtaText}>{ctaLabel}</Text>
                <Ionicons name="arrow-forward" size={16} color="rgba(241,245,249,0.95)" style={styles.heroCtaArrowIcon} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  };

  const QuickTile = ({ tile }) => {
    const scale = useRef(new Animated.Value(1)).current;
    const onPressIn = () => Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }).start();
    const onPressOut = () => Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    const target = tile.targetScreen || 'learning';
    const iconName = resolveQuickIcon(tile);
    const section = UNREAD_TARGET_TO_SECTION[target];
    const unread = section ? unreadCounts[section] || 0 : 0;
    return (
      <Pressable
        onPress={() => navigateWithDebounce(target)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        android_ripple={{ color: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }}
        style={styles.quickPressable}
      >
        <Animated.View
          style={[
            styles.quickCard,
            {
              transform: [{ scale }],
              shadowColor: '#000',
            },
          ]}
        >
          <ShinyBorderFrame
            isDark={isDarkMode}
            borderRadius={14}
            borderWidth={1}
            innerBackgroundColor={th.surfaceElevated}
            style={styles.quickShinyFrame}
          >
            <View style={styles.quickInner}>
              <View style={[styles.quickIconWrap, { backgroundColor: th.accentSoft }]}>
                <Ionicons name={iconName} size={22} color={th.accent} />
              </View>
              <Text
                style={[styles.quickTitle, { color: th.text }]}
                numberOfLines={2}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >
                {tile.title}
              </Text>
              {!!tile.subtitle && (
                <Text
                  style={[styles.quickSub, { color: th.textMuted }]}
                  numberOfLines={2}
                  ellipsizeMode="tail"
                  maxFontSizeMultiplier={1.2}
                >
                  {tile.subtitle}
                </Text>
              )}
            </View>
          </ShinyBorderFrame>
          {unread > 0 ? (
            <View
              style={[
                styles.unreadBadge,
                { backgroundColor: th.accent, borderColor: th.surfaceElevated },
              ]}
              pointerEvents="none"
              accessibilityLabel={`${unread} new`}
            >
              <Text style={styles.unreadBadgeText} numberOfLines={1} allowFontScaling={false}>
                {unread > 99 ? '99+' : String(unread)}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: th.bg }]}>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        translucent
        backgroundColor="transparent"
      />
      <Animated.View
        style={[
          styles.headerShell,
          {
            paddingTop: insets.top + 6,
            backgroundColor: th.surface,
            borderBottomColor: th.border,
          },
          {
            opacity: headerAnim,
            transform: [
              {
                translateY: headerAnim.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }),
              },
            ],
          },
        ]}
      >
        <View style={[styles.headerBlobA, { backgroundColor: th.headerBlob }]} />
        <View style={[styles.headerBlobB, { backgroundColor: th.headerBlob }]} />
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <Text style={[styles.welcomeLine, { color: th.text }]} numberOfLines={1}>
              Yoo, {userName}
            </Text>
            <Text style={[styles.dateLine, { color: th.textMuted }]}>{todayLabel}</Text>
          </View>
          <TouchableOpacity
            style={[
              styles.iconCircle,
              { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' },
            ]}
            onPress={() => navigateWithDebounce('announcements')}
          >
            <Ionicons name="notifications-outline" size={20} color={th.textMuted} />
            <View style={[styles.notifDot, { borderColor: th.surface }]} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.iconCircle,
              { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' },
            ]}
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <Ionicons name={isDarkMode ? 'sunny-outline' : 'moon-outline'} size={20} color={th.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.iconCircle,
              { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' },
            ]}
            onPress={() => navigation.navigate('profile')}
          >
            <Ionicons name="person-outline" size={20} color={th.textMuted} />
          </TouchableOpacity>
        </View>
      </Animated.View>

      <Animated.View style={{ flex: 1, opacity: contentAnim }}>
        <ScrollView
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollInner}
          onScroll={onShellVerticalScroll}
          scrollEventThrottle={16}
        >
          {/* Hero carousel */}
          <View style={styles.heroSection}>
            <Text style={[styles.sectionLabel, { color: th.textMuted }]}>Highlights</Text>
            {slideshowLoading ? (
              <View style={styles.heroLoading}>
                <ActivityIndicator color={th.accent} />
              </View>
            ) : n === 0 ? (
              <View
                style={[
                  styles.heroEmpty,
                  { backgroundColor: isDarkMode ? 'rgba(22,27,34,0.9)' : '#ffffff', borderColor: th.border },
                ]}
              >
                <Text style={[styles.heroEmptyTitle, { color: th.text }]}>Banners coming soon</Text>
                <Text style={[styles.heroEmptySub, { color: th.textMuted }]}>
                  Your team can add hero slides from the admin dashboard.
                </Text>
              </View>
            ) : (
              <>
                <ScrollView
                  ref={heroScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  snapToInterval={ITEM_STRIDE}
                  snapToAlignment="start"
                  disableIntervalMomentum
                  bounces={false}
                  contentContainerStyle={{ paddingHorizontal: SIDE_INSET, paddingVertical: 8 }}
                  onMomentumScrollEnd={(e) => syncHeroIndexFromOffset(e.nativeEvent.contentOffset.x)}
                >
                  {slideshowItems.map((item) => (
                    <View key={item.id} style={styles.heroSlideStride}>
                      {renderHero({ item })}
                    </View>
                  ))}
                </ScrollView>
                <View style={styles.dotsRow}>
                  {slideshowItems.map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.dot,
                        i === heroLogicalIndex
                          ? { backgroundColor: th.accent, width: 22 }
                          : { backgroundColor: isDarkMode ? '#2a3140' : '#cbd5e1' },
                        i > 0 && styles.dotSpacing,
                      ]}
                    />
                  ))}
                </View>
              </>
            )}
          </View>

          {/* Quick access */}
          <View style={styles.blockPad}>
            <View style={styles.sectionHeadRow}>
              <Text style={[styles.sectionTitle, { color: th.text }]}>
                {dashSettings.quickAccessTitle || 'Quick access'}
              </Text>
              {quickLoading ? <ActivityIndicator size="small" color={th.accent} /> : null}
            </View>
            <View style={styles.quickGrid}>
              {quickTiles.map((tile) => (
                <QuickTile key={tile.id || tile.title} tile={tile} />
              ))}
            </View>
          </View>

          {/* Trending opps — horizontal carousel (internships, jobs, skills) */}
          <View style={[styles.blockPad, styles.trendingSectionTight]}>
            <Text style={[styles.sectionTitle, { color: th.text }]}>
              {dashSettings.trendingTitle || 'Trending opps.'}
            </Text>
            {trendCount === 0 ? (
              <Text style={[styles.muted, { color: th.textMuted }]}>
                New internships, jobs, and skills will appear here.
              </Text>
            ) : (
              <>
                <ScrollView
                  ref={trendingScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  snapToInterval={ITEM_STRIDE}
                  snapToAlignment="start"
                  disableIntervalMomentum
                  bounces={false}
                  contentContainerStyle={{ paddingHorizontal: SIDE_INSET, paddingVertical: 8 }}
                  onMomentumScrollEnd={(e) => syncTrendingIndexFromOffset(e.nativeEvent.contentOffset.x)}
                >
                  {trendingMix.map((row, tIdx) => {
                    const uri = getTrendingImageUri(row);
                    const sectionLabel =
                      row._t === 'job' ? 'JOBS' : row._t === 'internship' ? 'INTERNSHIP' : 'SKILL DEVELOPMENT';
                    return (
                      <View key={`trend-${row._t}-${row.id || tIdx}`} style={styles.heroSlideStride}>
                        <TouchableOpacity
                          style={[
                            styles.trendingCard,
                            { width: CARD_WIDTH, backgroundColor: th.surfaceElevated, borderColor: th.border },
                          ]}
                          onPress={() => onTrendingPress(row)}
                          activeOpacity={0.9}
                        >
                          <TrendingHeaderMedia
                            uri={uri}
                            sectionLabel={sectionLabel}
                            headerText={row.title || ''}
                          />
                          <View style={styles.trendingCardBody}>
                            <View style={[styles.trendingPill, { backgroundColor: th.accentSoft }]}>
                              <Text style={[styles.trendingPillTxt, { color: th.text }]}>
                                {row._t === 'job' ? 'Job' : row._t === 'internship' ? 'Internship' : 'Skill'}
                              </Text>
                            </View>
                            <Text style={[styles.trendingCardTitle, { color: th.text }]} numberOfLines={2}>
                              {row.title}
                            </Text>
                            <Text style={[styles.trendingCardSub, { color: th.textMuted }]} numberOfLines={1}>
                              {row.company || row.location || row.platform || ' '}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </ScrollView>
                {trendCount > 1 ? (
                  <View style={styles.dotsRow}>
                    {trendingMix.map((_, i) => (
                      <View
                        key={`td-${i}`}
                        style={[
                          styles.dot,
                          i === trendingLogicalIndex
                            ? { backgroundColor: th.accent, width: 22 }
                            : { backgroundColor: isDarkMode ? '#2a3140' : '#cbd5e1' },
                          i > 0 && styles.dotSpacing,
                        ]}
                      />
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerShell: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    overflow: 'hidden',
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBlobA: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    top: -50,
    right: -35,
  },
  headerBlobB: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    bottom: -30,
    left: -20,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerTextCol: { flex: 1, marginRight: 10, minWidth: 0 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  notifDot: {
    position: 'absolute',
    top: 5,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#3b82f6',
    borderWidth: 2,
  },
  welcomeLine: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  dateLine: { marginTop: 3, fontSize: 12, fontWeight: '600' },
  scrollInner: { paddingBottom: 32 },
  heroSection: { marginTop: 18 },
  heroSlideStride: {
    width: ITEM_STRIDE,
  },
  sectionLabel: { marginLeft: 20, marginBottom: 8, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  heroLoading: { height: 200, justifyContent: 'center', alignItems: 'center' },
  heroEmpty: {
    marginHorizontal: 20,
    padding: 24,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  heroEmptyTitle: { fontSize: 16, fontWeight: '800', marginBottom: 6 },
  heroEmptySub: { fontSize: 13, textAlign: 'center' },
  heroCard: {
    marginRight: CARD_GAP,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 12,
  },
  heroMediaWrap: { height: 220, width: '100%', borderRadius: 22, overflow: 'hidden' },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  heroFloatingBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.65)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  heroBadgeIcon: { marginRight: 6 },
  heroBadgeText: { color: '#f1f5f9', fontSize: 11, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  heroTextBlock: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  heroTitle: { color: '#FFF', fontSize: 20, fontWeight: '900', marginBottom: 6 },
  heroDesc: { color: 'rgba(255,255,255,0.92)', fontSize: 13, lineHeight: 18, marginBottom: 12 },
  heroCta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.45)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(241,245,249,0.35)',
  },
  heroCtaText: { color: '#f8fafc', fontWeight: '700', fontSize: 14 },
  heroCtaArrowIcon: { marginLeft: 8 },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  dotSpacing: { marginLeft: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  blockPad: { paddingHorizontal: 20, marginTop: 22 },
  /** Pull Trending opps closer under Quick access (motivation card removed) */
  trendingSectionTight: { marginTop: 8 },
  sectionHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  quickPressable: { width: (width - 52) / 2, marginBottom: 14 },
  quickCard: {
    borderRadius: 14,
    /** keep `position: relative` so the absolute badge anchors to this card */
    position: 'relative',
    /** allow the badge to overflow the card edge slightly without being clipped */
    overflow: 'visible',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  /** Edge highlight matches chat `ShinyBorderFrame` — badge stays a sibling so it is not clipped. */
  quickShinyFrame: {
    alignSelf: 'stretch',
    width: '100%',
  },
  /**
   * Small unread badge — sits at the top-right of each tile (opposite the icon
   * which sits inside the inner stripe at the top-left). Intentionally tiny so
   * it doesn't draw too much attention; matches the screenshot reference.
   */
  unreadBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    zIndex: 2,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 11,
    letterSpacing: 0.1,
  },
  quickInner: {
    minHeight: 118,
    padding: 14,
  },
  quickIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  quickTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
  },
  quickSub: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
  },
  motivationCard: {
    borderRadius: 14,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  motivationQuote: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  motivationAuthor: { marginTop: 12, fontWeight: '600', fontSize: 13 },
  muted: { fontSize: 14, marginTop: 6 },
  trendingCard: {
    marginRight: CARD_GAP,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 6,
  },
  trendingMediaWrap: {
    height: 112,
    width: '100%',
    backgroundColor: '#0f172a',
  },
  trendingMediaTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.28)',
  },
  trendingCardBody: {
    padding: 14,
    paddingTop: 12,
  },
  trendingPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 8,
  },
  trendingPillTxt: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  trendingCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 20,
  },
  trendingCardSub: {
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.15)',
  },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, marginRight: 10 },
  pillTxt: { fontSize: 10, fontWeight: '800', letterSpacing: 0.2, textTransform: 'uppercase' },
  listTitle: { fontSize: 15, fontWeight: '800' },
  listSub: { fontSize: 12, marginTop: 2 },
});

function TrendingHeaderMedia({ uri, sectionLabel, headerText }) {
  const trimmedUri = useMemo(() => String(uri ?? '').trim(), [uri]);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [trimmedUri]);

  if (!trimmedUri || imageFailed) {
    return (
      <FeedDecorativeHeader
        sectionLabel={sectionLabel}
        headerText={headerText}
        height={112}
        compact
      />
    );
  }

  return (
    <View style={styles.trendingMediaWrap}>
      <Image
        source={{ uri: trimmedUri }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        onError={() => setImageFailed(true)}
      />
      <View style={styles.trendingMediaTint} />
    </View>
  );
}

export default DashboardScreen;

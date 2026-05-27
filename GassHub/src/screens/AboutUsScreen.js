import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Animated,
  Dimensions,
  Linking,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useTheme } from '../theme/ThemeContext';
import { APP_SHELL } from '../theme/appShellTheme';
import AppScreenHeader from '../components/AppScreenHeader';
import { useAboutPage, useAboutTeamMembers, DEFAULT_ABOUT_PAGE } from '../hooks/useFirestoreData';

const { width: SCREEN_W } = Dimensions.get('window');

const VALUE_ICON_MAP = {
  innovation: 'bulb-outline',
  learning: 'book-outline',
  community: 'heart-outline',
  career: 'trending-up-outline',
  research: 'flask-outline',
  collaboration: 'git-network-outline',
};

function useCountUp(target, duration = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const end = typeof target === 'number' && !Number.isNaN(target) ? Math.max(0, Math.floor(target)) : 0;
    if (end === 0) {
      setV(0);
      return;
    }
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      setV(Math.floor(end * t));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target, duration]);
  return v;
}

function StatBox({ label, value, icon, isDark }) {
  const animated = useCountUp(value);
  const suffix = value > 0 ? '+' : '';
  return (
    <View style={[styles.statBox, { backgroundColor: isDark ? 'rgba(30,41,59,0.92)' : '#FFFFFF' }]}>
      <View style={styles.statIconWrap}>
        <Ionicons name={icon} size={22} color="#60A5FA" />
      </View>
      <Text style={[styles.statValue, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
        {animated.toLocaleString()}
        {suffix}
      </Text>
      <Text style={[styles.statLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>{label}</Text>
    </View>
  );
}

function TeamCard({ member, isDark, accent }) {
  const open = (url) => {
    if (url && String(url).trim()) Linking.openURL(url);
  };
  return (
    <View style={[styles.teamCard, { backgroundColor: isDark ? 'rgba(30,41,59,0.95)' : '#FFFFFF' }]}>
      <View style={[styles.teamImageRing, { borderColor: accent }]}>
        {member.imageUrl ? (
          <Image source={{ uri: member.imageUrl }} style={styles.teamAvatar} />
        ) : (
          <View style={[styles.teamAvatarPlaceholder, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]}>
            <Ionicons name="person" size={40} color={isDark ? '#94A3B8' : '#64748B'} />
          </View>
        )}
      </View>
      <View style={[styles.rolePill, { backgroundColor: accent }]}>
        <Text style={styles.rolePillText} numberOfLines={1}>
          {member.role}
        </Text>
      </View>
      <Text style={[styles.teamName, { color: isDark ? '#F8FAFC' : '#0F172A' }]} numberOfLines={2}>
        {member.fullName}
      </Text>
      {!!member.bio && (
        <Text style={[styles.teamBio, { color: isDark ? '#94A3B8' : '#64748B' }]} numberOfLines={4}>
          {member.bio}
        </Text>
      )}
      <View style={styles.teamSocialRow}>
        {member.linkedIn ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => open(member.linkedIn)}>
            <Ionicons name="logo-linkedin" size={20} color="#0A66C2" />
          </TouchableOpacity>
        ) : null}
        {member.twitter ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => open(member.twitter)}>
            <Ionicons name="logo-twitter" size={20} color="#38BDF8" />
          </TouchableOpacity>
        ) : null}
        {member.instagram ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => open(member.instagram)}>
            <Ionicons name="logo-instagram" size={20} color="#E11D48" />
          </TouchableOpacity>
        ) : null}
        {member.github ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => open(member.github)}>
            <Ionicons name="logo-github" size={20} color={isDark ? '#E2E8F0' : '#0F172A'} />
          </TouchableOpacity>
        ) : null}
        {member.website ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => open(member.website)}>
            <Ionicons name="globe-outline" size={20} color="#4A5FC1" />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const AboutUsScreen = ({ onBackPress, navigation }) => {
  const { colors, isDarkMode } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const scrollY = useRef(new Animated.Value(0)).current;
  const heroFade = useRef(new Animated.Value(0)).current;

  const { about, loading: aboutLoading } = useAboutPage();
  const { members: teamMembers, loading: teamLoading } = useAboutTeamMembers();

  const content = useMemo(() => ({ ...DEFAULT_ABOUT_PAGE, ...about }), [about]);

  useEffect(() => {
    Animated.timing(heroFade, { toValue: 1, duration: 700, useNativeDriver: true }).start();
  }, [heroFade]);

  const openUrl = (url) => {
    if (url && String(url).trim()) Linking.openURL(url);
  };

  const values = Array.isArray(content.valueItems) && content.valueItems.length ? content.valueItems : DEFAULT_ABOUT_PAGE.valueItems;

  const appVersion = Constants.expoConfig?.version || Constants.nativeAppVersion || '1.0.0';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title="About"
        subtitle="Mission, team & contact"
        onBack={onBackPress}
        navigation={navigation}
      />

      {(aboutLoading || teamLoading) && (
        <View style={[styles.loadingBar, { backgroundColor: th.accentSoft }]}>
          <ActivityIndicator color={th.accent} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading latest content…</Text>
        </View>
      )}

      <Animated.ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
      >
        {/* HERO */}
        <Animated.View style={{ opacity: heroFade }}>
          <View style={styles.hero}>
            <View style={styles.heroBlob1} />
            <View style={styles.heroBlob2} />
            <View style={styles.heroInner}>
              <Text style={styles.heroKicker}>GASSHUB</Text>
              <Text style={styles.heroTitle}>{content.heroTitle}</Text>
              <Text style={styles.heroDesc}>{content.heroDescription}</Text>
              <View style={styles.heroChips}>
                <View style={styles.heroChip}>
                  <Ionicons name="school-outline" size={16} color="#BFDBFE" />
                  <Text style={styles.heroChipText}>Learning</Text>
                </View>
                <View style={styles.heroChip}>
                  <Ionicons name="briefcase-outline" size={16} color="#BFDBFE" />
                  <Text style={styles.heroChipText}>Careers</Text>
                </View>
                <View style={styles.heroChip}>
                  <Ionicons name="people-outline" size={16} color="#BFDBFE" />
                  <Text style={styles.heroChipText}>Community</Text>
                </View>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* INTRO CARDS */}
        <View style={[styles.glassCard, { backgroundColor: isDarkMode ? 'rgba(30,41,59,0.85)' : 'rgba(255,255,255,0.92)' }]}>
          <Text style={[styles.sectionTitle, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>Who we are</Text>
          <View style={styles.accentLine} />
          <View style={styles.introBlock}>
            <Text style={styles.introLabel}>Mission</Text>
            <Text style={[styles.introBody, { color: isDarkMode ? '#CBD5E1' : '#334155' }]}>{content.mission}</Text>
          </View>
          <View style={styles.introBlock}>
            <Text style={styles.introLabel}>Vision</Text>
            <Text style={[styles.introBody, { color: isDarkMode ? '#CBD5E1' : '#334155' }]}>{content.vision}</Text>
          </View>
          <View style={styles.introBlock}>
            <Text style={styles.introLabel}>What we do</Text>
            <Text style={[styles.introBody, { color: isDarkMode ? '#CBD5E1' : '#334155' }]}>{content.whatWeDo}</Text>
          </View>
          <View style={styles.introBlock}>
            <Text style={styles.introLabel}>Our story</Text>
            <Text style={[styles.introBody, { color: isDarkMode ? '#CBD5E1' : '#334155' }]}>{content.platformStory}</Text>
          </View>
        </View>

        {/* STATS */}
        <Text style={[styles.sectionHeading, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>Impact</Text>
        <View style={styles.statsGrid}>
          <StatBox label="Students reached" value={content.statStudents} icon="people-outline" isDark={isDarkMode} />
          <StatBox label="Resources shared" value={content.statResources} icon="library-outline" isDark={isDarkMode} />
          <StatBox label="Opportunities" value={content.statOpportunities} icon="rocket-outline" isDark={isDarkMode} />
          <StatBox label="Community reach" value={content.statCommunity} icon="globe-outline" isDark={isDarkMode} />
        </View>

        {/* VALUES */}
        <Text style={[styles.sectionHeading, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>What we stand for</Text>
        <View style={styles.valuesGrid}>
          {values.map((item) => {
            const iconName = VALUE_ICON_MAP[item.key] || 'star-outline';
            return (
              <View
                key={item.key}
                style={[styles.valueCard, { backgroundColor: isDarkMode ? 'rgba(30,41,59,0.92)' : '#FFFFFF' }]}
              >
                <View style={styles.valueIconCircle}>
                  <Ionicons name={iconName} size={22} color="#4A5FC1" />
                </View>
                <Text style={[styles.valueTitle, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{item.title}</Text>
                <Text style={[styles.valueDesc, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>{item.description}</Text>
              </View>
            );
          })}
        </View>

        {/* TEAM */}
        <Text style={[styles.sectionHeading, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>Leadership & team</Text>
        <Text style={[styles.sectionSub, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>
          Meet the people guiding GASSHUB — updated live from the admin portal.
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.teamCarousel}
          decelerationRate="fast"
          snapToInterval={SCREEN_W * 0.78 + 14}
        >
          {teamMembers.map((m, idx) => (
            <TeamCard
              key={m.id}
              member={m}
              isDark={isDarkMode}
              accent={['#4A5FC1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'][idx % 5]}
            />
          ))}
        </ScrollView>
        {teamMembers.length === 0 && !teamLoading && (
          <Text style={[styles.emptyTeam, { color: colors.textSecondary }]}>Team profiles coming soon.</Text>
        )}

        {/* CONTACT */}
        <View style={[styles.glassCard, { backgroundColor: isDarkMode ? 'rgba(30,41,59,0.85)' : 'rgba(255,255,255,0.92)' }]}>
          <Text style={[styles.sectionTitle, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>Connect</Text>
          <View style={styles.accentLine} />
          {content.contactEmail ? (
            <TouchableOpacity style={styles.connectRow} onPress={() => Linking.openURL(`mailto:${content.contactEmail}`)}>
              <Ionicons name="mail-outline" size={22} color="#4A5FC1" />
              <View style={{ flex: 1 }}>
                <Text style={styles.connectLabel}>Email</Text>
                <Text style={[styles.connectValue, { color: isDarkMode ? '#E2E8F0' : '#0F172A' }]}>{content.contactEmail}</Text>
              </View>
            </TouchableOpacity>
          ) : null}
          {content.contactWebsite ? (
            <TouchableOpacity style={styles.connectRow} onPress={() => openUrl(content.contactWebsite)}>
              <Ionicons name="link-outline" size={22} color="#4A5FC1" />
              <View style={{ flex: 1 }}>
                <Text style={styles.connectLabel}>Website</Text>
                <Text style={[styles.connectValue, { color: isDarkMode ? '#E2E8F0' : '#0F172A' }]} numberOfLines={1}>
                  {content.contactWebsite}
                </Text>
              </View>
            </TouchableOpacity>
          ) : null}
          <View style={styles.addressBlock}>
            <Ionicons name="location-outline" size={22} color="#10B981" style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.connectLabel}>Location</Text>
              {[content.contactDepartment, content.contactFaculty, content.contactCollege, content.contactAddress]
                .filter(Boolean)
                .map((line) => (
                  <Text key={line} style={[styles.connectValue, { color: isDarkMode ? '#E2E8F0' : '#0F172A' }]}>
                    {line}
                  </Text>
                ))}
            </View>
          </View>

          <Text style={[styles.socialTitle, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>Social</Text>
          <View style={styles.socialRow}>
            {content.socialLinkedin ? (
              <TouchableOpacity style={styles.socialBtn} onPress={() => openUrl(content.socialLinkedin)}>
                <Ionicons name="logo-linkedin" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
            {content.socialTiktok ? (
              <TouchableOpacity style={[styles.socialBtn, { backgroundColor: '#000000' }]} onPress={() => openUrl(content.socialTiktok)}>
                <Ionicons name="logo-tiktok" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
            {content.socialTwitter ? (
              <TouchableOpacity style={[styles.socialBtn, { backgroundColor: '#0F172A' }]} onPress={() => openUrl(content.socialTwitter)}>
                <Ionicons name="logo-twitter" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
            {content.socialInstagram ? (
              <TouchableOpacity style={[styles.socialBtn, { backgroundColor: '#DB2777' }]} onPress={() => openUrl(content.socialInstagram)}>
                <Ionicons name="logo-instagram" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
            {content.socialDiscord ? (
              <TouchableOpacity style={[styles.socialBtn, { backgroundColor: '#5865F2' }]} onPress={() => openUrl(content.socialDiscord)}>
                <Ionicons name="chatbubbles-outline" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* FOOTER */}
        <View style={styles.footer}>
          <Text style={[styles.footerOrg, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{content.footerOrganization}</Text>
          <Text style={[styles.footerSub, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>{content.footerSubtitle}</Text>
          <Text style={[styles.footerCopy, { color: isDarkMode ? '#64748B' : '#94A3B8' }]}>{content.footerCopyright}</Text>
          <Text style={styles.footerTagline}>{content.footerTagline}</Text>
          <Text style={[styles.footerVer, { color: isDarkMode ? '#475569' : '#94A3B8' }]}>App v{appVersion}</Text>
        </View>
      </Animated.ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  loadingText: { fontSize: 13 },
  scrollContent: { paddingBottom: 40 },
  hero: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#1E3A8A',
    minHeight: 220,
  },
  heroBlob1: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(96,165,250,0.35)',
    top: -60,
    right: -40,
  },
  heroBlob2: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(16,185,129,0.25)',
    bottom: -50,
    left: -30,
  },
  heroInner: { padding: 24, paddingVertical: 28 },
  heroKicker: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 34,
    marginBottom: 10,
  },
  heroDesc: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
  },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  heroChipText: { color: '#E0F2FE', fontSize: 12, fontWeight: '700' },
  glassCard: {
    marginHorizontal: 16,
    marginTop: 18,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
  },
  sectionTitle: { fontSize: 20, fontWeight: '800' },
  accentLine: {
    height: 4,
    width: 48,
    borderRadius: 2,
    backgroundColor: '#4A5FC1',
    marginTop: 10,
    marginBottom: 16,
  },
  introBlock: { marginBottom: 16 },
  introLabel: { fontSize: 12, fontWeight: '800', color: '#60A5FA', marginBottom: 6, textTransform: 'uppercase' },
  introBody: { fontSize: 15, lineHeight: 22 },
  sectionHeading: {
    marginHorizontal: 20,
    marginTop: 28,
    marginBottom: 12,
    fontSize: 20,
    fontWeight: '800',
  },
  sectionSub: { marginHorizontal: 20, marginTop: -6, marginBottom: 12, fontSize: 14, lineHeight: 20 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    gap: 10,
    justifyContent: 'space-between',
  },
  statBox: {
    width: (SCREEN_W - 12 * 2 - 10) / 2,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.15)',
    marginBottom: 4,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  statIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(96,165,250,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statValue: { fontSize: 22, fontWeight: '900' },
  statLabel: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  valuesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    gap: 10,
    justifyContent: 'space-between',
  },
  valueCard: {
    width: (SCREEN_W - 12 * 2 - 10) / 2,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.15)',
    marginBottom: 4,
    minHeight: 140,
  },
  valueIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(74,95,193,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  valueTitle: { fontSize: 15, fontWeight: '800', marginBottom: 6 },
  valueDesc: { fontSize: 12, lineHeight: 18 },
  teamCarousel: { paddingHorizontal: 16, paddingBottom: 8, gap: 14 },
  teamCard: {
    width: SCREEN_W * 0.78,
    borderRadius: 22,
    padding: 18,
    marginRight: 6,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    alignItems: 'center',
  },
  teamImageRing: {
    padding: 4,
    borderRadius: 100,
    borderWidth: 3,
    marginBottom: 12,
  },
  teamAvatar: { width: 108, height: 108, borderRadius: 54 },
  teamAvatarPlaceholder: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center' },
  rolePill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 10,
    maxWidth: '100%',
  },
  rolePillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  teamName: { fontSize: 18, fontWeight: '900', textAlign: 'center', marginBottom: 8 },
  teamBio: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginBottom: 10 },
  teamSocialRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(148,163,184,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTeam: { textAlign: 'center', marginTop: 8, fontSize: 14 },
  connectRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 16 },
  connectLabel: { fontSize: 12, fontWeight: '700', color: '#64748B', marginBottom: 4 },
  connectValue: { fontSize: 15, lineHeight: 22 },
  addressBlock: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 8 },
  socialTitle: { fontSize: 12, fontWeight: '800', marginTop: 8, marginBottom: 10 },
  socialRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  socialBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#0A66C2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { alignItems: 'center', paddingHorizontal: 24, marginTop: 32, marginBottom: 24 },
  footerOrg: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  footerSub: { fontSize: 14, marginTop: 6, textAlign: 'center' },
  footerCopy: { fontSize: 12, marginTop: 10, textAlign: 'center' },
  footerTagline: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '700',
    color: '#4A5FC1',
    textAlign: 'center',
  },
  footerVer: { fontSize: 11, marginTop: 10 },
});

export default AboutUsScreen;

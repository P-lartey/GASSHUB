import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';

/** Blue accent for notification badge (matches modern app chrome). */
const BADGE_BG = '#3b82f6';

/**
 * Bottom bar styled like modern icon-only taskbars: thin outline glyphs, solid when active,
 * optional badge on updates (same role as notification bell in reference).
 *
 * Order: Home → Materials (book) → Career (briefcase) → Notifications → Messages.
 */
const TABS = [
  { key: 'dashboard', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'learning', label: 'Materials', icon: 'book-outline', activeIcon: 'book' },
  { key: 'careers', label: 'Career', icon: 'briefcase-outline', activeIcon: 'briefcase' },
  {
    key: 'announcements',
    label: 'Updates',
    icon: 'notifications-outline',
    activeIcon: 'notifications',
    badgeKey: 'announcements',
  },
  { key: 'chat', label: 'Chat', icon: 'chatbubble-outline', activeIcon: 'chatbubble' },
];

function MainTabBar({ activeTab, onNavigate, badgeCounts = {} }) {
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();

  const bottomPad = Math.max(insets.bottom, 8);
  const barBg = isDarkMode ? '#000000' : '#ffffff';
  const borderTop = isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const inactive = isDarkMode ? 'rgba(255,255,255,0.55)' : 'rgba(15,23,42,0.45)';
  const activeColor = isDarkMode ? '#ffffff' : '#0f172a';

  const go = (key) => {
    if (key !== activeTab) onNavigate(key);
  };

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View
        style={[
          styles.bar,
          {
            backgroundColor: barBg,
            borderTopColor: borderTop,
            paddingBottom: bottomPad + 4,
            paddingTop: 10,
          },
        ]}
      >
        <View style={styles.row}>
          {TABS.map((t) => {
            const active = activeTab === t.key;
            const iconName = active ? t.activeIcon : t.icon;
            const raw = t.badgeKey ? Number(badgeCounts[t.badgeKey]) || 0 : 0;
            const showBadge = raw > 0;
            const badgeText = raw > 99 ? '99+' : String(raw);

            return (
              <TouchableOpacity
                key={t.key}
                style={styles.tab}
                onPress={() => go(t.key)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={
                  showBadge ? `${t.label}, ${badgeText} unread` : t.label
                }
              >
                <View style={styles.iconSlot}>
                  <Ionicons name={iconName} size={24} color={active ? activeColor : inactive} />
                  {showBadge ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText} numberOfLines={1}>
                        {badgeText}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    width: '100%',
  },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    paddingVertical: Platform.OS === 'android' ? 4 : 2,
  },
  iconSlot: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: BADGE_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
  },
});

export default MainTabBar;

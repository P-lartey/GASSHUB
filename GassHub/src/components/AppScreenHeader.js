import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { APP_SHELL } from '../theme/appShellTheme';

/**
 * Matches dashboard header: surface background, subtle blobs, title row, optional back,
 * optional utility icons (notifications, theme, profile) when `navigation.navigate` exists.
 */
function AppScreenHeader({
  title,
  subtitle,
  onBack,
  navigation,
  showUtilities = true,
  centerTitle = false,
  /** Optional control(s) between title and utility icons (e.g. Edit on Personal info) */
  trailing = null,
}) {
  const insets = useSafeAreaInsets();
  const { isDarkMode, toggleTheme } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const canNavigate = navigation && typeof navigation.navigate === 'function';

  const go = (screen) => {
    if (canNavigate) navigation.navigate(screen);
  };

  return (
    <View
      style={[
        styles.shell,
        {
          paddingTop: insets.top + 6,
          backgroundColor: th.surface,
          borderBottomColor: th.border,
        },
      ]}
    >
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        translucent
        backgroundColor="transparent"
      />
      <View style={[styles.blobA, { backgroundColor: th.headerBlob }]} />
      <View style={[styles.blobB, { backgroundColor: th.headerBlob }]} />

      <View style={styles.row}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            style={[
              styles.iconCircle,
              styles.backBtn,
              { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={22} color={th.textMuted} />
          </TouchableOpacity>
        ) : null}

        <View
          style={[
            styles.textCol,
            onBack ? styles.textColWithBack : null,
            centerTitle && !onBack ? { alignItems: 'center' } : null,
          ]}
        >
          <Text
            style={[styles.title, { color: th.text }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: th.textMuted }]} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {trailing ? <View style={styles.trailingWrap}>{trailing}</View> : null}

        {showUtilities && canNavigate ? (
          <View style={styles.rightEnd}>
            <TouchableOpacity
              style={[styles.iconCircle, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }]}
              onPress={() => go('announcements')}
            >
              <Ionicons name="notifications-outline" size={20} color={th.textMuted} />
              <View style={[styles.notifDot, { borderColor: th.surface }]} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconCircle, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }]}
              onPress={toggleTheme}
              accessibilityRole="button"
              accessibilityLabel={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <Ionicons name={isDarkMode ? 'sunny-outline' : 'moon-outline'} size={20} color={th.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconCircle, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }]}
              onPress={() => go('profile')}
            >
              <Ionicons name="person-outline" size={20} color={th.textMuted} />
            </TouchableOpacity>
          </View>
        ) : showUtilities ? (
          <View style={styles.rightEnd}>
            <TouchableOpacity
              style={[styles.iconCircle, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }]}
              onPress={toggleTheme}
              accessibilityRole="button"
              accessibilityLabel={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <Ionicons name={isDarkMode ? 'sunny-outline' : 'moon-outline'} size={20} color={th.textMuted} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    overflow: 'hidden',
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  blobA: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    top: -50,
    right: -35,
  },
  blobB: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    bottom: -30,
    left: -20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  textColWithBack: {
    marginLeft: 6,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  trailingWrap: {
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  rightEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: 8,
  },
  backBtn: {
    marginRight: 4,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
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
});

export default AppScreenHeader;

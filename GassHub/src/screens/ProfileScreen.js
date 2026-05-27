import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { APP_SHELL } from '../theme/appShellTheme';
import AppScreenHeader from '../components/AppScreenHeader';

const ProfileScreen = ({ navigation, onBackPress }) => {
  const { colors, isDarkMode } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const { getUserFirstName, userDetails, logout } = useAuth();

  const formatLevelForProfile = (level) => {
    if (!level) return '';
    if (['100', '200', '300', '400'].includes(level)) {
      return `Level ${level} Student`;
    }
    if (level === 'postgraduate') {
      return 'Post Graduate Student';
    }
    if (level === 'masters') {
      return 'Masters Student';
    }
    return level;
  };

  const menuItems = [
    { id: 'personal', title: 'Personal Info', icon: 'person-outline', screen: 'PersonalInfo' },
    {
      id: 'notifications',
      title: 'Notifications',
      icon: 'notifications-outline',
      screen: 'notification-settings',
    },
    { id: 'about', title: 'About Us', icon: 'information-circle-outline', screen: 'AboutUs' },
    { id: 'report', title: 'Report a concern', icon: 'chatbox-ellipses-outline', screen: 'ReportConcern' },
  ];

  const handleDeactivate = async () => {
    try {
      const result = await logout();
      if (result.success) {
        navigation.navigate('SignUp');
      } else {
        Alert.alert('Error', result.error || 'Could not complete this action');
      }
    } catch (error) {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    }
  };

  const handleMenuItemPress = (screen) => {
    if (screen === 'PersonalInfo') {
      navigation.navigate('personal-info');
    } else if (screen === 'ReportConcern') {
      navigation.navigate('report-concern');
    } else if (screen === 'AboutUs') {
      navigation.navigate('AboutUs');
    } else if (screen === 'notification-settings') {
      navigation.navigate('notification-settings');
    } else {
      navigation.navigate(screen);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppScreenHeader
        title="Profile"
        subtitle="Your account and settings"
        onBack={onBackPress}
        navigation={navigation}
      />

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.userInfoContainer}>
          <Text style={[styles.userName, { color: colors.text }]}>{getUserFirstName()}</Text>
          <Text style={[styles.userLevel, { color: colors.textSecondary }]}>
            {formatLevelForProfile(userDetails?.level)}
          </Text>
        </View>

        <View
          style={[
            styles.brandedCard,
            {
              backgroundColor: th.surfaceElevated,
              borderColor: th.border,
            },
          ]}
        >
          <View style={styles.cardContent}>
            <View style={[styles.cardIllustration, { backgroundColor: th.accentSoft }]}>
              <Ionicons name="home-outline" size={28} color={th.accent} />
            </View>
            <View style={styles.cardTextContainer}>
              <Text style={[styles.cardTitle, { color: th.text }]}>GASSHUB — your growth</Text>
              <Text style={[styles.cardDescription, { color: th.textMuted }]}>
                Learning, careers, and community in one place.
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.menuContainer,
            { backgroundColor: th.surfaceElevated, borderColor: th.border },
          ]}
        >
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.menuItem,
                index < menuItems.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: th.border,
                },
              ]}
              onPress={() => handleMenuItemPress(item.screen)}
              activeOpacity={0.85}
            >
              <View style={styles.menuItemContent}>
                <View style={[styles.menuIconWrap, { backgroundColor: th.accentSoft }]}>
                  <Ionicons name={item.icon} size={20} color={th.accent} />
                </View>
                <Text style={[styles.menuText, { color: th.text }]}>{item.title}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={th.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[
            styles.deactivateButton,
            {
              backgroundColor: colors.background,
              borderColor: '#EF4444',
            },
          ]}
          onPress={handleDeactivate}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Deactivate session and return to sign up"
        >
          <Text style={styles.deactivateButtonText}>Deactivate</Text>
        </TouchableOpacity>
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
  userInfoContainer: {
    alignItems: 'center',
    marginVertical: 18,
  },
  userName: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 6,
  },
  userLevel: {
    fontSize: 15,
    fontWeight: '600',
  },
  brandedCard: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardIllustration: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  cardTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  menuContainer: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginBottom: 16,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  menuItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuText: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  deactivateButton: {
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 28,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 200,
  },
  deactivateButtonText: {
    color: '#EF4444',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});

export default ProfileScreen;

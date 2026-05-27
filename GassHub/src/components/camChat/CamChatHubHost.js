import React from 'react';
import { Modal, View, StyleSheet } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import { CamChatHubMenuModal } from './CamChatHubMenuModal';
import CamChatMyProfileScreen from '../../screens/CamChatMyProfileScreen';
import CamChatSchedulePostScreen from '../../screens/CamChatSchedulePostScreen';
import CamChatUsersDirectoryScreen from '../../screens/CamChatUsersDirectoryScreen';
import CamChatAboutManagedScreen from '../../screens/CamChatAboutManagedScreen';

/**
 * CamChat header hub: compact menu + full-screen sub-pages (mounted from MainApp over chat tab).
 */
export default function CamChatHubHost({ mode, onClose, onOpenSub, usersFocusUserId }) {
  const { isDarkMode } = useTheme();
  const { currentUser, userDetails, setUserDetails, uploadProfilePhotoFromUri } = useAuth();

  const menuOpen = mode === 'menu';

  return (
    <>
      <CamChatHubMenuModal
        visible={menuOpen}
        isDark={isDarkMode}
        onClose={onClose}
        onSelect={(key) => {
          onOpenSub(key);
        }}
      />

      <Modal visible={mode === 'myProfile'} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <View style={styles.flex}>
          <CamChatMyProfileScreen
            isDark={isDarkMode}
            currentUser={currentUser}
            userDetails={userDetails}
            onBack={onClose}
            uploadProfilePhotoFromUri={uploadProfilePhotoFromUri}
            setUserDetails={setUserDetails}
          />
        </View>
      </Modal>

      <Modal visible={mode === 'postSchedule'} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <View style={styles.flex}>
          <CamChatSchedulePostScreen isDark={isDarkMode} currentUser={currentUser} userDetails={userDetails} onBack={onClose} />
        </View>
      </Modal>

      <Modal visible={mode === 'users'} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <View style={styles.flex}>
          <CamChatUsersDirectoryScreen
            isDark={isDarkMode}
            currentUser={currentUser}
            userDetails={userDetails}
            onBack={onClose}
            focusUserId={usersFocusUserId}
          />
        </View>
      </Modal>

      <Modal visible={mode === 'about'} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <View style={styles.flex}>
          <CamChatAboutManagedScreen isDark={isDarkMode} onBack={onClose} />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

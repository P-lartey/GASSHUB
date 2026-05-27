import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import PropTypes from 'prop-types';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ThemeContext = createContext();

const THEME_STORAGE_KEY = '@gasshub:themeMode';

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

/**
 * Theme provider — defaults to dark mode (matches the original design).
 * Reads/writes the user's preference to AsyncStorage so it survives reloads,
 * but only writes when the user explicitly toggles (not on hydration).
 */
const ThemeProvider = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(true);
  const userToggledRef = useRef(false);

  // Restore saved preference on mount (best-effort, fire-and-forget).
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (!alive) return;
        if (saved === 'light') setIsDarkMode(false);
        else if (saved === 'dark') setIsDarkMode(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const toggleTheme = useCallback(() => {
    userToggledRef.current = true;
    setIsDarkMode((prev) => {
      const next = !prev;
      AsyncStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light').catch(() => {});
      return next;
    });
  }, []);

  const lightColors = {
    primary: '#1d9bf0',
    primaryLight: '#1d9bf0',
    primaryDark: '#1d9bf0',
    secondary: '#7C3AED',
    background: '#ffffff',
    card: '#f7f9f9',
    surface: '#ffffff',
    text: '#0f1419',
    textSecondary: '#536471',
    textMuted: '#71767b',
    border: '#eff3f4',
    borderLight: '#eff3f4',
    sentMessage: '#1d9bf0',
    receivedMessage: '#f7f9f9',
    success: '#10B981',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#1d9bf0',
  };

  const darkColors = {
    primary: '#1d9bf0',
    primaryLight: '#1d9bf0',
    primaryDark: '#1d9bf0',
    secondary: '#7C3AED',
    background: '#0c0f14',
    card: '#11161d',
    surface: '#11161d',
    text: '#e7e9ea',
    textSecondary: '#71767b',
    textMuted: '#71767b',
    border: '#2f3336',
    borderLight: '#2f3336',
    sentMessage: '#1d9bf0',
    receivedMessage: '#202327',
    success: '#10B981',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#1d9bf0',
  };

  const theme = {
    isDarkMode,
    toggleTheme,
    colors: isDarkMode ? darkColors : lightColors,
  };

  return React.createElement(ThemeContext.Provider, { value: theme }, children);
};

ThemeProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

export { ThemeProvider };
export default ThemeProvider;

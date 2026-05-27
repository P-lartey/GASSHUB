import 'react-native-gesture-handler';
import React from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MainApp from '../src/MainApp';
import { ThemeProvider, useTheme } from '../src/theme/ThemeContext';

function ThemedAppSurface({ children }) {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.background }}>{children}</View>;
}

export default function HomeScreen() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedAppSurface>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <MainApp />
          </GestureHandlerRootView>
        </ThemedAppSurface>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
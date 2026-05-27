import React, { createContext, useContext } from 'react';

const MainTabBarScrollContext = createContext(null);

/**
 * Report vertical scroll from main-shell screens so the tab bar can show only at scroll bottom.
 * Attach to the primary vertical ScrollView: onScroll={onVerticalScroll} scrollEventThrottle={16}
 */
export function useMainTabBarScrollReporter() {
  return useContext(MainTabBarScrollContext);
}

export { MainTabBarScrollContext };

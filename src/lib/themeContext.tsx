import React, { createContext, useContext } from 'react';

export type ThemeMode = 'light' | 'dark';

const ThemeModeContext = createContext<ThemeMode>('light');

export function ThemeModeProvider({
  value,
  children,
}: {
  value: ThemeMode;
  children: React.ReactNode;
}) {
  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeMode {
  return useContext(ThemeModeContext);
}

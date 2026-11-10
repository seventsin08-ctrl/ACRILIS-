import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { useSettings } from '@/stores/settings';
import { ACCENTS, palettes, type Palette } from './tokens';

interface ThemeValue {
  scheme: 'light' | 'dark';
  colors: Palette;
  reduceMotion: boolean;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const themeMode = useSettings((s) => s.themeMode);
  const accent = useSettings((s) => s.accent);
  const reducePref = useSettings((s) => s.reduceMotion);
  const animations = useSettings((s) => s.animations);
  const [systemReduce, setSystemReduce] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduce);
    return () => sub.remove();
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const scheme = themeMode === 'system' ? (system === 'dark' ? 'dark' : 'light') : themeMode;
    const base = palettes[scheme];
    const accentColor = ACCENTS[accent]?.[scheme] ?? ACCENTS.blue[scheme];
    const onAccent = accent === 'graphite' ? (scheme === 'dark' ? '#000000' : '#FFFFFF') : '#FFFFFF';
    const reduceMotion = !animations || reducePref === 'on' || (reducePref === 'system' && systemReduce);
    return { scheme, colors: { ...base, accent: accentColor, onAccent }, reduceMotion };
  }, [system, themeMode, accent, reducePref, systemReduce, animations]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
}

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lightTheme, darkTheme, ThemeColors } from '../constants/theme';

export type ThemeMode = 'system' | 'light' | 'dark';

const THEME_MODE_KEY = '@mark_my_expense_theme_mode';

interface ThemeContextType {
    isDark: boolean;
    themeMode: ThemeMode;
    setThemeMode: (mode: ThemeMode) => void;
    toggleTheme: () => void;
    colors: ThemeColors;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
    children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
    const systemColorScheme = useColorScheme();
    const [themeMode, setThemeModeState] = useState<ThemeMode>('system');

    useEffect(() => {
        AsyncStorage.getItem(THEME_MODE_KEY)
            .then((saved) => {
                if (saved === 'system' || saved === 'light' || saved === 'dark') {
                    setThemeModeState(saved);
                }
            })
            .catch(() => {
                // Fallback to system theme
            });
    }, []);

    const setThemeMode = (mode: ThemeMode) => {
        setThemeModeState(mode);
        AsyncStorage.setItem(THEME_MODE_KEY, mode).catch(() => {});
    };

    const isDark =
        themeMode === 'system'
            ? systemColorScheme === 'dark'
            : themeMode === 'dark';

    const toggleTheme = () => {
        const nextMode: ThemeMode = isDark ? 'light' : 'dark';
        setThemeMode(nextMode);
    };

    const colors = isDark ? darkTheme.colors : lightTheme.colors;

    return (
        <ThemeContext.Provider value={{ isDark, themeMode, setThemeMode, toggleTheme, colors }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = (): ThemeContextType => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};

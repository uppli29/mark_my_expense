// Theme colors and design tokens for light and dark modes
export const lightTheme = {
    dark: false,
    colors: {
        primary: '#6366F1',
        primaryLight: '#818CF8',
        background: '#F8FAFC',
        surface: '#FFFFFF',
        surfaceVariant: '#F1F5F9',
        text: '#0F172A',
        textSecondary: '#475569',
        textMuted: '#94A3B8',
        border: '#E2E8F0',
        error: '#EF4444',
        success: '#10B981',
        warning: '#F59E0B',
        card: '#FFFFFF',
        shadow: '#0F172A',
        tabBar: '#FFFFFF',
        tabBarInactive: '#94A3B8',
        chartBackground: '#FFFFFF',
    },
};

export const darkTheme = {
    dark: true,
    colors: {
        primary: '#818CF8',
        primaryLight: '#A5B4FC',
        background: '#09090B',
        surface: '#141418',
        surfaceVariant: '#1E1E24',
        text: '#F8FAFC',
        textSecondary: '#CBD5E1',
        textMuted: '#71717A',
        border: '#27272F',
        error: '#F87171',
        success: '#34D399',
        warning: '#FBBF24',
        card: '#141418',
        shadow: '#000000',
        tabBar: '#141418',
        tabBarInactive: '#71717A',
        chartBackground: '#141418',
    },
};

export type ThemeColors = typeof lightTheme.colors;

export const RADIUS = {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    pill: 999,
} as const;

export const FONTS = {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semiBold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
} as const;

export const getCardSurfaceStyle = (colors: ThemeColors, isDark: boolean) => ({
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: isDark ? colors.border : colors.border + '90',
    ...(isDark
        ? {}
        : {
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.04,
              shadowRadius: 8,
              elevation: 2,
          }),
});

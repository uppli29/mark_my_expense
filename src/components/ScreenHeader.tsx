import React, { ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../constants/theme';

interface ScreenHeaderProps {
    title: string;
    subtitle?: string;
    rightAction?: ReactNode;
}

export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
    title,
    subtitle,
    rightAction,
}) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    return (
        <View
            style={[
                styles.header,
                {
                    backgroundColor: colors.surface,
                    borderBottomColor: colors.border,
                    paddingTop: Math.max(insets.top, 12) + 8,
                },
            ]}
        >
            <View style={styles.titleContainer}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                    {title}
                </Text>
                {subtitle ? (
                    <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {rightAction ? <View style={styles.right}>{rightAction}</View> : null}
        </View>
    );
};

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingBottom: 14,
        borderBottomWidth: 1,
    },
    titleContainer: {
        flex: 1,
        marginRight: 12,
    },
    title: {
        fontSize: 26,
        fontFamily: FONTS.bold,
        letterSpacing: -0.4,
    },
    subtitle: {
        fontSize: 13,
        marginTop: 2,
        fontFamily: FONTS.medium,
    },
    right: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
});

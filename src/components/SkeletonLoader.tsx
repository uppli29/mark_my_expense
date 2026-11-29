import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getCardSurfaceStyle } from '../constants/theme';

interface SkeletonBlockProps {
    width?: number | `${number}%`;
    height: number;
    borderRadius?: number;
    style?: object;
}

const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
    width = '100%',
    height,
    borderRadius = 8,
    style,
}) => {
    const { colors } = useTheme();
    const opacity = useRef(new Animated.Value(0.45)).current;

    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(opacity, {
                    toValue: 0.9,
                    duration: 700,
                    useNativeDriver: true,
                }),
                Animated.timing(opacity, {
                    toValue: 0.45,
                    duration: 700,
                    useNativeDriver: true,
                }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [opacity]);

    return (
        <Animated.View
            style={[
                {
                    width,
                    height,
                    borderRadius,
                    backgroundColor: colors.surfaceVariant,
                    opacity,
                },
                style,
            ]}
        />
    );
};

export const DashboardSkeleton: React.FC = () => {
    const { colors, isDark } = useTheme();
    const cardSurface = getCardSurfaceStyle(colors, isDark);

    return (
        <View style={styles.container}>
            <View style={[styles.heroCard, cardSurface]}>
                <SkeletonBlock width={110} height={14} />
                <SkeletonBlock width={180} height={38} borderRadius={10} style={{ marginTop: 12 }} />
                <SkeletonBlock width={220} height={24} borderRadius={10} style={{ marginTop: 14 }} />
                <SkeletonBlock width="100%" height={8} borderRadius={4} style={{ marginTop: 18 }} />
            </View>

            <View style={styles.sectionHeader}>
                <SkeletonBlock width={100} height={18} />
            </View>
            <View style={styles.carouselRow}>
                <View style={[styles.accountCard, cardSurface]}>
                    <SkeletonBlock width={44} height={44} borderRadius={22} />
                    <SkeletonBlock width={110} height={14} style={{ marginTop: 10 }} />
                    <SkeletonBlock width={90} height={22} style={{ marginTop: 8 }} />
                </View>
            </View>

            <View style={styles.sectionHeader}>
                <SkeletonBlock width={140} height={18} />
            </View>
            {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.listRow, cardSurface]}>
                    <SkeletonBlock width={44} height={44} borderRadius={12} />
                    <View style={styles.listRowText}>
                        <SkeletonBlock width={120} height={15} />
                        <SkeletonBlock width={160} height={12} style={{ marginTop: 6 }} />
                    </View>
                    <SkeletonBlock width={64} height={16} />
                </View>
            ))}
        </View>
    );
};

export const ListSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => {
    const { colors, isDark } = useTheme();
    const cardSurface = getCardSurfaceStyle(colors, isDark);

    return (
        <View style={styles.container}>
            {Array.from({ length: count }).map((_, i) => (
                <View key={i} style={[styles.listRow, cardSurface]}>
                    <SkeletonBlock width={44} height={44} borderRadius={12} />
                    <View style={styles.listRowText}>
                        <SkeletonBlock width={130} height={15} />
                        <SkeletonBlock width={170} height={12} style={{ marginTop: 6 }} />
                    </View>
                    <SkeletonBlock width={68} height={16} />
                </View>
            ))}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingTop: 16,
    },
    heroCard: {
        marginHorizontal: 16,
        borderRadius: 20,
        padding: 20,
    },
    sectionHeader: {
        paddingHorizontal: 20,
        marginTop: 24,
        marginBottom: 12,
    },
    carouselRow: {
        paddingHorizontal: 24,
    },
    accountCard: {
        borderRadius: 16,
        padding: 18,
        alignItems: 'center',
    },
    listRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 16,
        marginBottom: 8,
        padding: 14,
        borderRadius: 14,
    },
    listRowText: {
        flex: 1,
        marginLeft: 12,
    },
});

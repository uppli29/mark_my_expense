import { Platform, Vibration } from 'react-native';

export const triggerHaptic = (durationMs = 15) => {
    if (Platform.OS === 'android') {
        Vibration.vibrate(durationMs);
    }
};

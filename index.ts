import { AppRegistry, Platform } from 'react-native';
import { registerRootComponent } from 'expo';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import App from './App';
import { widgetTaskHandler } from './src/widgets/widget-task-handler';
import { handleIncomingSmsTask } from './src/services/smsListenerService';

// Register widget task handler for Android home screen widget
registerWidgetTaskHandler(widgetTaskHandler);

// Register headless JS task for incoming SMS auto-tracking on Android
if (Platform.OS === 'android') {
    AppRegistry.registerHeadlessTask('SmsReceivedTask', () => handleIncomingSmsTask);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);

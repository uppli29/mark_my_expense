const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SMS_RECEIVER_KT = (packageName) => `package ${packageName}

import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Telephony
import com.facebook.react.HeadlessJsTaskService

/**
 * Listens for incoming SMS broadcasts and forwards grouped message payloads
 * to [SmsHeadlessService] so the JS parser can record expenses automatically.
 */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (messages.isEmpty()) return

        // Multipart SMS arrive as multiple PDUs from the same sender.
        val bySender = messages.groupBy { it.originatingAddress.orEmpty() }
            .mapValues { (_, parts) -> parts.joinToString("") { it.messageBody.orEmpty() } }

        val timestamp = System.currentTimeMillis().toDouble()
        val inForeground = isAppInForeground(context)

        for ((sender, body) in bySender) {
            if (body.isBlank()) continue

            val serviceIntent = Intent(context, SmsHeadlessService::class.java).apply {
                putExtras(
                    Bundle().apply {
                        putString("sender", sender)
                        putString("body", body)
                        putDouble("timestamp", timestamp)
                    }
                )
            }

            if (inForeground || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                context.startService(serviceIntent)
            } else {
                context.startForegroundService(serviceIntent)
            }
            HeadlessJsTaskService.acquireWakeLockNow(context)
        }
    }

    private fun isAppInForeground(context: Context): Boolean {
        val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
        val appProcesses = manager.runningAppProcesses ?: return false
        val packageName = context.packageName
        return appProcesses.any {
            it.processName == packageName &&
                it.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
        }
    }
}
`;

const SMS_HEADLESS_SERVICE_KT = (packageName) => `package ${packageName}

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Headless JS service that wakes the React Native runtime to parse an incoming
 * SMS and insert an expense into SQLite.
 */
class SmsHeadlessService : HeadlessJsTaskService() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ensureNotificationChannel()
            val notification = Notification.Builder(this, CHANNEL_ID)
                .setContentTitle("Mark My Expense")
                .setContentText("Processing transaction SMS")
                .setSmallIcon(applicationInfo.icon)
                .setOngoing(true)
                .build()

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        }
        return super.onStartCommand(intent, flags, startId)
    }

    override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
        val extras = intent?.extras ?: return null
        return HeadlessJsTaskConfig(
            "SmsReceivedTask",
            Arguments.fromBundle(extras),
            15_000L,
            true // Allow running while app is in foreground as well
        )
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return

        val channel = NotificationChannel(
            CHANNEL_ID,
            "SMS Expense Sync",
            NotificationManager.IMPORTANCE_MIN
        ).apply {
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    companion object {
        private const val CHANNEL_ID = "sms_sync_background"
        private const val NOTIFICATION_ID = 9001
    }
}
`;

/**
 * Expo config plugin that registers an Android SMS BroadcastReceiver and
 * HeadlessJsTaskService for automatic expense logging on SMS arrival.
 */
function withSmsListener(config) {
    config = withAndroidManifest(config, (modConfig) => {
        const manifest = modConfig.modResults;

        // Ensure required permissions for wake lock and Android 14+ foreground dataSync service
        const requiredPermissions = [
            'android.permission.WAKE_LOCK',
            'android.permission.FOREGROUND_SERVICE',
            'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
        ];
        manifest.manifest['uses-permission'] = manifest.manifest['uses-permission'] || [];
        for (const perm of requiredPermissions) {
            const exists = manifest.manifest['uses-permission'].some(
                (p) => p.$ && p.$['android:name'] === perm
            );
            if (!exists) {
                manifest.manifest['uses-permission'].push({
                    $: { 'android:name': perm },
                });
            }
        }

        const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);

        mainApplication.receiver = mainApplication.receiver || [];
        const hasReceiver = mainApplication.receiver.some(
            (r) => r.$ && r.$['android:name'] === '.SmsReceiver'
        );
        if (!hasReceiver) {
            mainApplication.receiver.push({
                $: {
                    'android:name': '.SmsReceiver',
                    'android:enabled': 'true',
                    'android:exported': 'true',
                    'android:permission': 'android.permission.BROADCAST_SMS',
                },
                'intent-filter': [
                    {
                        $: { 'android:priority': '999' },
                        action: [
                            {
                                $: { 'android:name': 'android.provider.Telephony.SMS_RECEIVED' },
                            },
                        ],
                    },
                ],
            });
        }

        mainApplication.service = mainApplication.service || [];
        const hasService = mainApplication.service.some(
            (s) => s.$ && s.$['android:name'] === '.SmsHeadlessService'
        );
        if (!hasService) {
            mainApplication.service.push({
                $: {
                    'android:name': '.SmsHeadlessService',
                    'android:enabled': 'true',
                    'android:exported': 'false',
                    'android:foregroundServiceType': 'dataSync',
                },
            });
        }

        return modConfig;
    });

    config = withDangerousMod(config, [
        'android',
        async (modConfig) => {
            const packageName =
                modConfig.android?.package || 'com.zenitsu29.expense_tracker_mobile';
            const packageDir = path.join(
                modConfig.modRequest.platformProjectRoot,
                'app',
                'src',
                'main',
                'java',
                ...packageName.split('.')
            );

            fs.mkdirSync(packageDir, { recursive: true });
            fs.writeFileSync(
                path.join(packageDir, 'SmsReceiver.kt'),
                SMS_RECEIVER_KT(packageName),
                'utf8'
            );
            fs.writeFileSync(
                path.join(packageDir, 'SmsHeadlessService.kt'),
                SMS_HEADLESS_SERVICE_KT(packageName),
                'utf8'
            );

            return modConfig;
        },
    ]);

    return config;
}

module.exports = withSmsListener;

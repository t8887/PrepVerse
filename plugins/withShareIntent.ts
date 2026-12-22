import {
  type ConfigPlugin,
  withAndroidManifest,
  withMainActivity,
} from '@expo/config-plugins';
import { getMainActivity } from '@expo/config-plugins/build/android/Manifest';
import type { ManifestIntentFilter } from '@expo/config-plugins/build/android/Manifest';

/** Adds ACTION_SEND text/plain and routes shared text to prepverse://inbox deep link. */
const withShareIntent: ConfigPlugin = (config) => {
  config = withAndroidManifest(config, (mod) => {
    const activity = getMainActivity(mod.modResults);
    if (!activity) return mod;

    // Idempotency: skip if the ACTION_SEND filter is already present
    const existing: ManifestIntentFilter[] = activity['intent-filter'] ?? [];
    const hasFilter = existing.some((f) =>
      (f.action ?? []).some((a) => a.$['android:name'] === 'android.intent.action.SEND'),
    );
    if (!hasFilter) {
      activity['intent-filter'] = [
        ...existing,
        {
          action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
          category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
          data: [{ $: { 'android:mimeType': 'text/plain' } }],
        },
      ];
    }
    return mod;
  });

  config = withMainActivity(config, (mod) => {
    // Idempotency: skip if already patched
    if (mod.modResults.contents.includes('handleShareIntent')) return mod;

    // Insert helper + onNewIntent BEFORE the existing onCreate override
    mod.modResults.contents = mod.modResults.contents.replace(
      '  override fun onCreate(savedInstanceState: Bundle?) {',
      [
        '  private fun handleShareIntent(i: android.content.Intent) {',
        '    if (i.action == android.content.Intent.ACTION_SEND && i.type?.startsWith("text/") == true) {',
        '      val text = i.getStringExtra(android.content.Intent.EXTRA_TEXT) ?: return',
        '      val subject = i.getStringExtra(android.content.Intent.EXTRA_SUBJECT) ?: ""',
        '      val enc = java.net.URLEncoder.encode(text, "UTF-8")',
        '      val encSub = java.net.URLEncoder.encode(subject, "UTF-8")',
        '      i.action = android.content.Intent.ACTION_VIEW',
        '      i.data = android.net.Uri.parse("prepverse://inbox?text=${enc}&subject=${encSub}")',
        '    }',
        '  }',
        '',
        '  override fun onNewIntent(i: android.content.Intent?) {',
        '    if (i != null) { handleShareIntent(i); setIntent(i) }',
        '    super.onNewIntent(i)',
        '  }',
        '',
        '  override fun onCreate(savedInstanceState: Bundle?) {',
      ].join('\n'),
    );

    // Call handleShareIntent(intent) after super.onCreate(null) in the existing onCreate
    mod.modResults.contents = mod.modResults.contents.replace(
      '    super.onCreate(null)\n',
      '    super.onCreate(null)\n    handleShareIntent(intent)\n',
    );

    return mod;
  });

  return config;
};

export default withShareIntent;

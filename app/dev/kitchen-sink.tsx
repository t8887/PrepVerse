import { Redirect } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../../src/theme/useTheme';
import { space } from '../../src/theme/tokens';
import type { ThemePreference } from '../../src/theme/ThemeProvider';
import {
  AppText,
  Button,
  Card,
  MonoLabel,
  SectionHeading,
  StatusPill,
  Tag,
  type AppTextVariant,
  type Status,
} from '../../src/ui';

const VARIANTS: AppTextVariant[] = [
  'display',
  'title',
  'cardTitle',
  'lead',
  'body',
  'sm',
  'label',
  'mono',
];
const STATUSES: Status[] = ['todo', 'draft', 'solid', 'mastered', 'active', 'private'];
const PREFS: ThemePreference[] = ['system', 'dark', 'light'];

/** Dev-only gallery of every shared component, with a theme switcher. */
export default function KitchenSink() {
  const { roles, preference, setPreference } = useTheme();
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ScrollView
      style={{ backgroundColor: roles.bg }}
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[16] }}
    >
      <AppText variant="title">Kitchen sink</AppText>
      <AppText tone="muted">
        Theme: {preference} (rendering {roles.scheme})
      </AppText>
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        {PREFS.map((p) => (
          <Button
            key={p}
            label={p}
            variant={p === preference ? 'primary' : 'ghost'}
            onPress={() => setPreference(p)}
          />
        ))}
      </View>

      <SectionHeading number="03" title="Typography" />
      {VARIANTS.map((v) => (
        <AppText key={v} variant={v}>
          {v}: Event loop phases in order
        </AppText>
      ))}
      <AppText tone="soft">soft tone</AppText>
      <AppText tone="muted">muted tone</AppText>
      <AppText tone="accent">accent tone</AppText>

      <SectionHeading number="07" title="System Design" meta="13 files · 23,707 words" />
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        <Button label="Primary" onPress={() => undefined} />
        <Button label="Ghost" variant="ghost" onPress={() => undefined} />
        <Button label="Disabled" disabled onPress={() => undefined} />
      </View>

      <Card>
        <AppText variant="cardTitle">Is Node.js single-threaded?</AppText>
        <MonoLabel>03-NodeJS › 06-mnc-frequently-asked.md › Q2 · line 17</MonoLabel>
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
          <Tag label="Node.js" />
          <Tag label="Medium" />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        {STATUSES.map((s) => (
          <StatusPill key={s} status={s} />
        ))}
      </View>

      <MonoLabel>
        12-Company › prutech-john-deere › prutech-john-deere-nodejs-aws-prep.md › Q14 · line 4021
      </MonoLabel>
    </ScrollView>
  );
}

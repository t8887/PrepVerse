import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../../src/db/DbProvider';
import { storiesRepo } from '../../src/db/repositories/stories';
import type { StoryFields } from '../../src/db/repositories/stories';
import { fontFamily, fontSize, radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { AppText, Button, IconButton } from '../../src/ui';

interface Field {
  key: keyof StoryFields;
  label: string;
  placeholder: string;
  multiline?: boolean;
}

const FIELDS: readonly Field[] = [
  {
    key: 'star_s',
    label: 'Situation',
    placeholder: 'What was the context or challenge?',
    multiline: true,
  },
  {
    key: 'star_t',
    label: 'Task',
    placeholder: 'What was your responsibility?',
    multiline: true,
  },
  {
    key: 'star_a',
    label: 'Action',
    placeholder: 'What steps did you take?',
    multiline: true,
  },
  {
    key: 'star_r',
    label: 'Result',
    placeholder: 'What was the outcome?',
    multiline: true,
  },
  {
    key: 'metrics',
    label: 'Metrics',
    placeholder: 'e.g. latency -30%, revenue +₹2 Cr',
  },
  {
    key: 'tags',
    label: 'Tags',
    placeholder: 'e.g. leadership, system-design',
  },
];

/** STAR story create/edit screen (§12). `storyId = new` creates a new story. */
export default function StarEdit() {
  const { storyId } = useLocalSearchParams<{ storyId: string }>();
  const isNew = storyId === 'new';
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isNew || dbState.status !== 'ready') return;
    const id = parseInt(storyId, 10);
    if (Number.isNaN(id)) return;
    void storiesRepo.get(dbState.db, id).then((row) => {
      if (!row) return;
      setTitle(row.title);
      setFields({
        star_s: row.star_s ?? '',
        star_t: row.star_t ?? '',
        star_a: row.star_a ?? '',
        star_r: row.star_r ?? '',
        metrics: row.metrics ?? '',
        tags: row.tags ?? '',
      });
    });
  }, [isNew, storyId, dbState]);

  function fieldVal(key: string): string {
    return fields[key] ?? '';
  }

  function setField(key: string, val: string) {
    setFields((prev) => ({ ...prev, [key]: val }));
  }

  function toStoryFields(): StoryFields {
    return {
      title,
      star_s: fieldVal('star_s') || null,
      star_t: fieldVal('star_t') || null,
      star_a: fieldVal('star_a') || null,
      star_r: fieldVal('star_r') || null,
      metrics: fieldVal('metrics') || null,
      tags: fieldVal('tags') || null,
    };
  }

  async function handleSave() {
    if (!title.trim()) return;
    if (dbState.status !== 'ready') return;
    setSaving(true);
    try {
      const f = toStoryFields();
      if (isNew) {
        await storiesRepo.create(dbState.db, f);
      } else {
        await storiesRepo.update(dbState.db, parseInt(storyId, 10), f);
      }
      router.back();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (dbState.status !== 'ready') return;
    Alert.alert(
      'Delete story',
      'This will also remove the card from your review deck.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await storiesRepo.delete(dbState.db, parseInt(storyId, 10));
            router.back();
          },
        },
      ],
    );
  }

  const inputStyle = [
    styles.input,
    {
      color: roles.text,
      backgroundColor: roles.surface,
      borderColor: roles.border,
      fontFamily: fontFamily.body,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: roles.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[styles.list, { paddingTop: insets.top + space[4] }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <IconButton onPress={() => router.back()} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={24} color={roles.text} />
          </IconButton>
          <AppText variant="title" style={styles.heading}>
            {isNew ? 'New Story' : 'Edit Story'}
          </AppText>
          {!isNew && (
            <Pressable
              onPress={() => void handleDelete()}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              accessibilityLabel="Delete story"
            >
              <Ionicons name="trash-outline" size={22} color={roles.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Title */}
        <View style={styles.fieldGroup}>
          <AppText variant="label" tone="muted">Title</AppText>
          <TextInput
            style={inputStyle}
            placeholder="Story title…"
            placeholderTextColor={roles.textFaint}
            value={title}
            onChangeText={setTitle}
          />
        </View>

        {/* STAR fields */}
        {FIELDS.map((f) => (
          <View key={f.key} style={styles.fieldGroup}>
            <AppText variant="label" tone="muted">{f.label}</AppText>
            <TextInput
              style={[inputStyle, f.multiline && styles.multiline]}
              placeholder={f.placeholder}
              placeholderTextColor={roles.textFaint}
              value={fieldVal(f.key as string)}
              onChangeText={(v) => setField(f.key as string, v)}
              multiline={f.multiline}
              textAlignVertical={f.multiline ? 'top' : 'center'}
            />
          </View>
        ))}

        <View style={styles.saveRow}>
          <Button
            label={saving ? 'Saving…' : 'Save story'}
            variant="primary"
            onPress={() => void handleSave()}
            disabled={!title.trim() || saving}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: space[4],
    gap: space[4],
    paddingBottom: space[12],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginBottom: space[2],
  },
  heading: { flex: 1 },
  fieldGroup: { gap: space[1] },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    fontSize: fontSize.base,
    minHeight: 44,
  },
  multiline: {
    minHeight: 100,
    paddingTop: space[2],
  },
  saveRow: { marginTop: space[2] },
});

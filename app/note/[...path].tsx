import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runtime } from '../../src/platform/runtime';
import { useDbState } from '../../src/db/DbProvider';
import { filesRepo, progressRepo, type FileRow } from '../../src/db/repositories';
import { NoteWebView } from '../../src/reader/NoteWebView';
import type { NoteWebViewHandle } from '../../src/reader/NoteWebView.types';
import {
  ProgressSaver,
  buildRevealMessage,
  contentsItems,
  pathFromParams,
} from '../../src/reader/readerUtils';
import { isAllowedExternalUrl, type FromWeb } from '../../src/render/bridge';
import { radius, space, touchTarget } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { log } from '../../src/utils/log';
import {
  AppText,
  Button,
  ErrorState,
  MonoLabel,
  Sheet,
  StatusPill,
  type Status,
} from '../../src/ui';

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; title: string; message?: string }
  | { kind: 'not-found' }
  | { kind: 'missing-render'; row: FileRow }
  | { kind: 'ready'; row: FileRow; uri: string; resumeAnchor: string | null };

type Heading = { level: number; text: string; anchor: string };

const STATUSES: readonly string[] = ['todo', 'draft', 'solid', 'mastered', 'active'];

/** The reader: a cached, themed page in a WebView with contents, links, and resume. */
export default function NoteScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    path: string | string[];
    anchor?: string;
    line?: string;
    q?: string;
  }>();
  const path = pathFromParams(params.path);
  const dbState = useDbState();

  // Results are stored with the note they belong to, so a new note or a re-render starts
  // from "loading" without any state being reset inside an effect.
  const [reloadKey, setReloadKey] = useState(0);
  const key = `${path}|${reloadKey}`;
  const [loaded, setLoaded] = useState<{ key: string; load: Load } | null>(null);
  const [headingState, setHeadingState] = useState<{ key: string; list: Heading[] }>({
    key: '',
    list: [],
  });
  const [contentsOpen, setContentsOpen] = useState(false);

  let load: Load;
  if (dbState.status === 'loading') load = { kind: 'loading' };
  else if (dbState.status === 'error') {
    load = {
      kind: 'error',
      title: 'The reader needs the Android app',
      message: dbState.message,
    };
  } else load = loaded && loaded.key === key ? loaded.load : { kind: 'loading' };
  const headings = headingState.key === key ? headingState.list : [];

  const web = useRef<NoteWebViewHandle>(null);
  const saver = useRef(new ProgressSaver());
  const ready = useRef(false);

  // The newest values, for callbacks that outlive a render.
  const latest = useRef({ params, scheme: roles.scheme, load, dbState, path, key });
  useEffect(() => {
    latest.current = { params, scheme: roles.scheme, load, dbState, path, key };
  });

  useEffect(() => {
    ready.current = false;
    saver.current = new ProgressSaver();
    if (dbState.status !== 'ready') return;
    const db = dbState.db;
    let cancelled = false;
    const publish = (next: Load) => {
      if (!cancelled) setLoaded({ key, load: next });
    };
    (async () => {
      try {
        await runtime.ensureWebAssets();
        const row = await filesRepo.get(db, path);
        if (!row) return publish({ kind: 'not-found' });
        const uri = row.render_path ? runtime.renderFileUri(row.render_path) : null;
        if (!uri) return publish({ kind: 'missing-render', row });
        const progress = await progressRepo.get(db, path);
        await progressRepo.touch(db, path, new Date().toISOString());
        publish({ kind: 'ready', row, uri, resumeAnchor: progress?.last_anchor ?? null });
      } catch {
        log('reader.load-failed');
        publish({ kind: 'error', title: 'This note could not be opened' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dbState, path, key]);

  const saveProgress = useCallback((p: { pct: number; anchor: string }) => {
    const { dbState: s, path: notePath } = latest.current;
    if (s.status !== 'ready') return;
    progressRepo
      .save(s.db, notePath, { readPct: p.pct, lastAnchor: p.anchor, at: new Date().toISOString() })
      .catch(() => log('reader.progress-failed'));
  }, []);

  // Save the last position when leaving the note.
  useEffect(() => {
    const s = saver;
    return () => {
      const p = s.current.flush();
      if (p) saveProgress(p);
    };
  }, [path, saveProgress]);

  const onMessage = useCallback(
    (msg: FromWeb) => {
      const now = latest.current;
      switch (msg.type) {
        case 'ready': {
          ready.current = true;
          setHeadingState({ key: now.key, list: msg.headings });
          web.current?.send({ type: 'setTheme', scheme: now.scheme, vars: {} });
          const reveal = buildRevealMessage(now.params);
          if (reveal) web.current?.send(reveal);
          else if (now.load.kind === 'ready' && now.load.resumeAnchor) {
            web.current?.send({ type: 'scrollToAnchor', anchor: now.load.resumeAnchor });
          }
          break;
        }
        case 'openNote':
          router.push({
            pathname: '/note/[...path]',
            params: { path: msg.path.split('/'), ...(msg.anchor ? { anchor: msg.anchor } : {}) },
          } as unknown as Href);
          break;
        case 'openExternal':
          if (isAllowedExternalUrl(msg.url)) void Linking.openURL(msg.url);
          break;
        case 'progress': {
          const p = saver.current.consider(msg.pct, msg.anchor, Date.now());
          if (p) saveProgress(p);
          break;
        }
        default:
          break;
      }
    },
    [router, saveProgress],
  );

  useEffect(() => {
    if (ready.current) web.current?.send({ type: 'setTheme', scheme: roles.scheme, vars: {} });
  }, [roles.scheme]);

  const rerender = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    setLoaded({ key, load: { kind: 'loading' } });
    try {
      await runtime.rerenderNote(dbState.db, path);
      setReloadKey((k) => k + 1);
    } catch {
      setLoaded({ key, load: { kind: 'error', title: 'This note could not be rendered again' } });
    }
  }, [dbState, path, key]);

  const header = (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + space[2], backgroundColor: roles.bg, borderColor: roles.border },
      ]}
    >
      <View style={styles.headerRow}>
        <Button label="Back" variant="ghost" onPress={() => router.back()} />
        <View style={styles.headerText}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {load.kind === 'ready' || load.kind === 'missing-render' ? load.row.title : 'Note'}
          </AppText>
          <MonoLabel>{path}</MonoLabel>
        </View>
        {load.kind === 'ready' && headings.length > 0 ? (
          <Button label="Contents" variant="ghost" onPress={() => setContentsOpen(true)} />
        ) : null}
      </View>
      {load.kind === 'ready' || load.kind === 'missing-render' ? (
        <View style={styles.pills}>
          {load.row.status && STATUSES.includes(load.row.status.toLowerCase()) ? (
            <StatusPill status={load.row.status.toLowerCase() as Status} />
          ) : null}
          {load.row.is_private === 1 ? <StatusPill status="private" /> : null}
        </View>
      ) : null}
    </View>
  );

  let body;
  if (load.kind === 'loading') {
    body = (
      <View style={styles.center}>
        <AppText tone="muted">Opening…</AppText>
      </View>
    );
  } else if (load.kind === 'not-found') {
    body = (
      <ErrorState
        title="Note not found"
        message="It may have been removed in the last sync."
        actionLabel="Go back"
        onAction={() => router.back()}
      />
    );
  } else if (load.kind === 'missing-render') {
    body = (
      <ErrorState
        title="This note has not been rendered yet"
        actionLabel="Re-render"
        onAction={() => void rerender()}
      />
    );
  } else if (load.kind === 'error') {
    body = <ErrorState title={load.title} {...(load.message ? { message: load.message } : {})} />;
  } else {
    const row = load.row;
    body = (
      <NoteWebView
        ref={web}
        key={load.uri}
        uri={load.uri}
        initialScheme={roles.scheme}
        backgroundColor={roles.bg}
        onMessage={onMessage}
        onFailure={() => setLoaded({ key, load: { kind: 'missing-render', row } })}
      />
    );
  }

  const items = contentsItems(headings);
  return (
    <View style={[styles.root, { backgroundColor: roles.bg }]}>
      {header}
      {body}
      <Sheet visible={contentsOpen} title="Contents" onClose={() => setContentsOpen(false)}>
        <FlatList
          data={items}
          keyExtractor={(it, i) => `${it.anchor}-${i}`}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Go to ${item.text}`}
              onPress={() => {
                setContentsOpen(false);
                web.current?.send({ type: 'scrollToAnchor', anchor: item.anchor });
              }}
              style={({ pressed }) => [
                styles.row,
                { paddingLeft: space[2] + item.indent * space[4] },
                pressed && { backgroundColor: roles.accentTint },
              ]}
            >
              <AppText
                variant={item.indent === 0 ? 'body' : 'sm'}
                tone={item.indent <= 1 ? 'text' : 'soft'}
                numberOfLines={2}
              >
                {item.text}
              </AppText>
            </Pressable>
          )}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: space[3],
    paddingBottom: space[2],
    borderBottomWidth: 1,
    gap: space[1],
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headerText: { flex: 1 },
  pills: { flexDirection: 'row', gap: space[2], paddingLeft: space[2] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingRight: space[2],
    borderRadius: radius.sm,
  },
});

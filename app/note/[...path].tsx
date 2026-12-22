import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runtime } from '../../src/platform/runtime';
import { useDbState } from '../../src/db/DbProvider';
import { bookmarksRepo, chunksRepo, filesRepo, highlightsRepo, linksRepo, missionRepo, progressRepo, type FileRow } from '../../src/db/repositories';
import { NoteWebView } from '../../src/reader/NoteWebView';
import type { NoteWebViewHandle } from '../../src/reader/NoteWebView.types';
import {
  ProgressSaver,
  buildRevealMessage,
  contentsItems,
  pathFromParams,
} from '../../src/reader/readerUtils';
import { isAllowedExternalUrl, type FromWeb } from '../../src/render/bridge';
import { fontSize, radius, space, touchTarget } from '../../src/theme/tokens';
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
  const currentAnchor = useRef('');

  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findCount, setFindCount] = useState(0);
  const [findIndex, setFindIndex] = useState(0);

  const [linksOpen, setLinksOpen] = useState(false);
  const [backlinks, setBacklinks] = useState<{ path: string; title: string }[]>([]);
  const [related, setRelated] = useState<{ path: string; title: string }[]>([]);
  const [hasPrereqs, setHasPrereqs] = useState(false);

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

  // Load backlinks, related-by-meaning, and prereq status when the note is ready.
  useEffect(() => {
    if (dbState.status !== 'ready' || load.kind !== 'ready') return;
    const db = dbState.db;
    let cancelled = false;

    missionRepo.hasPrereqs(db, path).then((has) => {
      if (!cancelled) setHasPrereqs(has);
    }).catch(() => { /* non-critical */ });

    linksRepo.incomingWithTitle(db, path).then((rows) => {
      if (!cancelled) setBacklinks(rows);
    }).catch(() => log('reader.backlinks-failed'));

    // Related by meaning: use the note's first embedded chunk as the query vector.
    chunksRepo.firstEmbeddedId(db, path).then(async (chunkId) => {
      if (!chunkId || cancelled) return;
      const blob = await chunksRepo.getEmbeddingBlob(db, chunkId);
      if (!blob || cancelled) return;
      const rows = await chunksRepo.nearbyNotes(db, blob, path, 5);
      if (!cancelled) setRelated(rows);
    }).catch(() => log('reader.related-failed'));

    return () => { cancelled = true; };
  }, [dbState, path, load.kind]);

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
          if (now.dbState.status === 'ready') {
            highlightsRepo
              .listForPath(now.dbState.db, now.path)
              .then((items) => {
                if (items.length > 0)
                  web.current?.send({ type: 'applyHighlights', items });
              })
              .catch(() => log('reader.highlights-failed'));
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
          currentAnchor.current = msg.anchor;
          const p = saver.current.consider(msg.pct, msg.anchor, Date.now());
          if (p) saveProgress(p);
          break;
        }
        case 'findResult':
          setFindCount(msg.count);
          setFindIndex(msg.index);
          break;
        case 'selection': {
          if (now.dbState.status !== 'ready') break;
          const { db, } = now.dbState;
          highlightsRepo
            .save(db, now.path, msg.anchor, msg.quote)
            .then(() => highlightsRepo.listForPath(db, now.path))
            .then((items) => web.current?.send({ type: 'applyHighlights', items }))
            .catch(() => log('reader.highlight-save-failed'));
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

  const openFind = useCallback(() => setFindOpen(true), []);
  const closeFind = useCallback(() => {
    setFindOpen(false);
    setFindQuery('');
    setFindCount(0);
    setFindIndex(0);
    web.current?.send({ type: 'findClear' });
  }, []);
  const onFindChange = useCallback((text: string) => {
    setFindQuery(text);
    web.current?.send({ type: 'find', query: text });
  }, []);
  const findPrev = useCallback(() => web.current?.send({ type: 'findStep', dir: -1 }), []);
  const findNext = useCallback(() => web.current?.send({ type: 'findStep', dir: 1 }), []);

  const saveBookmark = useCallback(() => {
    const now = latest.current;
    if (now.dbState.status !== 'ready') return;
    const title = now.load.kind === 'ready' ? now.load.row.title : now.path;
    bookmarksRepo
      .save(now.dbState.db, now.path, currentAnchor.current, title)
      .catch(() => log('reader.bookmark-save-failed'));
  }, []);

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
        {load.kind === 'ready' ? (
          <Button label="Bookmark" variant="ghost" onPress={saveBookmark} />
        ) : null}
        {load.kind === 'ready' ? (
          <Button label="Find" variant="ghost" onPress={openFind} />
        ) : null}
        {load.kind === 'ready' && headings.length > 0 ? (
          <Button label="Contents" variant="ghost" onPress={() => setContentsOpen(true)} />
        ) : null}
        {load.kind === 'ready' ? (
          <Button label="Links" variant="ghost" onPress={() => setLinksOpen(true)} />
        ) : null}
        {load.kind === 'ready' && hasPrereqs ? (
          <Button
            label="Mission"
            variant="ghost"
            onPress={() =>
              router.push({
                pathname: '/mission/[...path]',
                params: { path: path.split('/') },
              } as Parameters<typeof router.push>[0])
            }
          />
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
      {findOpen ? (
        <View style={[styles.findBar, { borderColor: roles.border }]}>
          <TextInput
            style={[styles.findInput, { color: roles.text, backgroundColor: roles.surfaceRaised, borderColor: roles.border }]}
            placeholder="Find in note…"
            placeholderTextColor={roles.textSoft}
            value={findQuery}
            onChangeText={onFindChange}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={findNext}
          />
          <AppText variant="sm" tone="muted" style={styles.findCount}>
            {findCount > 0 ? `${findIndex + 1}/${findCount}` : findQuery.length > 0 ? '0' : ''}
          </AppText>
          <Button label="‹" variant="ghost" onPress={findPrev} />
          <Button label="›" variant="ghost" onPress={findNext} />
          <Button label="✕" variant="ghost" onPress={closeFind} />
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
            <View style={styles.contentsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Go to ${item.text}`}
                onPress={() => {
                  setContentsOpen(false);
                  web.current?.send({ type: 'scrollToAnchor', anchor: item.anchor });
                }}
                style={({ pressed }) => [
                  styles.row,
                  styles.contentsLabel,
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
              <Button
                label="Quiz"
                variant="ghost"
                onPress={() => {
                  setContentsOpen(false);
                  router.push({
                    pathname: '/quiz/[...path]',
                    params: {
                      path: path.split('/'),
                      anchor: item.anchor,
                      heading: item.text,
                    },
                  } as unknown as Parameters<typeof router.push>[0]);
                }}
              />
              <Button
                label="Listen"
                variant="ghost"
                onPress={() => {
                  setContentsOpen(false);
                  router.push({
                    pathname: '/listen/[...path]',
                    params: {
                      path: path.split('/'),
                      anchor: item.anchor,
                      heading: item.text,
                    },
                  } as unknown as Parameters<typeof router.push>[0]);
                }}
              />
            </View>
          )}
        />
      </Sheet>
      <Sheet visible={linksOpen} title="Links & Related" onClose={() => setLinksOpen(false)}>
        <FlatList
          data={[
            ...backlinks.map((r) => ({ kind: 'back' as const, path: r.path, title: r.title })),
            ...related.map((r) => ({ kind: 'related' as const, path: r.path, title: r.title })),
          ]}
          keyExtractor={(it, i) => `${it.kind}-${it.path}-${i}`}
          ListHeaderComponent={backlinks.length === 0 && related.length === 0 ? (
            <AppText tone="muted" style={{ padding: space[4] }}>No backlinks or related notes found.</AppText>
          ) : undefined}
          renderItem={({ item, index }) => {
            const prevKind = index === 0 ? null
              : (backlinks.length > 0 && index === backlinks.length) ? 'back' : null;
            const showHeader = index === 0
              ? item.kind === 'back' ? 'Backlinks' : 'Related by meaning'
              : prevKind === 'back' && item.kind === 'related' ? 'Related by meaning' : null;
            return (
              <>
                {showHeader ? (
                  <AppText
                    variant="cardTitle"
                    tone="muted"
                    style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[1] }}
                  >
                    {showHeader}
                  </AppText>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${item.title}`}
                  onPress={() => {
                    setLinksOpen(false);
                    router.push({
                      pathname: '/note/[...path]',
                      params: { path: item.path.split('/') },
                    } as unknown as Parameters<typeof router.push>[0]);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    { paddingHorizontal: space[4] },
                    pressed && { backgroundColor: roles.accentTint },
                  ]}
                >
                  <AppText numberOfLines={1}>{item.title}</AppText>
                  <MonoLabel>{item.path}</MonoLabel>
                </Pressable>
              </>
            );
          }}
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
  findBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderTopWidth: 1,
    paddingTop: space[2],
  },
  findInput: {
    flex: 1,
    height: touchTarget,
    paddingHorizontal: space[3],
    borderRadius: radius.sm,
    borderWidth: 1,
    fontSize: fontSize.base,
  },
  findCount: { minWidth: 40, textAlign: 'center' },
  contentsRow: { flexDirection: 'row', alignItems: 'center' },
  contentsLabel: { flex: 1 },
});

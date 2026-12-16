import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Embedder } from '../../src/ai/embeddingJob';
import { loadEmbedder, disposeEmbedder } from '../../src/ai/ExecuTorchEmbedder';
import type { ChunkKind } from '../../src/content/types';
import { useDbState } from '../../src/db/DbProvider';
import { recentSearchesRepo } from '../../src/db/repositories/recentSearches';
import { parseSnippet } from '../../src/search/snippet';
import { search } from '../../src/search/searchService';
import type { FileGroup, SearchHit } from '../../src/search/searchService';
import { hitLocation, cleanTableSnippet, lastHeading } from '../../src/search/hitLocation';
import { radius, space } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import {
  AppText,
  Chip,
  EmptyState,
  ErrorState,
  MonoLabel,
  SearchField,
} from '../../src/ui';

// ─── filter chips ────────────────────────────────────────────────────────────

const KIND_FILTERS: { label: string; value: ChunkKind | null }[] = [
  { label: 'All', value: null },
  { label: 'Q&A', value: 'qa' },
  { label: 'Code', value: 'code' },
  { label: 'Table', value: 'table' },
  { label: 'Text', value: 'text' },
];

// ─── snippet renderer ─────────────────────────────────────────────────────────

function SnippetText({ raw }: { raw: string }) {
  const { roles } = useTheme();
  const parts = parseSnippet(raw);
  return (
    <Text numberOfLines={2} style={{ flexShrink: 1 }}>
      {parts.map((p, i) =>
        p.highlight ? (
          <Text
            key={i}
            style={{ color: roles.accent, backgroundColor: roles.accentTint }}
          >
            {p.text}
          </Text>
        ) : (
          <Text key={i} style={{ color: roles.textSoft }}>
            {p.text}
          </Text>
        ),
      )}
    </Text>
  );
}

// ─── hit row ─────────────────────────────────────────────────────────────────

function HitRow({ hit, onPress }: { hit: SearchHit; onPress: () => void }) {
  const { roles } = useTheme();
  const firstLine = hit.kind === 'qa'
    ? (hit.headingPath || hit.title)
    : (hit.headingPath ? lastHeading(hit.headingPath) : hit.title);
  const rawSnippet = hit.kind === 'table' ? cleanTableSnippet(hit.snippet) : hit.snippet;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.hitRow,
        { backgroundColor: pressed ? roles.accentTint : 'transparent' },
      ]}
    >
      <AppText numberOfLines={2} style={{ color: roles.text }}>
        {firstLine}
      </AppText>
      <MonoLabel style={{ color: roles.textMuted }}>
        {hitLocation(hit)}
      </MonoLabel>
      <SnippetText raw={rawSnippet} />
    </Pressable>
  );
}

// ─── file group ───────────────────────────────────────────────────────────────

function FileGroupCard({
  group,
  query,
  onHitPress,
}: {
  group: FileGroup;
  query: string;
  onHitPress: (hit: SearchHit) => void;
}) {
  const { roles } = useTheme();
  return (
    <View
      style={[
        styles.groupCard,
        { backgroundColor: roles.surface, borderColor: roles.border },
      ]}
    >
      <AppText
        variant="lead"
        numberOfLines={1}
        style={[styles.groupTitle, { color: roles.text }]}
      >
        {group.title}
      </AppText>
      <MonoLabel style={{ color: roles.textMuted }}>
        {group.path}
      </MonoLabel>
      {group.hits.map((hit) => (
        <HitRow key={hit.chunkId} hit={hit} onPress={() => onHitPress(hit)} />
      ))}
      {group.moreCount > 0 && (
        <AppText tone="muted" style={styles.moreLabel}>
          +{group.moreCount} more in this file
        </AppText>
      )}
    </View>
  );
}

// ─── recent chips ─────────────────────────────────────────────────────────────

function RecentList({
  recents,
  onSelect,
  onClear,
}: {
  recents: string[];
  onSelect: (q: string) => void;
  onClear: () => void;
}) {
  const { roles } = useTheme();
  if (recents.length === 0) return null;
  return (
    <View style={styles.recentSection}>
      <View style={styles.recentHeader}>
        <AppText tone="muted" style={styles.recentTitle}>
          Recent
        </AppText>
        <Pressable onPress={onClear} accessibilityRole="button" hitSlop={8}>
          <AppText tone="muted" style={{ color: roles.accent }}>
            Clear
          </AppText>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.recentScroll}
      >
        {recents.map((q) => (
          <Chip key={q} label={q} active={false} onPress={() => onSelect(q)} />
        ))}
      </ScrollView>
    </View>
  );
}

// ─── main screen ──────────────────────────────────────────────────────────────

/** Search screen: keyword search with kind filters and recent searches. */
export default function SearchScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const dbState = useDbState();
  const insets = useSafeAreaInsets();

  const [rawInput, setRawInput] = useState('');
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<ChunkKind | null>(null);
  const [includeMeta, setIncludeMeta] = useState(false);
  const [byMeaning, setByMeaning] = useState(false);
  const [groups, setGroups] = useState<FileGroup[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);
  const pageRef = useRef(0);
  const embedderRef = useRef<Embedder | null>(null);
  const embedderLoadingRef = useRef(false);

  // Load recent searches on mount
  useEffect(() => {
    if (dbState.status !== 'ready') return;
    recentSearchesRepo.list(dbState.db).then(setRecents).catch(() => undefined);
  }, [dbState]);

  // Dispose embedder when the screen unmounts
  useEffect(() => {
    return () => {
      embedderRef.current = null;
      disposeEmbedder();
    };
  }, []);

  async function runSearch(q: string, kf: ChunkKind | null, meta: boolean, bm: boolean, pg: number) {
    if (dbState.status !== 'ready') return;
    if (!q.trim()) {
      setGroups([]);
      setTotal(0);
      setHasMore(false);
      return;
    }
    setLoading(true);
    try {
      // Lazily load the embedder when "By meaning" is on
      if (bm && !embedderRef.current && !embedderLoadingRef.current) {
        embedderLoadingRef.current = true;
        try {
          embedderRef.current = await loadEmbedder();
        } catch {
          // Embedder unavailable (e.g. web bundle); byMeaning falls back to keyword only
        } finally {
          embedderLoadingRef.current = false;
        }
      }

      let queryEmbedding: Uint8Array | undefined;
      if (bm && embedderRef.current) {
        try {
          const f32 = await embedderRef.current.embed(q);
          queryEmbedding = new Uint8Array(f32.buffer);
        } catch {
          // Embedding failed; fall back to keyword only
        }
      }

      const result = await search(dbState.db, q, {
        kind: kf,
        includeMeta: meta,
        byMeaning: bm,
        queryEmbedding,
        page: pg,
      });
      if (pg === 0) {
        setGroups(result.groups);
      } else {
        setGroups((prev) => [...prev, ...result.groups]);
      }
      setTotal(result.total);
      setHasMore(result.hasMore);
      setPage(pg);
      // Save to recents
      await recentSearchesRepo.save(dbState.db, q);
      const updated = await recentSearchesRepo.list(dbState.db);
      setRecents(updated);
    } catch {
      // silent – don't surface transient search errors in the UI
    } finally {
      setLoading(false);
    }
  }

  function handleDebouncedQuery(v: string) {
    setQuery(v);
    pageRef.current = 0;
    void runSearch(v, kindFilter, includeMeta, byMeaning, 0);
  }

  function handleKindChange(kf: ChunkKind | null) {
    setKindFilter(kf);
    pageRef.current = 0;
    void runSearch(query, kf, includeMeta, byMeaning, 0);
  }

  function handleMetaToggle() {
    const next = !includeMeta;
    setIncludeMeta(next);
    pageRef.current = 0;
    void runSearch(query, kindFilter, next, byMeaning, 0);
  }

  function handleMeaningToggle() {
    const next = !byMeaning;
    setByMeaning(next);
    if (!next) {
      embedderRef.current = null;
      disposeEmbedder();
    }
    pageRef.current = 0;
    void runSearch(query, kindFilter, includeMeta, next, 0);
  }

  function handleLoadMore() {
    if (!hasMore || loading) return;
    const next = page + 1;
    void runSearch(query, kindFilter, includeMeta, byMeaning, next);
  }

  function handleSelectRecent(q: string) {
    setRawInput(q);
    setQuery(q);
    pageRef.current = 0;
    void runSearch(q, kindFilter, includeMeta, byMeaning, 0);
  }

  const renderGroup = useCallback(
    ({ item }: { item: FileGroup }) => (
      <FileGroupCard group={item} query={query} onHitPress={handleHitPress} />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query],
  );

  async function handleClearRecents() {
    if (dbState.status !== 'ready') return;
    await recentSearchesRepo.clear(dbState.db);
    setRecents([]);
  }

  function handleHitPress(hit: SearchHit) {
    const pathSegments = hit.path.split('/');
    router.push({
      pathname: '/note/[...path]',
      params: {
        path: pathSegments,
        anchor: hit.anchor,
        line: String(hit.line),
        q: query,
      },
    });
  }

  if (dbState.status === 'error') {
    return <ErrorState title="Database error" message={dbState.message} />;
  }

  const showEmpty = !loading && query.trim().length > 0 && groups.length === 0;
  const showRecents = !query.trim();

  return (
    <View style={[styles.screen, { backgroundColor: roles.bg }]}>
      {/* Search field */}
      <View style={[styles.header, { borderBottomColor: roles.border, paddingTop: insets.top + space[4] }]}>
        <SearchField
          value={rawInput}
          onChangeText={setRawInput}
          onChangeDebounced={handleDebouncedQuery}
          autoFocus={false}
        />
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={styles.chips}
      >
        {KIND_FILTERS.map((f) => (
          <Chip
            key={String(f.value)}
            label={f.label}
            active={kindFilter === f.value}
            onPress={() => handleKindChange(f.value)}
          />
        ))}
        <Chip
          label="Meta"
          active={includeMeta}
          onPress={handleMetaToggle}
        />
        <Chip
          label="By meaning"
          active={byMeaning}
          onPress={handleMeaningToggle}
        />
      </ScrollView>

      {/* Results / empty / recents */}
      {showRecents ? (
        <RecentList
          recents={recents}
          onSelect={handleSelectRecent}
          onClear={() => void handleClearRecents()}
        />
      ) : showEmpty ? (
        <EmptyState
          title="No results"
          message={`Nothing matched "${query}". Try fewer words or a different filter.`}
        />
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(g) => g.path}
          renderItem={renderGroup}
          contentContainerStyle={styles.list}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            total > 0 ? (
              <AppText tone="muted" style={styles.totalLabel}>
                {total} result{total === 1 ? '' : 's'}
              </AppText>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: space[4],
    paddingTop: space[4],
    paddingBottom: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chips: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    gap: space[2],
  },
  list: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[8],
    gap: space[3],
  },
  groupCard: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space[3],
    gap: space[2],
  },
  groupTitle: {
    marginBottom: space[1],
  },
  hitRow: {
    paddingVertical: space[2],
    gap: space[1],
  },
  moreLabel: {
    paddingTop: space[1],
  },
  totalLabel: {
    marginBottom: space[2],
  },
  recentSection: {
    paddingTop: space[3],
    gap: space[2],
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
  },
  recentTitle: {
    textTransform: 'uppercase',
  },
  recentScroll: {
    paddingHorizontal: space[4],
    gap: space[2],
  },
});

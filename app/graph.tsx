import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle } from 'react-native-reanimated';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useTapGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import { Circle, G, Line, Svg, Text as SvgText } from 'react-native-svg';
import { MMKV } from 'react-native-mmkv';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDbState } from '../src/db/DbProvider';
import { metaRepo } from '../src/db/repositories/meta';
import { graphRepo } from '../src/db/repositories/graph';
import { computeLayout, type GraphLayout } from '../src/graph/layout';
import { useSettings } from '../src/settings/settingsStore';
import { palette, space } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { AppText, IconButton } from '../src/ui';
import { DotGrid } from '../src/ui/DotGrid';

/* eslint-disable react-hooks/immutability -- reanimated SharedValues are designed to be mutated; .value = x is correct usage, not a React Compiler violation */
/* eslint-disable react-hooks/set-state-in-effect -- loadLayout sets state only after async awaits; cascading render is intended */

// ─── constants ────────────────────────────────────────────────────────────────

const MIN_SCALE = 0.08;
const MAX_SCALE = 4;
const NODE_R = 10;
const HIT_SCREEN_PX = 36;
const LABEL_MAX = 18;

/** Domain → palette color (cycling through a fixed set, no hex literals). */
const DOMAIN_PALETTE = [
  palette.lime300,
  palette.neutral400,
  palette.lime200,
  palette.neutral600,
  palette.neutral200,
  palette.neutral500,
  palette.olive700,
  palette.neutral700,
];

const layoutStorage = new MMKV({ id: 'prepverse.graph' });

// ─── helpers ──────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function findTappedNode(
  layout: GraphLayout,
  canvasX: number,
  canvasY: number,
  currentScale: number,
): string | null {
  const hitR = HIT_SCREEN_PX / currentScale;
  let best: string | null = null;
  let bestDist = hitR;
  for (const node of layout.nodes) {
    const dx = node.x - canvasX;
    const dy = node.y - canvasY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < bestDist) {
      bestDist = dist;
      best = node.path;
    }
  }
  return best;
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}

// ─── graph canvas ─────────────────────────────────────────────────────────────

function GraphCanvas({ layout }: { layout: GraphLayout }) {
  const { roles } = useTheme();
  const domainColors = useMemo(() => {
    const m = new Map<string, string>();
    for (const node of layout.nodes) {
      if (!m.has(node.domain)) {
        m.set(node.domain, DOMAIN_PALETTE[m.size % DOMAIN_PALETTE.length]!);
      }
    }
    return m;
  }, [layout.nodes]);

  return (
    <Svg
      width={layout.width}
      height={layout.height}
      style={{ overflow: 'visible' }}
    >
      {/* Edges first (behind nodes) */}
      {layout.edges.map((edge, i) => {
        const fromNode = layout.nodes.find((n) => n.path === edge.from_path);
        const toNode = layout.nodes.find((n) => n.path === edge.to_path);
        if (!fromNode || !toNode) return null;

        let stroke: string;
        let strokeDasharray: string | undefined;
        let strokeOpacity: number;

        if (edge.kind === 'prereq') {
          stroke = roles.accent;
          strokeOpacity = 0.7;
          strokeDasharray = undefined;
        } else if (edge.kind === 'related') {
          stroke = roles.textSoft;
          strokeOpacity = 0.5;
          strokeDasharray = '8 4';
        } else {
          // body
          stroke = roles.border;
          strokeOpacity = 0.35;
          strokeDasharray = undefined;
        }

        return (
          <Line
            key={`e${i}`}
            x1={fromNode.x}
            y1={fromNode.y}
            x2={toNode.x}
            y2={toNode.y}
            stroke={stroke}
            strokeWidth={1.5}
            strokeOpacity={strokeOpacity}
            strokeDasharray={strokeDasharray}
          />
        );
      })}

      {/* Nodes */}
      {layout.nodes.map((node) => {
        const fill = domainColors.get(node.domain) ?? DOMAIN_PALETTE[0]!;
        const label = truncate(node.title, LABEL_MAX);
        return (
          <G key={node.path}>
            <Circle
              cx={node.x}
              cy={node.y}
              r={NODE_R}
              fill={fill}
              fillOpacity={0.85}
              stroke={roles.border}
              strokeWidth={1}
            />
            <SvgText
              x={node.x}
              y={node.y + NODE_R + 11}
              fontSize={9}
              fill={roles.textMuted}
              textAnchor="middle"
            >
              {label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

// ─── main screen ──────────────────────────────────────────────────────────────

/** Knowledge graph: all files as nodes, link edges, pan/pinch/tap. */
export default function GraphScreen() {
  const { roles } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { showPrivate, includeMeta } = useSettings();
  const dbState = useDbState();

  const [layout, setLayout] = useState<GraphLayout | null>(null);
  const [loading, setLoading] = useState(true);

  // ── transform shared values ──────────────────────────────────────────────
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);

  // saved state at gesture start
  const savedTX = useSharedValue(0);
  const savedTY = useSharedValue(0);
  const savedScale = useSharedValue(1);
  const savedFX = useSharedValue(0);
  const savedFY = useSharedValue(0);

  const layoutRef = useRef<GraphLayout | null>(null);

  // ── load layout ──────────────────────────────────────────────────────────
  const loadLayout = useCallback(async () => {
    if (dbState.status !== 'ready') return;
    const db = dbState.db;

    setLoading(true);
    const commit = await metaRepo.get(db, 'synced_commit');
    const cacheKey = `layout.${commit ?? 'none'}.priv${showPrivate ? 1 : 0}.meta${includeMeta ? 1 : 0}`;

    let parsed: GraphLayout | null = null;
    const cached = layoutStorage.getString(cacheKey);
    if (cached) {
      try {
        parsed = JSON.parse(cached) as GraphLayout;
      } catch {
        parsed = null;
      }
    }

    if (!parsed) {
      const [nodes, edges] = await Promise.all([
        graphRepo.nodes(db, showPrivate, includeMeta),
        graphRepo.edges(db, showPrivate, includeMeta),
      ]);
      parsed = computeLayout(nodes, edges);
      layoutStorage.set(cacheKey, JSON.stringify(parsed));
    }

    // Set initial viewport to fit the whole graph
    const availH = screenH - insets.top - 48; // minus header
    const fitScale = clamp(
      Math.min(screenW * 0.95 / parsed.width, availH * 0.95 / parsed.height),
      MIN_SCALE,
      MAX_SCALE,
    );
    translateX.value = (screenW - parsed.width * fitScale) / 2;
    translateY.value = insets.top + 48 + (availH - parsed.height * fitScale) / 2;
    scale.value = fitScale;

    layoutRef.current = parsed;
    setLayout(parsed);
    setLoading(false);
  }, [dbState, showPrivate, includeMeta, screenW, screenH, insets.top, translateX, translateY, scale]);

  useEffect(() => {
    void loadLayout();
  }, [loadLayout]);

  // ── gestures ──────────────────────────────────────────────────────────────
  const panGesture = usePanGesture({
    onBegin: () => {
      savedTX.value = translateX.value;
      savedTY.value = translateY.value;
    },
    onUpdate: (e) => {
      translateX.value = savedTX.value + e.translationX;
      translateY.value = savedTY.value + e.translationY;
    },
  });

  // Track whether we have captured the initial focal point for the current pinch gesture
  const focalCaptured = useSharedValue(0);

  const pinchGesture = usePinchGesture({
    onBegin: () => {
      savedScale.value = scale.value;
      savedTX.value = translateX.value;
      savedTY.value = translateY.value;
      focalCaptured.value = 0;
    },
    onUpdate: (e) => {
      // Capture focal point on first update (not available in onBegin)
      if (focalCaptured.value === 0) {
        savedFX.value = e.focalX;
        savedFY.value = e.focalY;
        focalCaptured.value = 1;
      }
      const newScale = clamp(savedScale.value * e.scale, MIN_SCALE, MAX_SCALE);
      const ratio = newScale / savedScale.value;
      translateX.value = savedFX.value - (savedFX.value - savedTX.value) * ratio;
      translateY.value = savedFY.value - (savedFY.value - savedTY.value) * ratio;
      scale.value = newScale;
    },
  });

  const tapGesture = useTapGesture({
    onActivate: (e) => {
      const currentLayout = layoutRef.current;
      if (!currentLayout) return;
      const canvasX = (e.x - translateX.value) / scale.value;
      const canvasY = (e.y - translateY.value) / scale.value;
      const path = findTappedNode(currentLayout, canvasX, canvasY, scale.value);
      if (path) {
        router.push({
          pathname: '/note/[...path]',
          params: { path: path.split('/') },
        } as Parameters<typeof router.push>[0]);
      }
    },
  });

  const composedGesture = useSimultaneousGestures(panGesture, pinchGesture, tapGesture);

  // ── animated style ────────────────────────────────────────────────────────
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <View style={[styles.root, { backgroundColor: roles.bg }]}>
      {/* Fixed dot grid behind everything */}
      <DotGrid width={screenW} height={screenH} />

      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + space[2], borderBottomColor: roles.border, backgroundColor: roles.bg },
        ]}
      >
        <IconButton onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={roles.text} />
        </IconButton>
        <AppText variant="title" style={{ flex: 1, marginLeft: space[3] }}>
          Graph
        </AppText>
      </View>

      {loading || !layout ? (
        <View style={styles.center}>
          <ActivityIndicator color={roles.accent} size="large" />
          <AppText variant="sm" tone="muted" style={{ marginTop: space[3] }}>
            Computing layout…
          </AppText>
        </View>
      ) : (
        <GestureDetector gesture={composedGesture}>
          <View style={styles.canvas}>
            <Animated.View style={[{ transformOrigin: '0 0' }, animatedStyle]}>
              <GraphCanvas layout={layout} />
            </Animated.View>
          </View>
        </GestureDetector>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    borderBottomWidth: 1,
  },
  canvas: { flex: 1, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

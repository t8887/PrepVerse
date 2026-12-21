import { ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { radius, space } from '../theme/tokens';
import type { ActivityDay } from '../db/repositories/activity';

/** Size of one day cell in dp. */
const CELL = 10;
/** Gap between cells in dp. */
const GAP = 2;

/** Map an activity level to 0–3 for colour bucketing. */
function level(day: ActivityDay | undefined): 0 | 1 | 2 | 3 {
  if (!day || day.actions === 0) return 0;
  if (day.actions <= 2) return 1;
  if (day.actions <= 5) return 2;
  return 3;
}

/**
 * 26-week GitHub-style heatmap.
 * Renders a horizontal grid where each column = one week (Mon–Sun), newest on the right.
 */
export function Heatmap({
  data,
  weeks = 26,
}: {
  /** Map from YYYY-MM-DD to ActivityDay, as activityRepo.heatmap returns. */
  data: Record<string, ActivityDay>;
  weeks?: number;
}) {
  const { roles } = useTheme();

  // Compute the day array: `weeks * 7` days ending today (or the last full column)
  const today = new Date();
  // Advance to the end of the current ISO week (Sunday)
  const dowOffset = today.getUTCDay(); // 0=Sun … 6=Sat; we want column end on Sat
  // Snap so the last column's last day is today's Saturday or today itself
  const totalDays = weeks * 7;
  const days: string[] = [];
  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    days.push(d.toISOString().slice(0, 10));
  }

  // Split into columns of 7 (each column = one week)
  const columns: string[][] = [];
  for (let w = 0; w < weeks; w++) {
    columns.push(days.slice(w * 7, w * 7 + 7));
  }

  const colors: Record<0 | 1 | 2 | 3, string> = {
    0: roles.border,
    1: roles.accentTint,
    2: roles.accent + 'aa',
    3: roles.accent,
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {columns.map((col, wi) => (
        <View key={wi} style={styles.column}>
          {col.map((day) => (
            <View
              key={day}
              style={[
                styles.cell,
                { backgroundColor: colors[level(data[day])] },
              ]}
            />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: space[1], gap: GAP },
  column: { gap: GAP },
  cell: { width: CELL, height: CELL, borderRadius: radius.sm / 2 },
});

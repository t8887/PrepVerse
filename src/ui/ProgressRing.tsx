import { View } from 'react-native';
import { Circle, Svg } from 'react-native-svg';
import { useTheme } from '../theme/useTheme';

interface Props {
  /** Fraction 0–1. Values outside this range are clamped. */
  ratio: number;
  size?: number;
  strokeWidth?: number;
}

/** Circular progress ring driven by a 0–1 retention ratio. */
export function ProgressRing({ ratio, size = 32, strokeWidth = 3 }: Props) {
  const { roles } = useTheme();
  const clamped = Math.min(1, Math.max(0, ratio));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const cx = size / 2;

  return (
    <View style={{ transform: [{ rotate: '-90deg' }] }}>
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cx}
          r={r}
          stroke={roles.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {clamped > 0 && (
          <Circle
            cx={cx}
            cy={cx}
            r={r}
            stroke={roles.accent}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={[clamped * circumference, (1 - clamped) * circumference]}
            strokeLinecap="round"
          />
        )}
      </Svg>
    </View>
  );
}

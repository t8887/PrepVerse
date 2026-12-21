import type { ReactElement } from 'react';
import { Circle, Svg } from 'react-native-svg';
import { gridSpacing } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

interface Props {
  width: number;
  height: number;
}

/** Static SVG dot grid background (24 px pitch) used behind Today and Graph. */
export function DotGrid({ width, height }: Props) {
  const { roles } = useTheme();
  const dots: ReactElement[] = [];
  const cols = Math.ceil(width / gridSpacing) + 1;
  const rows = Math.ceil(height / gridSpacing) + 1;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      dots.push(
        <Circle
          key={`${row}-${col}`}
          cx={col * gridSpacing}
          cy={row * gridSpacing}
          r={1}
          fill={roles.gridDot}
        />,
      );
    }
  }
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', top: 0, left: 0 }}>
      {dots}
    </Svg>
  );
}

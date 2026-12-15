import type { TextProps } from 'react-native';
import { AppText } from './AppText';

/** File-reference label (`folder › file › heading · line`), middle-truncated. */
export function MonoLabel({ children, ...rest }: Omit<TextProps, 'numberOfLines'>) {
  return (
    <AppText variant="label" tone="muted" numberOfLines={1} ellipsizeMode="middle" {...rest}>
      {children}
    </AppText>
  );
}

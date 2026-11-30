import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';

import { MAP_BUTTON_SIZE, MAP_BUTTON_SLOP, makeStyles, spacing, useTheme } from '@/theme';

const ICON_SIZE = spacing.md + spacing.xs;

// A round map button (docs/DESIGN.md "Icon Actions"): white surface, soft shadow, grey icon. Drawn at
// MAP_BUTTON_SIZE; its touch area reaches MIN_TOUCH_TARGET.
// An active button (for example while following the blue dot) shows its icon in the primary colour.
export function RoundButton({
  icon: Icon,
  label,
  onPress,
  active = false,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      style={styles.button}
      hitSlop={MAP_BUTTON_SLOP}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
    >
      <Icon color={active ? colors.primary : colors.textSecondary} size={ICON_SIZE} />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors, elevation }) => ({
  button: {
    width: MAP_BUTTON_SIZE,
    height: MAP_BUTTON_SIZE,
    borderRadius: MAP_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sheet,
    ...elevation.level2,
  },
}));

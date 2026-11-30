import { Minus, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { MAP_BUTTON_SIZE, MAP_BUTTON_SLOP, makeStyles, spacing, useTheme } from '@/theme';

const ICON_SIZE = spacing.md + spacing.xs;

// Owner, 2026-11-26: zoom in and zoom out as one pill (+ above -), so the map's buttons fit in one
// column on smaller screens. Each half is drawn at MAP_BUTTON_SIZE; its touch area reaches
// MIN_TOUCH_TARGET at the sides and the outer end.
export function ZoomPill({ zoomInLabel, zoomOutLabel, onZoomIn, onZoomOut }: { zoomInLabel: string; zoomOutLabel: string; onZoomIn: () => void; onZoomOut: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.pill}>
      <Pressable
        style={styles.half}
        hitSlop={{ top: MAP_BUTTON_SLOP, left: MAP_BUTTON_SLOP, right: MAP_BUTTON_SLOP }}
        onPress={onZoomIn}
        accessibilityRole="button"
        accessibilityLabel={zoomInLabel}
      >
        <Plus color={colors.textSecondary} size={ICON_SIZE} />
      </Pressable>
      <View style={styles.divider} />
      <Pressable
        style={styles.half}
        hitSlop={{ bottom: MAP_BUTTON_SLOP, left: MAP_BUTTON_SLOP, right: MAP_BUTTON_SLOP }}
        onPress={onZoomOut}
        accessibilityRole="button"
        accessibilityLabel={zoomOutLabel}
      >
        <Minus color={colors.textSecondary} size={ICON_SIZE} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(({ colors, elevation }) => ({
  pill: {
    width: MAP_BUTTON_SIZE,
    borderRadius: MAP_BUTTON_SIZE / 2,
    backgroundColor: colors.sheet,
    ...elevation.level2,
  },
  half: {
    width: MAP_BUTTON_SIZE,
    height: MAP_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    marginHorizontal: spacing.sm,
    backgroundColor: colors.outline,
  },
}));

import { Bus, CircleCheck, Crosshair, Flag, MapPinOff, Navigation, Radio, ShieldAlert, TriangleAlert, Users, X } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { Button, IconTile, StatusPill } from '@/components';
import type { RelayReach } from '@/shared/relay/reach';
import { ageSeconds } from '@/shared/telemetry/coverage';
import { seatTier } from '@/shared/telemetry/occupancy';
import type { VehicleSnapshot } from '@/shared/telemetry/vehicle';
import type { VehicleStatus } from '@/shared/telemetry/vehicleStatus';
import { strings } from '@/strings';

import { useRelayReach } from './useRelayReach';
import { MIN_TOUCH_TARGET, makeStyles, radii, spacing, useTheme } from '@/theme';

type VehicleCardProps = {
  vehicle: VehicleSnapshot;
  nowMs: number;
  // Name of the stop ahead of the vehicle, or null at the end of its line
  nextStop: string | null;
  // VS1: what it is doing; the pill names it (nothing while moving)
  status: VehicleStatus;
  // Owner, 2026-11-26: the last stop of the leg it drives now, or null
  boundFor: string | null;
  // Metres by road from the multicab to the commuter, to ask whether its sharing reaches them
  // (option c); null when there is nothing to ask
  reachAheadM: number | null;
  // With the sharing's answer, so Track can warn first when it ends before the commuter's spot
  onTrack: (reach: RelayReach | null) => void;
  // No phone location and no simulated one: Track is greyed out, with a button that turns it on
  // (Emjay, 2026-10-26)
  locationOff?: boolean;
  onTurnOnLocation?: () => void;
  // CF1: drawn at an estimated position (silent 60 s to 2 minutes)
  estimated?: boolean;
  onClose: () => void;
};

const ICON_SIZE = spacing.md + spacing.xs;
const SMALL_ICON = spacing.md;

// The tapped multicab (restyle): route and plate, next stop by name, the seat level, how fresh the position is,
// where it is bound for and whether its sharing reaches the commuter (owner, 2026-11-26; it replaced
// PRD 7.4's "1.4 km from you", which Track still shows). The ETA shows only
// after Track opens the tracking panel (L2; Emjay, 2026-10-24). A live vehicle the server has not
// verified says "Prototype data, unverified" (PRD 0.7).
export function VehicleCard({ vehicle, nowMs, nextStop, status, boundFor, reachAheadM, onTrack, locationOff = false, onTurnOnLocation, estimated = false, onClose }: VehicleCardProps) {
  const styles = useStyles();
  const { colors, typography, mapPaint, elevation } = useTheme();
  const tier = seatTier(vehicle.seatsTaken);
  const reach = useRelayReach(vehicle.id, reachAheadM);
  const tierColor = { green: mapPaint.occupancyGreen, yellow: mapPaint.occupancyYellow, amber: mapPaint.occupancyAmber, red: mapPaint.occupancyRed }[tier];
  const age = strings.live.vehicle.ageSeconds(ageSeconds(vehicle.lastPacketMs, nowMs));
  return (
    <View style={[styles.card, elevation.level3]}>
      <View style={styles.head}>
        <IconTile icon={Bus} />
        <View style={styles.grow}>
          <View style={styles.titleRow}>
            <Text style={typography.labelLg}>{strings.live.vehicle.route(vehicle.routeCode)}</Text>
            <View style={styles.plate}>
              <Text style={typography.labelSm}>{vehicle.label}</Text>
            </View>
          </View>
          {nextStop ? (
            <Text style={typography.bodySm} numberOfLines={1}>
              {strings.live.vehicle.next(nextStop)}
            </Text>
          ) : null}
        </View>
        {status !== 'moving' ? <StatusPill label={strings.live.vehicle[status]} tone="warning" /> : null}
        <Pressable style={styles.icon} onPress={onClose} accessibilityRole="button" accessibilityLabel={strings.live.vehicle.close}>
          <X color={colors.textSecondary} size={ICON_SIZE} />
        </Pressable>
      </View>
      <View style={styles.facts}>
        <View style={styles.fact}>
          <View style={[styles.dot, { backgroundColor: tierColor }]} />
          <Users color={colors.textSecondary} size={SMALL_ICON} />
          <Text style={typography.bodySm}>{strings.live.vehicle.seatLevel[tier]}</Text>
        </View>
        <View style={styles.fact}>
          <Radio color={vehicle.demo ? colors.textSecondary : colors.success} size={SMALL_ICON} />
          <Text style={typography.bodySm}>{vehicle.demo ? strings.live.vehicle.demo(age) : strings.live.vehicle.liveGps(age)}</Text>
        </View>
        {estimated ? (
          <View style={styles.fact}>
            <Navigation color={colors.textSecondary} size={SMALL_ICON} />
            <Text style={typography.bodySm}>{strings.live.vehicle.estimated}</Text>
          </View>
        ) : null}
        {boundFor ? (
          <View style={styles.fact}>
            <Flag color={colors.textSecondary} size={SMALL_ICON} />
            <Text style={[typography.bodySm, styles.factText]} numberOfLines={1}>
              {strings.live.vehicle.boundFor(boundFor)}
            </Text>
          </View>
        ) : null}
        {reach ? (
          <View style={styles.fact}>
            {reach === 'passes' ? <CircleCheck color={colors.success} size={SMALL_ICON} /> : <TriangleAlert color={colors.warning} size={SMALL_ICON} />}
            <Text style={typography.bodySm}>{reach === 'passes' ? strings.live.vehicle.reachPasses : strings.live.vehicle.reachEndsBefore}</Text>
          </View>
        ) : null}
        {!vehicle.demo && vehicle.verified !== true ? (
          <View style={styles.fact}>
            <ShieldAlert color={colors.warning} size={SMALL_ICON} />
            <Text style={typography.bodySm}>{strings.live.vehicle.unverified}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.track}>
        <Button label={strings.live.vehicle.track} leadingIcon={Crosshair} onPress={() => onTrack(reach)} disabled={locationOff} />
        {locationOff && onTurnOnLocation ? (
          <Button label={strings.live.tracking.turnOnToTrack} leadingIcon={MapPinOff} variant="text" onPress={onTurnOnLocation} />
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.sm + spacing.xs,
    padding: spacing.md,
    paddingRight: spacing.xs,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + spacing.xs,
  },
  grow: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  plate: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radii.badge,
    backgroundColor: colors.surface,
  },
  icon: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.sm + spacing.xs,
    marginRight: spacing.sm + spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLow,
  },
  fact: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  // A long stop name is cut with an ellipsis instead of pushing the card wider
  factText: {
    flexShrink: 1,
  },
  track: {
    gap: spacing.xs,
    marginRight: spacing.sm + spacing.xs,
  },
  dot: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: spacing.sm,
  },
}));

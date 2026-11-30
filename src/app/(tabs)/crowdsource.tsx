import { useIsFocused } from 'expo-router';
import { BadgeCheck, Clock, Flag, LogOut, MapPin, MessagesSquare, ShieldCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Chip, LineBadge, SkeletonCard, StatusPill, TopBar } from '@/components';
import { useRouteData } from '@/data/RouteDataProvider';
import { promptSignIn } from '@/features/auth/promptSignIn';
import { useSkeleton } from '@/features/loading/useSkeleton';
import { DEMO_SEED, FEED_FLAG_HIDE_COUNT, FLAG_TAGS, SKELETON_LONG_MS } from '@/shared/config';
import { demoFeed, vehicleLabelOf, type FeedPost } from '@/shared/demo/feed';
import { keptPosts } from '@/shared/feed/saved';
import { routeCodesOf } from '@/shared/ui/routeVisibility';
import { isNetworkFailure } from '@/shared/util/networkError';
import { useConnectionStore } from '@/state/connectionStore';
import { flagPost, useCrowd, useFlaggedStore, useOwnPostsStore } from '@/state/crowdStore';
import { showDialog } from '@/state/dialogStore';
import { useEnergyStore } from '@/state/energyStore';
import { useSavedFeedStore } from '@/state/savedFeedStore';
import { useSettingsStore } from '@/state/settingsStore';
import { useUsernameStore } from '@/state/usernameStore';
import { useTabBarSpace } from '@/navigation/useTabBarSpace';
import { strings } from '@/strings';
import { MIN_TOUCH_TARGET, makeStyles, motion, radii, spacing, useTheme } from '@/theme';
import { blockedBySuspension, refreshModeration } from '@/state/moderationStore';

const ICON_SIZE = spacing.md;
const EMPTY_ICON = spacing.xl;
const DOT = spacing.sm + spacing.xs / 2;
// A 32 dp Flag button with a 48 dp touch target, so the top row stays low
const FLAG_SIZE = spacing.xl;
const FLAG_HIT_SLOP = (MIN_TOUCH_TARGET - FLAG_SIZE) / 2;
const REFRESH_MS = 30000;
const MS_PER_MIN = 60000;
const STAGGER_MS = 40;
const STAGGER_MAX = 6;

// Crowdsource (restyle, N1, B6): commuter reports from the last hour. With Demo data on, the user's
// own demo reports (RP1) and the made-up feed; with it off, the database feed. Each post is a compact
// card (route, multicab, time, seats, status, the stop it was sent near, the Trusted badge) and, on
// other people's posts, a Flag button: a post the user flagged stays, its flag filled red and marked
// Flagged (2026-11-23), and is hidden for everyone at FEED_FLAG_HIDE_COUNT flags. Opening the tab also
// reads the rider's moderation notices (a flag on their own report, a strike).
// Reloads when a report is sent (the wallet changes), every REFRESH_MS, and on focus.
export default function CrowdsourceScreen() {
  const styles = useStyles();
  const { colors, typography, routeColor } = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const demo = useSettingsStore((state) => state.demoData);
  const { lines, stops } = useRouteData();
  const routeCodes = routeCodesOf(lines);
  const [filter, setFilter] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const crowd = useCrowd();
  const tabBar = useTabBarSpace();
  const wallet = useEnergyStore((state) => state.snapshot);
  const ownName = useUsernameStore((state) => state.username);
  const ownPosts = useOwnPostsStore((state) => state.ids);
  const flagged = useFlaggedStore((state) => state.flagged);
  const [loaded, setLoaded] = useState<{ reports: typeof crowd.reports; posts: readonly FeedPost[] | null } | null>(null);

  useEffect(() => {
    if (focused && !demo) void refreshModeration();
  }, [focused, demo]);

  useEffect(() => {
    if (!focused) return undefined;
    let current = true;
    const load = () => {
      setNowMs(Date.now());
      crowd.reports
        .recent()
        .then((posts) => {
          if (!current) return;
          setLoaded({ reports: crowd.reports, posts });
          // Kept on the phone for when the feed cannot load (live data only)
          if (posts && crowd.reports.source === 'live') useSavedFeedStore.getState().save(posts, Date.now());
        })
        .catch(() => {
          if (current) setLoaded({ reports: crowd.reports, posts: null });
        });
    };
    const first = setTimeout(load, 0);
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      current = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [focused, crowd, wallet]);

  const mine = loaded && loaded.reports === crowd.reports ? loaded.posts : null;
  const stopsOf = (code: string) => stops.filter((stop) => stop.routeCodes?.includes(code)).map((stop) => stop.code);
  const posts = demo ? [...(mine ?? []), ...demoFeed(routeCodes, nowMs, DEMO_SEED, stopsOf)] : (mine ?? []);
  // "Near 8-318 M. Calo St": the stop's name up to its first comma, or its code
  const stopNameOf = (code: string | null) => {
    if (!code) return null;
    const name = stops.find((stop) => stop.code === code)?.name;
    return name ? (name.split(',')[0] ?? name) : code;
  };
  // B8: live data loads over the network; the demo shows the same short placeholder
  // PRD 14: known offline, the live feed does not wait for a request that cannot answer
  const online = useConnectionStore((state) => state.online);
  const liveFeed = !demo && crowd.reports.source === 'live';
  const loadingFeed = useSkeleton(SKELETON_LONG_MS, !(liveFeed && loaded === null && online !== false));
  const failed = liveFeed && (loaded !== null ? mine === null : online === false);
  // A feed that failed while the server cannot be reached is an outage, not a sign-in
  const emptyBody = failed ? (online === true ? strings.crowdsource.signIn : strings.crowdsource.offline) : strings.crowdsource.emptyBody;
  // 2026-11-03: while the live feed cannot load, the last one that did (still inside the hour)
  const savedFeed = useSavedFeedStore();
  const saved = failed && savedFeed.savedMs !== null ? keptPosts(savedFeed.posts, nowMs) : [];
  const savedNote =
    saved.length > 0 && savedFeed.savedMs !== null
      ? (online === false ? strings.crowdsource.savedOffline : strings.crowdsource.savedFailed)(
          strings.crowdsource.savedAge(Math.floor((nowMs - savedFeed.savedMs) / MS_PER_MIN)),
        )
      : null;
  // RL2a: only relays kept off the live map; those on it belong to the live map (broadcast and merged)
  const visible = (saved.length > 0 ? saved : posts).filter((post) => !post.liveMap);
  const shown = filter ? visible.filter((post) => post.routeCode === filter) : visible;
  const colorOf = (code: string) => {
    const line = lines.find((candidate) => candidate.routeCode === code);
    return line ? routeColor(code, line.color) : colors.primary;
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.top}>
        <TopBar />
      </View>
      {/* The feed scrolls under the floating bottom bar and ends above it */}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: tabBar.above }]}>
        <View style={styles.titleRow}>
          <View style={styles.grow}>
            <Text style={typography.headlineMd} accessibilityRole="header">
              {strings.crowdsource.title}
            </Text>
            <Text style={typography.bodySm}>{strings.crowdsource.body}</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <Chip label={strings.crowdsource.all} selected={filter === null} onPress={() => setFilter(null)} />
          {routeCodes.map((code) => (
            <Chip key={code} label={code} selected={filter === code} onPress={() => setFilter(code)} />
          ))}
        </ScrollView>
        {savedNote ? (
          <View style={styles.savedNote} accessibilityLiveRegion="polite">
            <Clock color={colors.textSecondary} size={ICON_SIZE} />
            <Text style={[typography.bodySm, styles.grow]}>{savedNote}</Text>
          </View>
        ) : null}
        {/* Placeholders until the first answer, and at least SKELETON_LONG_MS on the first visit (B8) */}
        {loadingFeed ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : shown.length === 0 ? (
          <Card style={styles.empty}>
            <MessagesSquare color={colors.textTertiary} size={EMPTY_ICON} />
            <Text style={typography.labelLg}>{strings.crowdsource.empty}</Text>
            <Text style={[typography.bodySm, styles.center]}>{emptyBody}</Text>
          </Card>
        ) : (
          shown.map((post, index) => (
            // Posts fade up in a short stagger; one hidden by flags fades out and the rest close the gap
            <Animated.View
              key={post.id}
              entering={FadeInDown.duration(motion.cardMs).delay(Math.min(index, STAGGER_MAX) * STAGGER_MS)}
              exiting={FadeOut.duration(motion.cardMs)}
              layout={LinearTransition.duration(motion.cardMs)}
            >
              <PostCard
                post={post}
                nowMs={nowMs}
                color={colorOf(post.routeCode)}
                stopName={stopNameOf(post.stopCode)}
                mine={ownPosts.has(post.id) || (ownName !== null && post.username === ownName)}
                flagged={post.id in flagged}
              />
            </Animated.View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

// Asks first, then flags; the post stays, marked Flagged, when the flag is accepted
function confirmFlag(post: FeedPost) {
  if (!post.demo && blockedBySuspension()) return;
  showDialog({
    tone: 'warning',
    icon: Flag,
    title: strings.crowdsource.flagTitle,
    body: `${strings.crowdsource.flagBody(FEED_FLAG_HIDE_COUNT)} ${strings.crowdsource.flagWhy}`,
    // MOD1b: the flag says what is wrong
    actions: [
      ...FLAG_TAGS.map((tag) => ({
        label: strings.crowdsource.flagTags[tag],
        variant: 'danger' as const,
        onPress: () => {
          void flagPost(post.id, post.demo, tag).then((result) => {
            if (result.ok) showDialog({ tone: 'success', title: strings.crowdsource.flaggedTitle, body: strings.crowdsource.flaggedBody });
            else if (result.reason === 'sign_in') promptSignIn();
            else {
              const message = result.message ?? '';
              // A saved post flagged offline: a plain note, never the network error
              const body = isNetworkFailure(message)
                ? strings.crowdsource.flagOffline
                : message.includes('flag_too_new') ? strings.crowdsource.flagTooNew : message.includes('flag_limit') ? strings.crowdsource.flagLimit : result.message ?? strings.crowdsource.flagFailedBody;
              showDialog({ tone: 'danger', title: strings.crowdsource.flagFailedTitle, body });
            }
          });
        },
      })),
      { label: strings.crowdsource.flagCancel, variant: 'secondary' },
    ],
  });
}

function PostCard({ post, nowMs, color, stopName, mine, flagged }: { post: FeedPost; nowMs: number; color: string; stopName: string | null; mine: boolean; flagged: boolean }) {
  const styles = useStyles();
  const { colors, typography, mapPaint } = useTheme();
  const ago = strings.crowdsource.ago(Math.floor((nowMs - post.postedMs) / MS_PER_MIN));
  const tierColor = post.seatTier
    ? { green: mapPaint.occupancyGreen, yellow: mapPaint.occupancyYellow, amber: mapPaint.occupancyAmber, red: mapPaint.occupancyRed }[post.seatTier]
    : null;
  const status = [post.seatTier ? strings.crowdsource.seats[post.seatTier] : null, post.phrase ? strings.crowdsource.phrases[post.phrase] : null]
    // "Full" as both the seats and the phrase is said once
    .filter((part, index, parts): part is string => part !== null && parts.indexOf(part) === index)
    .join(' · ');
  return (
    // B6: compact: route, multicab, time, then seats and status, then the stop it was sent near
    <Card style={styles.post}>
      {/* What the multicab is on the left (wraps on a narrow screen), when and Flag on the right */}
      <View style={styles.head}>
        <View style={styles.identity}>
          <LineBadge code={post.routeCode} color={color} />
          <Text style={[typography.labelLg, styles.shrink]} numberOfLines={1}>
            {post.vehicleId ? vehicleLabelOf(post.vehicleId) : strings.crowdsource.noVehicle}
          </Text>
          {post.trusted ? (
            <View style={styles.trusted} accessible accessibilityLabel={strings.crowdsource.trustedLabel}>
              <ShieldCheck color={colors.success} size={ICON_SIZE} />
              <Text style={[typography.labelMd, styles.trustedText]}>{strings.crowdsource.trusted}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.when}>
          <Clock color={colors.textSecondary} size={ICON_SIZE} />
          <Text style={typography.bodySm}>{ago}</Text>
          {mine ? (
            <StatusPill label={strings.crowdsource.you} tone="neutral" />
          ) : flagged ? (
            // Already flagged from this phone: a filled red flag, not pressable again
            <View style={styles.flagged} accessible accessibilityLabel={strings.crowdsource.flaggedMarkLabel}>
              <Flag color={colors.danger} fill={colors.danger} size={ICON_SIZE} />
              <Text style={[typography.labelMd, styles.flaggedText]}>{strings.crowdsource.flaggedMark}</Text>
            </View>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.flag, pressed && styles.flagPressed]}
              hitSlop={FLAG_HIT_SLOP}
              onPress={() => confirmFlag(post)}
              accessibilityRole="button"
              accessibilityLabel={strings.crowdsource.flagLabel(post.username)}
            >
              <Flag color={colors.textSecondary} size={ICON_SIZE} />
            </Pressable>
          )}
        </View>
      </View>
      <View style={styles.row}>
        {tierColor ? <View style={[styles.dot, { backgroundColor: tierColor }]} /> : null}
        <Text style={[typography.bodyMd, styles.grow]} numberOfLines={1}>
          {status}
        </Text>
      </View>
      {stopName ? (
        <View style={styles.row}>
          <MapPin color={colors.textSecondary} size={ICON_SIZE} />
          <Text style={[typography.bodySm, styles.grow]} numberOfLines={1}>
            {strings.crowdsource.near(stopName)}
          </Text>
        </View>
      ) : null}
      {/* V1a: the multicab moved along its route with the rider */}
      {post.verified ? (
        <View style={styles.row} accessible accessibilityLabel={strings.crowdsource.verifiedLabel}>
          <BadgeCheck color={colors.success} size={ICON_SIZE} />
          <Text style={[typography.labelMd, styles.trustedText]}>{strings.crowdsource.verified}</Text>
        </View>
      ) : null}
      {/* The relay ended; the report stays until the feed's lifetime */}
      {post.ended ? (
        <View style={styles.row} accessible accessibilityLabel={strings.crowdsource.endedLabel}>
          <LogOut color={colors.textSecondary} size={ICON_SIZE} />
          <Text style={[typography.bodySm, styles.grow]} numberOfLines={1}>
            {strings.crowdsource.ended}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  top: {
    paddingHorizontal: spacing.md,
  },
  content: {
    padding: spacing.md,
    gap: spacing.sm + spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  grow: {
    flex: 1,
  },
  filters: {
    gap: spacing.sm,
  },
  // The line above a saved feed: offline, or the load failed
  savedNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  center: {
    textAlign: 'center',
  },
  // B6: the card's own padding (spacing.md), a little more room between its rows
  post: {
    gap: spacing.sm + spacing.xs,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  identity: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  when: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  shrink: {
    flexShrink: 1,
  },
  trusted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: radii.pill,
    backgroundColor: colors.successContainer,
  },
  trustedText: {
    color: colors.success,
  },
  flag: {
    width: FLAG_SIZE,
    height: FLAG_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  flagged: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  flaggedText: {
    color: colors.danger,
  },
  flagPressed: {
    backgroundColor: colors.surface,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radii.pill,
  },
}));

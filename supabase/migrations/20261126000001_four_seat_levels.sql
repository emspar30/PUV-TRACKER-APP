-- Four seat levels (owner, 2026-11-26). A multicab seats 17 with the front seat counted, in four
-- levels of seats taken: green "Many seats" 0 to 4, yellow "Some seats" 5 to 8, amber "Few seats"
-- 9 to 12, red "Full" 13 to 17. A Crowdsource post may now say yellow. Posts already up keep their
-- level (they lapse within the feed's lifetime). Telemetry carries seats taken as a number, already
-- checked against the capacity by the ingest function (serverConfig.ts VEHICLE_CAPACITY_SEATS).
-- No table, row or column is removed.

alter table public.feed_posts drop constraint feed_posts_seat_tier_check;
alter table public.feed_posts add constraint feed_posts_seat_tier_check
  check (seat_tier in ('green', 'yellow', 'amber', 'red'));

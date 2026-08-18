import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "purge expired sessions",
  { hourUTC: 18, minuteUTC: 0 }, // 02:00 in Zamboanga (UTC+8)
  internal.auth.purgeExpiredSessions,
);

crons.daily(
  "trim tracking history",
  { hourUTC: 18, minuteUTC: 10 },
  internal.maintenance.trimPings,
);

export default crons;

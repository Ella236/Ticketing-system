import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("check monitoring deadlines", { minutes: 1 }, internal.monitoring.sweep);
crons.interval("check ticket deadlines", { minutes: 5 }, internal.jobs.sla);
crons.interval("check deployment deadlines", { minutes: 5 }, internal.operations.stuck);
crons.hourly("roll up metrics", { minuteUTC: 5 }, internal.monitoring.rollup);
crons.daily("prune monitoring data", { hourUTC: 3, minuteUTC: 0 }, internal.monitoring.prune);
export default crons;

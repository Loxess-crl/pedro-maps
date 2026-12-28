import type { Schedule } from "@/interfaces/schedule.interface";
import type { Trip } from "@/services/wsService";

function inWindow(schedule: Schedule, now: Date) {
  const time = now.toTimeString().slice(0, 8);
  const start = schedule.t_start?.slice(0, 8) || "08:00";
  const end = schedule.t_end?.slice(0, 8) || "20:00";
  return start <= time && time <= (end.length === 5 ? end + ":59" : end);
}

export function isWithinAnyWindow(schedules?: Schedule[] | null, now = new Date()) {
  return schedules?.some((s) => inWindow(s, now)) ?? false;
}

export function assignedRoute(
  schedules: Schedule[] | null,
  bus: { id: string | number; trip?: Trip | null; receivedAt: number }
) {
  if (bus.trip?.status === "off_schedule") return null;
  const name = bus.trip?.route?.trim();
  const matches =
    schedules?.filter(
      (s) =>
        String(s.transport_unit_id) === String(bus.id) &&
        inWindow(s, new Date(bus.receivedAt)) &&
        (!name || s.route?.name?.trim() === name)
    ) ?? [];
  const schedule =
    matches.length && matches.every((s) => s.route_id === matches[0].route_id) ? matches[0] : null;
  const routeName = name || schedule?.route?.name;
  return routeName ? { id: schedule?.route_id, name: routeName } : null;
}

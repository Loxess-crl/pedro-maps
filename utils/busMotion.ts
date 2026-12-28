import type { Coordinate, RouteLine } from "@/utils/route";
import type { Trip } from "@/services/wsService";

type Report = Coordinate & {
  receivedAt: number;
  observedAt: number | null;
  speed?: number | null;
  trip?: Trip | null;
};

export type Bus = Report & {
  id: string;
  isLive: boolean;
  history: Coordinate[];
  interval: number;
  reset: boolean;
  suspect?: Report;
};

const MAX_GAP = 12_000;
const MAX_METRES_PER_SECOND = 40;
const point = ({ latitude, longitude }: Coordinate) => ({ latitude, longitude });

export function metres(a: Coordinate, b: Coordinate) {
  const x = (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  return 111195 * Math.hypot(x, a.latitude - b.latitude);
}

function elapsed(a: Report, b: Report) {
  return a.observedAt != null && b.observedAt != null
    ? b.observedAt - a.observedAt
    : b.receivedAt - a.receivedAt;
}

function plausible(a: Report, b: Report) {
  const seconds = elapsed(a, b) / 1000;
  return seconds > 0 && metres(a, b) <= 25 + seconds * MAX_METRES_PER_SECOND;
}

// Keep transport timestamps separate from the phone clock. Duplicate packets
// and a single implausible fix must not extend the lifetime of the last fix.
export function updateBus(id: string, last: Bus | undefined, report: Report): Bus {
  const initial: Bus = { ...report, id, history: [], interval: 5000, isLive: true, reset: true };
  if (!last) return initial;
  const dt = elapsed(last, report);
  if (dt <= 0 || (last.suspect && elapsed(last.suspect, report) <= 0)) return last;
  const gap = report.receivedAt - last.receivedAt;
  if (!last.isLive || gap > MAX_GAP || dt > MAX_GAP) return initial;

  if (!plausible(last, report)) {
    // Two consistent fixes at the new location confirm a discontinuity.
    if (last.suspect && plausible(last.suspect, report)) return initial;
    return { ...last, suspect: report };
  }
  const stopped = report.trip?.status === "stopped" || report.speed === 0;
  // Always measure from the held position so a slow departure accumulates.
  const hold = metres(last, report) < (stopped ? 12 : 4);
  const sameTrip =
    last.trip?.route === report.trip?.route &&
    last.trip?.status !== "off_route" &&
    last.trip?.status !== "off_schedule";
  const interval =
    dt > 7500 ? last.interval : last.history.length ? 0.7 * last.interval + 0.3 * dt : dt;
  return {
    ...initial,
    ...(hold ? point(last) : {}),
    reset: false,
    interval,
    history: sameTrip ? [...last.history.slice(-23), point(last)] : [],
  };
}

export type Motion = {
  path: Coordinate[];
  offsets: number[];
  length: number;
  duration: number;
  startRate: number;
  snapped: boolean;
  onRoute: boolean;
};

// Build just the short part between the displayed position and the new fix.
// Never project a bus onto a distant street, even if its schedule is active.
export function planMotion(
  from: Coordinate,
  bus: Bus,
  line?: RouteLine | null,
  wasSnapped = false,
  along?: number
): Motion {
  const canSnap =
    line?.length && bus.trip?.status !== "off_route" && bus.trip?.status !== "off_schedule";
  const end = canSnap ? line.project(bus, along)[0] : null;
  const snapped = !!end && end.gap <= (wasSnapped ? 32 : 18);
  const target = snapped ? end.point : point(bus);
  const direct = metres(from, target);
  const path = [point(from)];
  let onRoute = false;
  if (line && snapped && !bus.reset) {
    const start = line.project(from, end.along)[0];
    const arc = Math.abs(end.along - start.along);
    // At crossings or parallel streets, a close GPS pair may be kilometres
    // apart along the line. Never take the bus on a fictitious detour.
    if (start.gap < 20 && arc <= direct * 2.5 + 15 && arc < 300) {
      if (start.gap > 1) path.push(start.point);
      if (end.index > start.index) path.push(...line.path.slice(start.index, end.index));
      if (start.index > end.index) path.push(...line.path.slice(end.index, start.index).reverse());
      onRoute = start.gap < 2;
    }
  }
  path.push(target);
  const offsets = [0];
  for (let i = 1; i < path.length; i++) offsets.push(offsets[i - 1] + metres(path[i - 1], path[i]));
  const length = offsets[offsets.length - 1];
  const braking = bus.trip?.status === "stopped" || bus.speed === 0;
  // The usual next report arrives during the final, gently decelerating
  // part of the motion. Without another fix the marker stops at the target.
  const cadence = Math.max(350, Math.min(5700, bus.interval * 1.08));
  const duration =
    bus.reset || direct > 300 || length < 0.25
      ? 0
      : Math.min(cadence, braking ? 3000 : 5700, 480 + length * 180);
  return { path, offsets, length, duration, snapped, onRoute, startRate: 0 };
}

// Carry the previous ground speed into a new leg, unless the bus has
// stopped or changed direction. Reframing or a duplicate target must
// never restart a full interval of travel.
export function continueMotion(
  next: Motion,
  previous: Motion,
  elapsedMs: number,
  sameReport: boolean
): Motion {
  if (!next.duration) return next;
  const timeLeft = Math.max(0, previous.duration - elapsedMs);
  const sameTarget =
    metres(previous.path[previous.path.length - 1], next.path[next.path.length - 1]) < 0.25;
  const duration = sameReport
    ? Math.min(next.duration, Math.max(timeLeft, 600))
    : sameTarget
      ? Math.min(next.duration, timeLeft)
      : next.duration;
  if (!timeLeft || !duration) return { ...next, duration };
  const a = sampleMotion(previous, elapsedMs).position;
  const b = sampleMotion(previous, Math.max(0, elapsedMs - 80)).position;
  const first = next.path.find((p) => metres(p, next.path[0]) > 0.1);
  const forward =
    first &&
    (a.latitude - b.latitude) * (first.latitude - next.path[0].latitude) +
      (a.longitude - b.longitude) * (first.longitude - next.path[0].longitude) >
      0;
  const startRate = forward ? Math.min(1.3, (metres(a, b) * duration) / (80 * next.length)) : 0;
  return { ...next, duration, startRate };
}

// A nearly constant ground speed through bends, with short quadratic ramps.
// Interpolate by distance, not the number of vertices in the route.
export function sampleMotion(motion: Motion, elapsedMs: number) {
  const { path, offsets, length, duration, startRate } = motion;
  if (!duration || elapsedMs >= duration)
    return { position: path[path.length - 1], index: path.length };
  const t = Math.max(0, elapsedMs / duration);
  const ramp = 0.12;
  // The area under this velocity curve is exactly one, even when the
  // next report interrupts the preceding animation at full speed.
  const cruise = (1 - (startRate * ramp) / 2) / (1 - ramp);
  const fraction =
    t < ramp
      ? startRate * t + ((cruise - startRate) * t * t) / (2 * ramp)
      : t > 1 - ramp
        ? 1 - (cruise * (1 - t) ** 2) / (2 * ramp)
        : cruise * (t - ramp / 2) + (startRate * ramp) / 2;
  const distance = length * fraction;
  let index = 1;
  while (index < path.length - 1 && offsets[index] <= distance) index++;
  const a = path[index - 1],
    b = path[index];
  const f = (distance - offsets[index - 1]) / (offsets[index] - offsets[index - 1] || 1);
  return {
    position: {
      latitude: a.latitude + (b.latitude - a.latitude) * f,
      longitude: a.longitude + (b.longitude - a.longitude) * f,
    },
    index,
  };
}

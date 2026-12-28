import type { BusStopPoint, Point } from "@/interfaces/schedule.interface";
import type { Trip } from "@/services/wsService";

export type Coordinate = { latitude: number; longitude: number };
type Position = Coordinate | Point;
type Direction = -1 | 0 | 1;
const METRES = (6371000 * Math.PI) / 180;

export function coordinate(point?: Position | null): Coordinate | null {
  if (!point || !String(point.latitude ?? "").trim() || !String(point.longitude ?? "").trim())
    return null;
  const latitude = Number(point.latitude);
  const longitude = Number(point.longitude);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

export function buildRoute(points: Position[] = [], stops: BusStopPoint[] = []) {
  // Route points in the catalog have ids, the detail endpoint returns them in order.
  const ordered = points.every((p) => p && "id" in p && p.id != null)
    ? [...(points as Point[])].sort((a, b) => a.id! - b.id!)
    : points;
  const path: Coordinate[] = [];
  const offsets: number[] = [];
  let length = 0;
  let horizontal = METRES;
  function distance(a: Coordinate, b: Coordinate) {
    return Math.hypot((a.longitude - b.longitude) * horizontal, (a.latitude - b.latitude) * METRES);
  }

  for (const point of ordered) {
    const next = coordinate(point);
    if (!next) continue;
    const last = path[path.length - 1];
    if (!last) horizontal = METRES * Math.cos((next.latitude * Math.PI) / 180);
    else {
      const step = distance(last, next);
      if (step < 0.01) continue;
      length += step;
    }
    path.push(next);
    offsets.push(length);
  }

  // Project onto segments, not vertices. A street can be traversed twice.
  function project(p: Coordinate, previous?: number) {
    const hits = [];
    let closest = Infinity;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const dx = b.longitude - a.longitude,
        dy = b.latitude - a.latitude;
      const size = offsets[i] - offsets[i - 1];
      const dot =
        dx * (p.longitude - a.longitude) * horizontal ** 2 +
        dy * (p.latitude - a.latitude) * METRES ** 2;
      const t = Math.min(1, Math.max(0, dot / (size * size)));
      const point = { latitude: a.latitude + dy * t, longitude: a.longitude + dx * t };
      const gap = distance(point, p);
      closest = Math.min(gap, closest);
      hits.push({ index: i, point, gap, along: offsets[i - 1] + size * t });
    }
    // As in the tracker, keep the nearest point of each pass within 25 m.
    const passes: typeof hits = [];
    let inPass = false;
    for (const hit of hits) {
      if (hit.gap > closest + 25) {
        inPass = false;
        continue;
      }
      if (!inPass) passes.push(hit);
      else if (hit.gap < passes[passes.length - 1].gap) passes[passes.length - 1] = hit;
      inPass = true;
    }
    if (previous != null)
      passes.sort((a, b) => Math.abs(a.along - previous) - Math.abs(b.along - previous));
    return passes;
  }

  const stations = stops
    .flatMap((stop) => {
      const point = coordinate(stop);
      return point
        ? [{ id: stop.id, name: stop.name, point, passes: project(point).map((p) => p.along) }]
        : [];
    })
    .sort((a, b) => a.passes[0] - b.passes[0]);

  const loop = length > 100 && distance(path[0], path[path.length - 1]) < 40;
  const terminal = (p: Coordinate) =>
    stations
      .filter((s) => distance(s.point, p) <= Math.min(120, length / 3))
      .sort((a, b) => distance(a.point, p) - distance(b.point, p))[0];

  return {
    path,
    stations,
    length,
    project,
    loop,
    start: length ? terminal(path[0]) : undefined,
    end: length ? terminal(path[path.length - 1]) : undefined,
  };
}

export type RouteLine = ReturnType<typeof buildRoute>;

export function getJourney(
  line: RouteLine,
  bus: Coordinate,
  trip: Trip | null | undefined,
  live: boolean,
  history: Coordinate[] = []
) {
  const { path, length, stations, project } = line;
  let direction: Direction = 0;
  let remaining: Coordinate[] = [];
  let metresLeft: number | undefined;
  let along: number | undefined;
  let away = false;
  const active = live && trip?.status !== "off_route" && trip?.status !== "off_schedule";
  const arrivals = active ? trip?.arrivals : null;
  if (length && active) {
    let anchor: number | undefined;
    let passes: ReturnType<typeof project> = [];
    for (const position of [...history, bus]) {
      passes = project(position, anchor);
      const hit = passes[0];
      if (hit.gap > 500) continue;
      if (anchor == null) anchor = hit.along;
      const delta = hit.along - anchor;
      if (Math.abs(delta) > length / 2) {
        anchor = hit.along;
        if (!line.loop) direction = 0;
      } else if (Math.abs(delta) >= (direction && Math.sign(delta) !== direction ? 60 : 30)) {
        direction = delta > 0 ? 1 : -1;
        anchor = hit.along;
      }
    }
    let hit = passes[0];
    // The server gives distances to upcoming stops in travel order. Match
    // those first, including when opening the app halfway through a trip.
    const ahead = arrivals?.find(
      (a) => a.distance_m > 30 && stations.some((s) => s.id === a.stop_id)
    );
    if (ahead) {
      const stop = stations.find((s) => s.id === ahead.stop_id)!;
      const matches = passes
        .flatMap((pass) =>
          stop.passes.map((along) => ({
            pass,
            delta: along - pass.along,
            error: Math.abs(Math.abs(along - pass.along) - ahead.distance_m),
          }))
        )
        .filter((m) => m.error < 35 && Math.abs(m.delta) > 15)
        .sort((a, b) => a.error - b.error);
      if (matches.length) {
        hit = matches[0].pass;
        direction = matches[0].delta > 0 ? 1 : -1;
      }
    }
    // A lone arrival at the final stop is still useful when there is no motion.
    if (
      !direction &&
      stations.length > 1 &&
      arrivals?.length === 1 &&
      arrivals[0].eta_s === 0 &&
      !line.loop
    ) {
      if (arrivals[0].stop_id === line.end?.id) direction = 1;
      else if (arrivals[0].stop_id === line.start?.id) direction = -1;
    }
    along = hit.along;
    away = hit.gap > 50;
    if (away) direction = 0;
    if (direction) {
      remaining =
        direction === 1
          ? [hit.point, ...path.slice(hit.index)]
          : [hit.point, ...path.slice(0, hit.index).reverse()];
      metresLeft = direction === 1 ? length - hit.along : hit.along;
    }
  }
  const reversed = direction === -1;
  const endpoints = trip?.route?.trim().split(/\s+[-–—→↔]\s+/);
  const named = endpoints?.length === 2 && !/^ruta\s*\d/i.test(endpoints[0]);
  const origin = line.start?.name || (named ? endpoints[0] : "Punto A");
  const destination = line.end?.name || (named ? endpoints[1] : "Punto B");
  return {
    direction,
    along,
    away,
    remaining,
    metresLeft,
    from: reversed ? destination : origin,
    to: reversed ? origin : destination,
    stops: reversed ? [...stations].reverse() : stations,
    arrivals,
    next: arrivals?.[0],
  };
}

export type Journey = ReturnType<typeof getJourney>;

export function formatDistance(metres: number) {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

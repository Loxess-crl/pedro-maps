// node --experimental-strip-types --test tests/route.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildRoute, coordinate, getJourney } from "../utils/route.ts";
import { assignedRoute, isWithinAnyWindow } from "../utils/schedule.ts";

const point = (m, north = 0) => ({ latitude: north / 111195, longitude: m / 111195 });
const stop = (id, name, m) => ({ id, name, ...point(m) });
const line = buildRoute(
  [point(0), point(1000), point(3000)],
  [stop(3, "Campus", 3000), stop(1, "Mercado", 0), stop(2, "Plaza", 1200)]
);
const trip = { route: "Universidad", status: "on_route", arrivals: null };
const arrival = (stop_id, distance_m) => ({ stop_id, distance_m, eta_s: distance_m / 5 });

test("valida coordenadas, ordena el catálogo y omite duplicados", () => {
  assert.equal(coordinate({ latitude: "", longitude: "0" }), null);
  assert.equal(coordinate({ latitude: "NaN", longitude: "1" }), null);
  assert.equal(coordinate(point(1, 12000000)), null);
  assert.deepEqual(coordinate({ latitude: "-6.7", longitude: "-79" }), {
    latitude: -6.7,
    longitude: -79,
  });
  const result = buildRoute([
    { ...point(20), id: 3 },
    { ...point(0), id: 1 },
    { ...point(0), id: 2 },
  ]);
  assert.deepEqual(result.path, [point(0), point(20)]);
  assert.equal(getJourney(buildRoute([]), point(0), trip, true).direction, 0);
});

test("usa la distancia de llegada aunque el GPS esté a un lado de la calle", () => {
  const j = getJourney(line, point(800, 45), { ...trip, arrivals: [arrival(2, 400)] }, true);
  assert.equal(j.direction, 1);
  assert.equal(j.next.stop_id, 2);
  assert.equal(j.remaining[0].latitude, 0);
  assert.equal(Math.round(j.metresLeft), 2200);
  assert.equal(j.from, "Mercado");
  assert.equal(j.to, "Campus");
});

test("invierte el tramo pendiente, los extremos y los paraderos al regresar", () => {
  const j = getJourney(
    line,
    point(1200),
    { ...trip, arrivals: [arrival(2, 0), arrival(1, 1200)] },
    true
  );
  assert.equal(j.direction, -1);
  assert.equal(j.remaining.at(-1).longitude, 0);
  assert.equal(Math.round(j.metresLeft), 1200);
  assert.equal(j.from, "Campus");
  assert.equal(j.to, "Mercado");
  assert.deepEqual(
    j.stops.map((s) => s.id),
    [3, 2, 1]
  );
  assert.deepEqual(
    line.stations.map((s) => s.id),
    [1, 2, 3]
  );
});

test("detecta movimiento sin paraderos y tolera el ruido al detenerse", () => {
  const noStops = buildRoute(line.path);
  const motion = (...metres) =>
    getJourney(
      noStops,
      point(metres.at(-1)),
      trip,
      true,
      metres.slice(0, -1).map((m) => point(m))
    );
  assert.equal(motion(1000, 1015, 1008).direction, 0);
  assert.equal(motion(1000, 1050, 1015).direction, 1);
  assert.equal(motion(1000, 1050, 980).direction, -1);
  assert.equal(motion(2700, 20).direction, 0);
});

test("sin señal, fuera de ruta u horario no muestra llegada ni sentido", () => {
  for (const [status, live] of [
    ["on_route", false],
    ["off_route", true],
    ["off_schedule", true],
  ]) {
    const j = getJourney(line, point(800), { ...trip, status, arrivals: [arrival(2, 400)] }, live, [
      point(500),
    ]);
    assert.equal(j.direction, 0);
    assert.equal(j.next, undefined);
    assert.equal(j.remaining.length, 0);
  }
});

test("en un circuito conserva el paso más cercano al historial", () => {
  const loop = buildRoute([point(0), point(1000), point(1000, 1000), point(0, 1000), point(0)]);
  assert.ok(loop.loop);
  const j = getJourney(loop, point(0), trip, true, [point(0, 300), point(0, 100)]);
  assert.equal(Math.round(j.metresLeft), 0);
});

test("asocia la ruta por unidad y horario sin sustituir el viaje transmitido", () => {
  const at = new Date(2026, 11, 27, 8, 0, 0);
  const s = {
    transport_unit_id: 1,
    route_id: 4,
    route: { name: "Universidad" },
    t_start: "08:00:00",
    t_end: "09:00:00",
  };
  const bus = { id: "1", receivedAt: +at, trip };
  assert.ok(isWithinAnyWindow([s], at));
  assert.equal(assignedRoute([s], bus).id, 4);
  assert.equal(assignedRoute([s], { ...bus, id: "2" }).id, undefined);
  assert.equal(assignedRoute([s], { ...bus, trip: { ...trip, route: "Nueva" } }).name, "Nueva");
  assert.equal(assignedRoute([s], { ...bus, trip: { ...trip, status: "off_schedule" } }), null);
  assert.equal(assignedRoute([s, { ...s, route_id: 7 }], bus).id, undefined);
  assert.equal(assignedRoute([s], { ...bus, receivedAt: +at + 3601000, trip: null }), null);
});

test("identifica los extremos por nombre si no hay paraderos en las cabeceras", () => {
  const withoutStops = buildRoute(line.path);
  const j = getJourney(withoutStops, point(900), { ...trip, route: "Centro - Campus" }, true, [
    point(1000),
  ]);
  assert.equal(j.from, "Campus");
  assert.equal(j.to, "Centro");
  const unknown = getJourney(withoutStops, point(900), trip, true);
  assert.equal(unknown.direction, 0);
  assert.equal(unknown.from, "Punto A");
  assert.equal(unknown.to, "Punto B");
});

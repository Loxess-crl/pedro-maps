// node --experimental-strip-types --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildRoute, getJourney } from "../utils/route.ts";
import { continueMotion, updateBus, planMotion, sampleMotion, metres } from "../utils/busMotion.ts";

const p = (x, y = 0) => ({ latitude: y / 111195, longitude: x / 111195 });
const line = buildRoute([p(0), p(100), p(100, 150)]);
const trip = { route: "Centro - Campus", status: "on_route", arrivals: null };
function report(last, time, location, extra = {}) {
  return updateBus("1", last, {
    ...location,
    receivedAt: time + 3000,
    observedAt: time,
    trip,
    ...extra,
  });
}
const start = report(undefined, 0, p(50));
const afterTurn = report(start, 5000, p(100, 50));
const sample = (motion, t) => sampleMotion(motion, motion.duration * t).position;

test("recorre una esquina sin cortar la curva ni extrapolar después del último reporte", () => {
  const motion = planMotion(start, afterTurn, line);
  assert.ok(motion.duration >= 4500 && motion.duration <= 5700);
  assert.ok(motion.onRoute);
  assert.ok(metres(sample(motion, 0.5), p(100)) < 0.1);
  for (let i = 0; i <= 100; i++) {
    const point = sample(motion, i / 100);
    assert.ok(line.project(point)[0].gap < 0.01);
  }
  assert.ok(metres(sample(motion, 100), afterTurn) < 0.01);
  assert.ok(metres(sample(motion, 0.99), sample(motion, 1)) < 0.1);
});

test("también sigue la geometría en el trayecto inverso", () => {
  const reverse = report(afterTurn, 10000, p(50));
  const motion = planMotion(afterTurn, reverse, line);
  assert.ok(metres(sample(motion, 0.5), p(100)) < 0.1);
  assert.ok(metres(sample(motion, 1), p(50)) < 0.1);
});

test("un reporte temprano continúa desde el píxel visible y no desde la meta anterior", () => {
  const showing = sample(planMotion(start, afterTurn, line), 0.33);
  const next = report(afterTurn, 7000, p(100, 75));
  const motion = planMotion(showing, next, line);
  assert.ok(metres(sample(motion, 0), showing) < 0.01);
  assert.ok(metres(sample(motion, 1), next) < 0.01);
});

test("filtra el ruido estando detenido y permite salir lentamente", () => {
  const stopped = report(start, 5000, p(56), { speed: 0 });
  const again = report(stopped, 10000, p(43), { trip: { ...trip, status: "stopped" } });
  assert.equal(planMotion(start, again, line).duration, 0);
  assert.equal(again.receivedAt, 13000);
  const slow = report(again, 15000, p(53));
  const moving = report(slow, 20000, p(56));
  assert.ok(metres(start, slow) < 0.01);
  assert.ok(metres(start, moving) > 5);
});

test("un falso salto o un mensaje antiguo no mueve el bus ni renueva su señal", () => {
  const duplicate = report(afterTurn, 5000, p(20), { receivedAt: 10000 });
  assert.equal(duplicate, afterTurn);
  assert.equal(report(afterTurn, 2000, p(5)), afterTurn);
  const spike = report(afterTurn, 10000, p(1500));
  assert.equal(spike.receivedAt, afterTurn.receivedAt);
  assert.equal(metres(spike, afterTurn), 0);
  const ok = report(spike, 15000, p(100, 85));
  assert.ok(metres(ok, p(100, 85)) < 0.01);
  assert.equal(ok.suspect, undefined);
  const moved = report(spike, 15000, p(1510));
  assert.equal(moved.reset, true);
  assert.equal(planMotion(afterTurn, moved, line).duration, 0);
});

test("si se desvía usa el GPS y vuelve a adherirse solo al acercarse", () => {
  const road = buildRoute([p(0), p(1000)]);
  const near = report(start, 5000, p(100, 14));
  assert.ok(planMotion(start, near, road).snapped);
  const edge = report(near, 10000, p(130, 27));
  assert.ok(planMotion(near, edge, road, true).snapped);
  const outside = report(edge, 15000, p(175, 90));
  const detour = planMotion(edge, outside, road, true);
  assert.ok(!detour.snapped && !detour.onRoute);
  assert.ok(metres(sample(detour, 1), outside) < 0.01);
  const away = getJourney(road, outside, trip, true, outside.history);
  assert.ok(away.away && !away.remaining.length);
  const back = report(outside, 20000, p(205, 25));
  assert.ok(!planMotion(outside, back, road, false).snapped);
  const onLine = report(back, 25000, p(250, 7));
  const rejoin = planMotion(back, onLine, road, false);
  assert.ok(rejoin.snapped);
  assert.ok(metres(sample(rejoin, 1), p(250)) < 0.1);
  assert.ok(
    !planMotion(back, { ...onLine, trip: { ...trip, status: "off_route" } }, road, true).snapped
  );
});

test("sin ruta interpola GPS y después de una interrupción no simula el tramo perdido", () => {
  assert.ok(metres(sample(planMotion(start, afterTurn), 0.5), p(75, 25)) < 0.1);
  const resumed = report(afterTurn, 30000, p(0));
  assert.equal(planMotion(afterTurn, resumed, line).duration, 0);
  assert.deepEqual(resumed.history, []);
});

test("un reporte normal conserva la velocidad en vez de frenar en cada punto", () => {
  const road = buildRoute([p(0), p(1000)]);
  const second = report(start, 5000, p(110));
  const firstLeg = planMotion(start, second, road);
  const visible = sampleMotion(firstLeg, 5000).position;
  const third = report(second, 10000, p(170));
  const next = continueMotion(planMotion(visible, third, road), firstLeg, 5000, false);
  const incoming = metres(visible, sampleMotion(firstLeg, 4920).position);
  const outgoing = metres(visible, sampleMotion(next, 80).position);
  assert.ok(Math.abs(incoming - outgoing) < 0.1);
  const resumed = continueMotion(planMotion(visible, second, road), firstLeg, 5000, true);
  assert.ok(resumed.duration <= 600);
  const reverse = continueMotion(
    planMotion(visible, report(second, 10000, p(50)), road),
    firstLeg,
    5000,
    false
  );
  assert.equal(reverse.startRate, 0);

  for (let i = 0; i <= 100; i++) {
    const pos = sample(next, i / 100);
    assert.ok(pos.longitude >= visible.longitude && pos.longitude <= p(170).longitude + 1e-10);
  }
});

test("un desvío entre calles paralelas no recorre una vuelta ficticia", () => {
  const streets = buildRoute([p(0), p(1000), p(1000, 65), p(0, 65)]);
  const changed = report(start, 5000, p(50, 65));
  const motion = planMotion(start, changed, streets);
  assert.ok(motion.length < 70 && !motion.onRoute);
});

test("la posición detenida se asienta una vez sin prolongar la animación", () => {
  const firstLeg = planMotion(start, afterTurn, line);
  const visible = sampleMotion(firstLeg, 5000).position;
  const next = report(afterTurn, 10000, p(104, 53), { speed: 0 });
  const end = continueMotion(planMotion(visible, next, line), firstLeg, 5000, false);
  assert.ok(end.duration <= firstLeg.duration - 5000);
  assert.ok(metres(sample(end, 10), afterTurn) < 0.1);
});

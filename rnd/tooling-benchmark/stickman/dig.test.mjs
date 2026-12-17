import assert from "node:assert/strict";
import test from "node:test";
import { Line3, Vector3 } from "three";
import { solve, ARM, ANKLE_HEIGHT } from "./rig.ts";
import { digCycle, digFrames, digSoil, digStudy, pickup, release, scoopSeconds, view } from "./dig.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);

test("both grips stay on the shaft and both feet stay planted throughout the dig", () => {
  for (const lead of [-1, 1]) for (const effort of [0, 1]) {
    for (let i = 0; i <= 600; i++) {
      const { pose, tip, rotation } = digCycle(i / 600, { lead, effort });
      const { head, sides } = solve(pose);
      const shaft = new Line3(tip, tip.clone().add(new Vector3(0, 1.14, 0).applyEuler(rotation)));
      const nearest = shaft.closestPointToPoint(head, true, new Vector3());
      assert.ok(nearest.distanceTo(head) > 0.22 + 0.06);
      for (const [j, { arm, leg }] of sides.entries()) {
        const s = j === 0 ? 1 : -1;
        const ankle = new Vector3(0.116 * s, ANKLE_HEIGHT, 0.21 * lead * s);
        close(leg.end.distanceTo(ankle), 0);
        close(shaft.closestPointToPoint(arm.end, true, new Vector3()).distanceTo(arm.end), 0);
        close(arm.end.distanceTo(tip), lead === s ? 0.74 : 1.06);
        assert.ok(arm.end.distanceTo(arm.root) < ARM * 2 - 0.03);
      }
    }
  }
});

test("cut, lift and release have ordered contacts and a repeatable reset", () => {
  const start = digCycle(0);
  const cut = digCycle(pickup);
  const empty = digCycle(release);
  assert.ok(start.tip.y > 0.1 && cut.loaded && !empty.loaded);
  close(cut.tip.y, 0);
  assert.ok(cut.pose.hip.y < start.pose.hip.y);
  const apex = digCycle(0.63);
  assert.ok(empty.tip.y > 0.28 && apex.tip.y > 0.35);
  const speed = (empty.tip.y - digCycle(release - 0.001).tip.y) / (0.001 * scoopSeconds);
  assert.ok(speed > 0.6 && speed < 0.93);
  assert.deepEqual(start, digCycle(1));
  const before = digCycle(1 - 1e-6);
  close(before.tip.distanceTo(start.tip), 0);
  close(before.pose.right.hand.distanceTo(start.pose.right.hand), 0);
  assert.deepEqual(digCycle(0, { effort: 0 }), digCycle(0, { effort: 1 }));
});

test("the second layer stays in place until pickup and every clod lands once", () => {
  const initial = digSoil(0);
  const half = initial.length / 2;
  assert.deepEqual(digSoil(1 + pickup - 0.001).slice(half), initial.slice(half));
  let prior = initial;
  for (let f = 1; f <= digFrames; f++) {
    const soil = digSoil(f / (60 * scoopSeconds));
    assert.equal(soil.length, initial.length);
    for (const [i, clod] of soil.entries()) {
      assert.ok(clod.pos.y >= 0);
      assert.ok(clod.pos.distanceTo(prior[i].pos) < 0.08);
      if (prior[i].landed) assert.deepEqual(clod, prior[i]);
    }
    prior = soil;
  }
  assert.ok(prior.every(clod => clod.landed));
  assert.deepEqual(digSoil(4), prior);
});

test("changing the lead mirrors the soil without advancing the other layer", () => {
  for (const cycles of [0, 0.46, 0.61, 1.55, 2]) {
    const left = digSoil(cycles);
    const right = digSoil(cycles, { lead: -1 });
    for (const [i, clod] of left.entries()) {
      close(clod.pos.x, -right[i].pos.x);
      close(clod.pos.y, right[i].pos.y);
      close(clod.pos.z, right[i].pos.z);
      assert.equal(clod.landed, right[i].landed);
    }
  }
});

test("soil leaves the scoop continuously under gravity and stays inside the phone crop", () => {
  const h = 0.01;
  const at = t => digSoil(release + t / scoopSeconds)[0].pos;
  const a = at(0), b = at(h), c = at(h * 2);
  close((a.y - 2 * b.y + c.y) / (h * h), -9.81);
  assert.ok(a.distanceTo(at(-1e-6)) < 1e-5);
  const check = (p, radius) => {
    const q = p.clone().applyAxisAngle(new Vector3(0, 1, 0), view.yaw)
      .applyAxisAngle(new Vector3(1, 0, 0), view.tilt);
    assert.ok(view.x + (q.x - radius) * view.zoom >= 100);
    assert.ok(view.x + (q.x + radius) * view.zoom <= 880);
    assert.ok(view.y - (q.y + radius) * view.zoom >= 430);
  };
  for (let f = 0; f < digFrames; f++) {
    const { pose, tip, rotation } = digStudy(f);
    const { head, sides } = solve(pose);
    check(head, 0.2);
    for (const { arm, leg } of sides) {
      check(leg.end, 0.174);
      check(leg.joint, 0.05);
      check(arm.end, 0.065);
      check(arm.joint, 0.04);
    }
    for (const y of [0, 0.25, 1.14]) {
      check(new Vector3(0, y, 0).applyEuler(rotation).add(tip), y > 1 ? 0.031 : 0.15);
    }
    for (const { pos, radius } of digSoil(f / (60 * scoopSeconds))) check(pos, radius * 1.13);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { CatmullRomCurve3, PerspectiveCamera, Vector3 } from "three";
import { ARM, LEG, ANKLE_HEIGHT, solve } from "./rig.ts";
import {
  beaconX, beaconY, beaconZ, crestPhase, lowerPhase, pumpPhase, triumphCycle,
  triumphFov, triumphFrames, triumphStudy, victoryFoil,
} from "./triumph.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);

test("both leads keep their footing and the V clears the face without an elbow flip", () => {
  for (const lead of [-1, 1]) for (const power of [0, 0.5, 1]) {
    const previous = [];
    for (let i = 0; i <= 600; i++) {
      const { pose } = triumphCycle(i / 600, { lead, power });
      const { chest, head, sides } = solve(pose);
      for (const [j, { arm, leg }] of sides.entries()) {
        const s = j ? -1 : 1;
        const anchor = new Vector3(0.242 * s, ANKLE_HEIGHT, 0.03 * lead * s);
        close(leg.end.distanceTo(anchor), 0);
        close(arm.end.distanceTo((j ? pose.right : pose.left).hand), 0);
        assert.ok(leg.root.distanceTo(leg.end) < 2 * LEG - 0.03);
        assert.ok(arm.root.distanceTo(arm.end) < 2 * ARM - 0.05);
        assert.ok(arm.end.distanceTo(head) > 0.195 + 0.061 + 0.2);
        if (previous[j]) assert.ok(arm.joint.distanceTo(previous[j]) < 0.02);
        previous[j] = arm.joint;
        const path = new CatmullRomCurve3([
          chest, arm.root.clone().lerp(arm.joint, 0.32), arm.joint, arm.end,
        ]);
        for (const p of path.getPoints(32)) assert.ok(p.distanceTo(head) > 0.195 + 0.027 + 0.025);
      }
    }
  }
});

test("the dip leads the reach, the lead hand pumps once and the pose resets", () => {
  const start = triumphCycle(0);
  assert.deepEqual(start, triumphCycle(1));
  assert.deepEqual(start, triumphCycle(0, { power: 0 }));
  assert.deepEqual(triumphCycle(0.625), triumphCycle(3.625));
  const dip = triumphCycle(0.095).pose;
  close(start.pose.hip.y - dip.hip.y, 0.2);
  assert.ok(dip.blink > 0.8 && dip.headPitch > start.pose.headPitch);
  for (const lead of [-1, 1]) {
    const first = lead === 1 ? "left" : "right";
    const other = lead === 1 ? "right" : "left";
    const at = t => triumphCycle(t, { lead }).pose;
    assert.ok(at(0.22)[first].hand.y > at(0.22)[other].hand.y);
    const crest = at(crestPhase);
    const head = solve(crest).head;
    assert.ok(crest.left.hand.y > head.y && crest.right.hand.y > head.y);
    const pump = at(0.522);
    assert.ok(pump[first].hand.y < pump[other].hand.y - 0.3);
    assert.ok(at(pumpPhase)[first].hand.y > pump[first].hand.y + 0.4);
    assert.ok(triumphCycle(0.522, { lead, power: 0 }).pose[first].hand.y > pump[first].hand.y);
  }
  assert.ok(triumphCycle(crestPhase).raised && !triumphCycle(lowerPhase).raised);
});

test("sweeps, beacons and both foil flights stay inside the phone action area", () => {
  const camera = new PerspectiveCamera(triumphFov, 9 / 16, 0.05, 42);
  const seen = new Set();
  function check(point, radius) {
    const p = point.clone().project(camera);
    const depth = -point.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const r = 960 * camera.projectionMatrix.elements[5] * radius / (depth - radius);
    const x = (1 + p.x) * 540, y = (1 - p.y) * 960;
    assert.ok(x - r >= 100 && x + r <= 880);
    assert.ok(y - r >= 430 && y + r <= 1650);
  }
  for (let i = 0; i < triumphFrames * 2; i++) {
    const { camera: view, phase, pose } = triumphStudy(i / 2);
    camera.position.set(view.x, view.y, view.z);
    camera.rotation.set(view.tilt, 0, 0);
    camera.updateMatrixWorld();
    const { head, hip, sides } = solve(pose);
    check(head, 0.2);
    check(hip, 0.07);
    for (const { arm, leg } of sides) {
      check(arm.joint, 0.04);
      check(arm.end, 0.061);
      check(leg.joint, 0.04);
      check(leg.end, 0.172);
    }
    for (const side of [-1, 1]) {
      check(new Vector3(side * beaconX, 0.066, beaconZ), 0.125);
      check(new Vector3(side * beaconX, beaconY, beaconZ), 0.11);
      for (const piece of victoryFoil(phase, side)) {
        assert.ok(piece.y >= beaconY && piece.z <= beaconZ);
        assert.ok(piece.fade >= 0 && piece.fade <= 1);
        check(new Vector3(piece.x, piece.y, piece.z), 0.032);
        seen.add(side + "/" + piece.id);
      }
    }
  }
  assert.equal(seen.size, 76);
});

test("the two foil bursts start on their accents and expire before the reset", () => {
  for (const side of [-1, 1]) {
    assert.deepEqual(victoryFoil(crestPhase - 0.001, side), []);
    const flight = victoryFoil(crestPhase + 0.05, side);
    assert.equal(flight.length, 23);
    assert.ok(flight.every(p => p.id < 23));
    assert.equal(victoryFoil(pumpPhase + 0.05, side).filter(p => p.id >= 23).length, 15);
    assert.deepEqual(victoryFoil(crestPhase + 0.05, side), flight);
    assert.deepEqual(victoryFoil(0.99, side), []);
  }
});

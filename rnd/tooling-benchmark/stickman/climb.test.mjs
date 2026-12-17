import assert from "node:assert/strict";
import test from "node:test";
import { Line3, Vector3 } from "three";
import { ANKLE_HEIGHT, solve } from "./rig.ts";
import { climbStudy, climbFrames, rise, run, stairClimb, cameraTilt, viewAngle, zoom } from "./climb.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);

test("a planted shoe stays fixed and the opposite toe clears both risers", () => {
  for (const lead of [1, -1]) {
    let prev;
    for (let i = 0; i <= 600; i++) {
      const p = stairClimb(i / 100, { lead });
      assert.ok(p.treads.left !== null || p.treads.right !== null);
      for (const foot of ["left", "right"]) {
        const ankle = p.pose[foot].ankle;
        const tread = p.treads[foot];
        if (tread !== null) {
          close(ankle.y, tread * rise + ANKLE_HEIGHT);
          close(ankle.z + 0.047, tread * run);
          if (prev?.treads[foot] === tread) close(ankle.distanceTo(prev.pose[foot].ankle), 0);
        }
        // Check the whole 0.25 m shoe, including its overhang in front of the ankle.
        const toe = ankle.z + 0.047 + 0.125;
        const highest = Math.floor(toe / run + 0.5);
        assert.ok(ankle.y - ANKLE_HEIGHT + 1e-8 >= highest * rise);
      }
      prev = p;
    }
  }
});

test("both lead choices and effort extremes stay within reach and keep the hands clear", () => {
  for (const lead of [1, -1]) for (const effort of [0, 1]) {
    for (let frame = 0; frame <= 400; frame++) {
      const { pose } = stairClimb(frame / 200, { lead, effort });
      for (const [i, { arm, leg }] of solve(pose).sides.entries()) {
        const target = i === 0 ? pose.left : pose.right;
        close(leg.end.distanceTo(target.ankle), 0);
        close(arm.end.distanceTo(target.hand), 0);
        const nearest = new Line3(leg.root, leg.joint).closestPointToPoint(arm.end, true, new Vector3());
        assert.ok(nearest.distanceTo(arm.end) > 0.105);
      }
    }
  }
});

test("a seek reproduces the pose and the next stride starts where the previous one ends", () => {
  const saved = climbStudy(121);
  climbStudy(187);
  assert.deepEqual(climbStudy(121), saved);
  for (let i = 1; i <= 6; i++) {
    const before = stairClimb(i - 1e-6).pose;
    const after = stairClimb(i).pose;
    for (const key of ["left", "right"]) {
      close(before[key].ankle.distanceTo(after[key].ankle), 0);
      close(before[key].hand.distanceTo(after[key].hand), 0);
    }
    close(before.hip.distanceTo(after.hip), 0);
  }
});

test("each indicator follows a landing, with the Hero inside the mobile column", () => {
  let count = 0;
  for (let frame = 0; frame < climbFrames; frame++) {
    const { pose, tracking, completed, treads } = climbStudy(frame);
    if (count !== completed) {
      assert.equal(completed, count + 1);
      assert.ok(treads.left !== null && treads.right !== null);
      count++;
    }
    const check = (p, r) => {
      const q = p.clone().sub(tracking).applyAxisAngle(new Vector3(0, 1, 0), viewAngle)
        .applyAxisAngle(new Vector3(1, 0, 0), cameraTilt);
      assert.ok(Math.abs(q.x * zoom) + r * zoom <= 390);
      assert.ok(960 - (q.y + r) * zoom >= 430);
    };
    const { head, sides } = solve(pose);
    check(head, 0.2);
    for (const { arm, leg } of sides) {
      check(arm.end, 0.058);
      check(arm.joint, 0.038);
      check(leg.end, 0.172);
      check(leg.joint, 0.042);
    }
  }
  assert.equal(count, 6);
});

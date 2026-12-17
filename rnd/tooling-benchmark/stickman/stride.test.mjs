import assert from "node:assert/strict";
import test from "node:test";
import { Line3, Vector3 } from "three";
import { ANKLE_HEIGHT, ARM, LEG, solve } from "./rig.ts";
import { runFrames, runStudy, runningStride, stance, strideLength } from "./stride.ts";

function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);
}

test("each supporting ankle is fixed in world space, including after a change of cadence", () => {
  for (const lead of [-1, 1]) {
    for (const [name, sign] of [["left", 1], ["right", -1]]) {
      const start = (lead === sign ? 0 : 0.5) - 1;
      const plant = runningStride(start, { lead });
      for (let i = 0; i < 100; i++) {
        const p = runningStride(start + stance * (i / 100) ** 2, { lead });
        const foot = p.pose[name];
        assert.ok(p.planted[name]);
        close(foot.ankle.z + p.distance, plant.pose[name].ankle.z + plant.distance);
        close(foot.ankle.x, plant.pose[name].ankle.x);
        close(foot.ankle.y, ANKLE_HEIGHT);
        close(foot.footPitch, 0);
      }
      const flight = runningStride(start + 0.41, { lead });
      assert.ok(!flight.planted.left && !flight.planted.right);
      assert.ok(flight.pose.hip.y > plant.pose.hip.y);
      assert.ok(flight.pose.left.ankle.y > ANKLE_HEIGHT && flight.pose.right.ankle.y > ANKLE_HEIGHT);
    }
  }
});

test("hand swing clears the thigh and all targets stay reachable across both gaits", () => {
  for (const lead of [1, -1]) {
    for (const fatigue of [0, 0.5, 1]) {
      for (let i = 0; i < 400; i++) {
        const { pose } = runningStride(i / 400, { lead, fatigue });
        for (const [index, { arm, leg }] of solve(pose).sides.entries()) {
          const target = index ? pose.right : pose.left;
          close(arm.end.distanceTo(target.hand), 0);
          close(leg.end.distanceTo(target.ankle), 0);
          for (const [chain, length] of [[arm, ARM], [leg, LEG]]) {
            close(chain.root.distanceTo(chain.joint), length);
            close(chain.joint.distanceTo(chain.end), length);
          }
          const thigh = new Line3(leg.root, leg.joint);
          const nearest = thigh.closestPointToPoint(arm.end, true, new Vector3());
          assert.ok(nearest.distanceTo(arm.end) > 0.105);
          // Even the toe of the tilted shoe must stay above ground.
          assert.ok(leg.end.y + 1e-8 >= ANKLE_HEIGHT + 0.1625 * Math.sin(target.footPitch));
        }
      }
    }
  }
});

test("the forward leg and opposing hand lead together, then swap after half a cycle", () => {
  const a = runningStride(0).pose;
  const b = runningStride(0.5).pose;
  assert.ok(a.left.ankle.z > a.right.ankle.z && a.right.hand.z > a.left.hand.z);
  assert.ok(b.right.ankle.z > b.left.ankle.z && b.left.hand.z > b.right.hand.z);
  close(a.left.ankle.z, b.right.ankle.z);
  close(a.right.hand.y, b.left.hand.y);
});

test("the study starts mirrored, changes pace, and loops without a jump", () => {
  const hero = runStudy(0, 1);
  const rival = runStudy(0, -1);
  close(hero.pose.hip.y, rival.pose.hip.y);
  close(hero.pose.hip.x, -rival.pose.hip.x);
  close(hero.pose.left.ankle.z, rival.pose.right.ankle.z);
  const speed = (i, side) => runStudy(i + 1, side).distance - runStudy(i, side).distance;
  assert.ok(speed(60, -1) > speed(60, 1));
  assert.ok(speed(180, -1) < speed(180, 1));
  for (const side of [1, -1]) {
    assert.deepEqual(runStudy(0, side), runStudy(runFrames, side));
    let last = runStudy(0, side);
    for (let i = 1; i <= runFrames; i++) {
      const next = runStudy(i, side);
      const travel = next.distance + (i === runFrames ? 6 * strideLength : 0) - last.distance;
      assert.ok(travel > 0 && travel < 0.08);
      assert.ok(last.pose.hip.distanceTo(next.pose.hip) < 0.04);
      for (const name of ["left", "right"]) {
        for (const target of ["ankle", "hand"]) {
          assert.ok(last.pose[name][target].distanceTo(next.pose[name][target]) < 0.14);
        }
      }
      last = next;
    }
  }
});

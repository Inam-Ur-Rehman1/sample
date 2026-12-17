import assert from "node:assert/strict";
import test from "node:test";
import { Euler, Vector3 } from "three";
import { ARM, LEG, solve, ANKLE_HEIGHT } from "./rig.ts";
import {
  pushPull, gripHeight, gripOffset, nearStop, stroke,
  resistanceStudy, resistanceFrames, originX, floorY, scale, yaw, tilt,
} from "./pushPull.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);

test("a full stroke keeps both grips attached and the stance fixed for either lead", () => {
  for (const lead of [-1, 1]) for (const effort of [0, 1]) {
    const { pose: start } = pushPull(0, { lead, effort });
    for (let i = 0; i < 600; i++) {
      const { pose, barZ } = pushPull(i / 600, { lead, effort });
      const { sides, head } = solve(pose);
      assert.ok(head.distanceTo(new Vector3(0, gripHeight, barZ)) > 0.23);
      for (const [j, { arm, leg }] of sides.entries()) {
        const foot = j ? start.right.ankle : start.left.ankle;
        close(leg.end.y, ANKLE_HEIGHT);
        close(leg.end.distanceTo(foot), 0);
        close(arm.end.distanceTo(new Vector3(j ? -gripOffset : gripOffset, gripHeight, barZ)), 0);
        assert.ok(leg.root.distanceTo(leg.end) < LEG * 2 - 0.025);
        assert.ok(arm.root.distanceTo(arm.end) < ARM * 2 - 0.025);
      }
    }
  }
});

test("the legs brace before travel and the carriage never overshoots either stop", () => {
  let prev = nearStop;
  for (let i = 0; i <= 240; i++) {
    const { barZ, pushing, drive } = pushPull(i / 240);
    assert.equal(pushing, i < 120 || i === 240);
    assert.ok(drive >= 0 && drive <= 1);
    assert.ok(pushing ? barZ >= prev : barZ <= prev);
    prev = barZ;
  }
  close(pushPull(0.5).barZ, nearStop + stroke);
  close(prev, nearStop);
  for (const t of [0, 0.5]) {
    const start = pushPull(t);
    const loaded = pushPull(t + 0.045);
    close(start.barZ, loaded.barZ);
    assert.ok(loaded.pose.hip.y < start.pose.hip.y);
  }
});

test("effort deepens the knee bend without changing handle travel or equal starts", () => {
  const easy = pushPull(0.16, { effort: 0 });
  const hard = pushPull(0.16, { effort: 1 });
  assert.ok(hard.pose.hip.y < easy.pose.hip.y);
  assert.ok(hard.pose.blink > easy.pose.blink);
  close(hard.barZ, easy.barZ);
  assert.deepEqual(pushPull(0, { effort: 0 }), pushPull(0, { effort: 1 }));
});

test("seeks and the two-repetition loop keep the actor and station inside the mobile column", () => {
  const p = resistanceStudy(151);
  resistanceStudy(76);
  assert.deepEqual(p, resistanceStudy(151));
  assert.deepEqual(resistanceStudy(0), resistanceStudy(resistanceFrames));
  const check = (point, r = 0) => {
    const q = point.clone().applyAxisAngle(new Vector3(0, 1, 0), yaw)
      .applyAxisAngle(new Vector3(1, 0, 0), tilt);
    assert.ok(originX + scale * (q.x - r) >= 100 && originX + scale * (q.x + r) <= 880);
    assert.ok(floorY - scale * (q.y + r) >= 430);
  };
  for (const x of [-0.26, 0.26]) for (const z of [-0.419, 1.011]) check(new Vector3(x, 0, z));
  for (let i = 0; i < resistanceFrames; i++) {
    const { pose } = resistanceStudy(i);
    const { head, sides } = solve(pose);
    check(head, 0.2);
    const tail = new Vector3(-0.273, -0.049, -0.137).applyAxisAngle(new Vector3(0, 0, 1), -0.075)
      .applyEuler(new Euler(pose.headPitch, pose.headYaw, 0, "YXZ")).add(head);
    check(tail, 0.032);
    for (const { arm, leg } of sides) {
      check(arm.joint, 0.04);
      check(arm.end, 0.089);
      check(leg.joint, 0.045);
      check(leg.end, 0.174);
    }
  }
});

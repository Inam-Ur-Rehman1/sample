import assert from "node:assert/strict";
import test from "node:test";
import { Box3, Vector3 } from "three";
import { solve, ARM, LEG, ANKLE_HEIGHT } from "./rig.ts";
import { crateLift, gripOffset, gripHeight, liftFrames, liftStudy, lockout, setDown, standHeight, travel } from "./lift.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);

test("the lift keeps both grips and plants both shoes for either lead and load", () => {
  for (const lead of [-1, 1]) for (const effort of [0, 0.5, 1]) {
    const initial = crateLift(0, { lead, effort }).pose;
    for (let i = 0; i <= 600; i++) {
      const { pose, base } = crateLift(i / 600, { lead, effort });
      const { head, sides } = solve(pose);
      const box = new Box3(base.clone().add(new Vector3(-0.178, 0, -0.137)),
        base.clone().add(new Vector3(0.178, 0.337, 0.137)));
      assert.ok(box.distanceToPoint(head) > 0.25);
      for (const [j, { arm, leg }] of sides.entries()) {
        const grip = base.clone().add(new Vector3((j ? -1 : 1) * gripOffset, gripHeight, 0));
        close(arm.end.distanceTo(grip), 0);
        close(leg.end.distanceTo((j ? initial.right : initial.left).ankle), 0);
        close(leg.end.y, ANKLE_HEIGHT);
        assert.ok(arm.root.distanceTo(arm.end) < 2 * ARM - 0.06);
        assert.ok(leg.root.distanceTo(leg.end) < 2 * LEG - 0.06);
        for (const end of [leg.root, leg.end]) for (let k = 0; k <= 20; k++) {
          const point = leg.joint.clone().lerp(end, k / 20);
          assert.ok(box.distanceToPoint(point) > 0.038 + 0.03);
          assert.ok(point.distanceTo(grip) > 0.12);
        }
      }
    }
  }
});

test("a brace precedes the lift, a level hold follows, then the load settles without bouncing", () => {
  const start = crateLift(0);
  const brace = crateLift(0.08);
  assert.ok(brace.pose.hip.y < start.pose.hip.y && brace.onStand);
  assert.deepEqual(crateLift(0, { effort: 0 }), crateLift(0, { effort: 1 }));
  const light = crateLift(0.26, { effort: 0 });
  const heavy = crateLift(0.26, { effort: 1 });
  assert.ok(heavy.height < light.height && heavy.pose.blink > light.pose.blink);
  assert.ok(heavy.pose.browAngle > light.pose.browAngle);
  const top = crateLift(lockout);
  close(top.base.y, standHeight + travel);
  assert.ok(top.pose.hip.y > start.pose.hip.y && top.pose.lean < start.pose.lean);
  assert.equal(crateLift(0.5).hold, 1);
  let previous = 0;
  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000;
    const m = crateLift(t, { effort: 1 });
    assert.equal(m.completed, Number(t >= lockout));
    assert.equal(m.onStand, t <= 0.096 || t >= setDown);
    assert.ok(m.height >= 0 && m.height <= 1);
    if (t <= lockout) assert.ok(m.height >= previous);
    else if (t <= 0.59) close(m.base.distanceTo(top.base), 0);
    else assert.ok(m.height <= previous);
    if (m.onStand) close(m.base.distanceTo(start.base), 0);
    previous = m.height;
  }
  assert.deepEqual(crateLift(1), { ...start, completed: 1 });
});

test("each camera angle keeps the lift in the safe column with both shoes clear of the stand", () => {
  const up = new Vector3(0, 1, 0);
  const right = new Vector3(1, 0, 0);
  for (let frame = 0; frame < liftFrames; frame++) {
    const { x, y, zoom, yaw, tilt, pose, base, completed } = liftStudy(frame);
    assert.equal(completed, Number(frame >= 52) + Number(frame >= 172));
    const { head, sides } = solve(pose);
    function project(point, radius) {
      const p = point.clone().applyAxisAngle(up, yaw).applyAxisAngle(right, tilt);
      const sx = x + zoom * p.x;
      const sy = y - zoom * p.y;
      assert.ok(sx - zoom * radius >= 100 && sx + zoom * radius <= 880);
      assert.ok(sy - zoom * radius >= 430 && sy + zoom * radius <= 1650);
      return sx;
    }
    project(head, 0.2);
    project(base, 0.25);
    const stand = project(crateLift(0).base, 0.235);
    for (const { arm, leg, footYaw } of sides) {
      project(arm.joint, 0.04);
      project(arm.end, 0.06);
      project(leg.joint, 0.04);
      const shoe = new Vector3(0, -0.001, 0.047).applyAxisAngle(up, footYaw).add(leg.end);
      const shoeX = project(shoe, 0.125);
      const standHalf = 0.18 * Math.cos(yaw) + 0.145 * Math.abs(Math.sin(yaw));
      const shoeHalf = Math.hypot(0.059 * Math.cos(yaw + footYaw), 0.125 * Math.sin(yaw + footYaw));
      assert.ok(Math.abs(shoeX - stand) > zoom * (standHalf + shoeHalf));
    }
  }
});

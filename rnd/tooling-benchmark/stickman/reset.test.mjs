import assert from "node:assert/strict";
import test from "node:test";
import { CatmullRomCurve3, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { solve, ARM, LEG, ANKLE_HEIGHT } from "./rig.ts";
import { catchPhase, collapseReset, pushPhase, resetFov, resetFrames, resetStudy, resetYaw, standingPhase } from "./reset.ts";

const up = new Vector3(0, 1, 0);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " differs from " + b);

test("the feet stay planted and both knuckles support the body through compression and breath", () => {
  for (const lead of [-1, 1]) for (const effort of [0, 1]) {
    const start = collapseReset(0, { lead, effort }).pose;
    const contact = collapseReset(catchPhase, { lead, effort }).pose;
    for (let i = 0; i <= 480; i++) {
      const { pose, supported } = collapseReset(i / 480, { lead, effort });
      const { sides, head } = solve(pose);
      assert.equal(supported, i >= 114 && i <= 252);
      assert.ok(head.y > 0.54);
      for (const [j, { leg, arm }] of sides.entries()) {
        const key = j ? "right" : "left";
        close(leg.end.distanceTo(start[key].ankle), 0);
        close(leg.end.y, ANKLE_HEIGHT);
        close(arm.end.distanceTo(pose[key].hand), 0);
        assert.ok(arm.root.distanceTo(arm.end) < ARM * 2 - 0.04);
        assert.ok(leg.root.distanceTo(leg.end) < LEG * 2 - 0.03);
        // Project the radii of NightActor's rotated fist onto the floor normal.
        const q = new Quaternion().setFromUnitVectors(up, arm.end.clone().sub(arm.joint).normalize());
        const normal = up.clone().applyQuaternion(q.invert());
        const gap = arm.end.y - normal.multiply(new Vector3(0.047, 0.053, 0.044)).length();
        assert.ok(gap >= 0);
        if (supported) {
          close(arm.end.distanceTo(contact[key].hand), 0);
          assert.ok(gap < 0.0022);
        }
      }
    }
  }
});

test("the curved forearms and fists clear both knees on the drop and recovery", () => {
  for (const lead of [-1, 1]) for (let i = 0; i < resetFrames; i++) {
    const { pose } = collapseReset(i / resetFrames, { lead });
    const { sides, chest, hip } = solve(pose);
    assert.ok(sides[0].arm.end.distanceTo(sides[1].arm.end) > 0.16);
    const legs = sides.flatMap(({ leg }) => new CatmullRomCurve3([
      hip, leg.root.clone().lerp(leg.joint, 0.43), leg.joint, leg.end,
    ]).getPoints(32));
    for (const { arm } of sides) {
      const path = new CatmullRomCurve3([
        chest, arm.root.clone().lerp(arm.joint, 0.32), arm.joint, arm.end,
      ]).getPoints(32);
      for (const [j, p] of path.entries()) for (const k of legs) {
        const radius = j >= 30 ? 0.06 : 0.027;
        assert.ok(p.distanceTo(k) > radius + 0.034 + 0.024);
      }
    }
  }
});

test("contacts, gaze and effort survive seeking and the pose resets without a jump", () => {
  const at = f => collapseReset(f / resetFrames);
  const caught = at(57);
  const low = at(67);
  const breath = at(93);
  assert.ok(at(10).pose.hip.y > at(0).pose.hip.y);
  assert.ok(caught.pose.hip.y > low.pose.hip.y && low.pose.blink > 0.85);
  assert.ok(breath.pose.hip.y > low.pose.hip.y && breath.pose.headPitch < low.pose.headPitch);
  assert.ok(at(126).supported && !at(127).supported);
  assert.ok(at(160).pose.hip.y > caught.pose.hip.y);
  assert.equal(collapseReset(standingPhase).down, 0);
  assert.deepEqual(at(239).pose, at(0).pose);
  for (const t of [0, catchPhase, pushPhase, 0.74, standingPhase]) {
    assert.deepEqual(collapseReset(t), collapseReset(3 + t));
  }
  assert.deepEqual(collapseReset(0, { effort: 1 }), collapseReset(0, { effort: 0 }));
  assert.ok(collapseReset(0.68, { effort: 1 }).down > collapseReset(0.68, { effort: 0 }).down);
  assert.deepEqual(at(resetFrames), at(0));
});

test("the moving camera keeps the silhouette inside the mobile action area", () => {
  const view = new PerspectiveCamera(resetFov, 9 / 16, 0.05, 42);
  for (let f = 0; f < resetFrames; f++) {
    const { pose, camera, cue } = resetStudy(f);
    assert.equal(cue, f < 57 ? "FALL DOWN" : f < 126 ? "BREATHE" : "GET BACK UP");
    view.position.set(camera.x, camera.y, camera.z);
    view.rotation.set(camera.tilt, 0, 0);
    view.updateMatrixWorld();
    function check(point, radius) {
      const world = point.clone().applyAxisAngle(up, resetYaw);
      const p = world.clone().project(view);
      const depth = -world.applyMatrix4(view.matrixWorldInverse).z;
      const r = 960 * view.projectionMatrix.elements[5] * radius / (depth - radius);
      const x = (1 + p.x) * 540, y = (1 - p.y) * 960;
      assert.ok(x - r >= 100 && x + r <= 880);
      assert.ok(y - r >= 430 && y + r <= 1650);
    }
    const { head, hip, chest, sides } = solve(pose);
    check(head, 0.2);
    check(hip, 0.07);
    check(chest, 0.05);
    for (const { arm, leg } of sides) {
      check(arm.joint, 0.04);
      check(arm.end, 0.06);
      check(leg.joint, 0.04);
      check(leg.end, 0.17);
    }
  }
});

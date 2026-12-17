import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { ANKLE_HEIGHT, solve } from "./rig.ts";
import { cameraZ, elevation, eyeHeight, fieldOfView, nightFrames, nightWalk } from "./nightMotion.ts";

const camera = new PerspectiveCamera(fieldOfView, 1080 / 1920, 0.05, 42);
camera.position.set(0.092, eyeHeight, cameraZ);
camera.rotation.x = elevation;
camera.updateMatrixWorld();
const up = new Vector3(0, 1, 0);
const world = (p, actor) => p.clone().applyAxisAngle(up, actor.yaw).add(new Vector3(actor.x, 0, actor.z));

test("the night walk is seekable and starts both actors at the same height and depth", () => {
  const a = nightWalk(0, 1);
  const b = nightWalk(0, -1);
  assert.equal(a.pose.hip.y, b.pose.hip.y);
  assert.equal(a.z, b.z);
  assert.equal(a.x, -b.x);
  const snapshot = nightWalk(144, -1);
  nightWalk(216, -1);
  assert.deepEqual(nightWalk(144, -1), snapshot);
  assert.equal(nightWalk(nightFrames - 1, 1).count, 4);
});

test("the four steps keep contact, reach, and planted shoes fixed on the pavement", () => {
  for (const side of [1, -1]) {
    let prev;
    for (let frame = 0; frame < nightFrames; frame++) {
      const actor = nightWalk(frame, side);
      const { pose, planted } = actor;
      assert.ok(planted.left || planted.right);
      const body = solve(pose);
      for (const [index, { arm, leg }] of body.sides.entries()) {
        const name = index === 0 ? "left" : "right";
        const target = pose[name];
        assert.ok(arm.end.distanceTo(target.hand) < 1e-8);
        assert.ok(leg.end.distanceTo(target.ankle) < 1e-8);
        if (planted[name]) {
          assert.equal(target.ankle.y, ANKLE_HEIGHT);
          if (prev?.planted[name]) {
            const step = world(target.ankle, actor).distanceTo(world(prev.pose[name].ankle, prev));
            assert.ok(step < 1e-8, "sliding at frame " + frame);
          }
        }
      }
      prev = actor;
    }
  }
});

test("both silhouettes stay in the phone column throughout the walk", () => {
  for (let frame = 0; frame < nightFrames; frame++) {
    for (const side of [1, -1]) {
      const actor = nightWalk(frame, side);
      const body = solve(actor.pose);
      const check = (p, radius) => {
        const point = world(p, actor);
        const size = 960 * radius / (Math.tan(fieldOfView * Math.PI / 360) * (cameraZ - point.z));
        point.project(camera);
        const x = (1 + point.x) * 540;
        const y = (1 - point.y) * 960;
        assert.ok(x - size >= 100 && x + size <= 880, "outside safe column at " + frame);
        assert.ok(y - size > 430 && y + size < 1600);
        assert.ok(side * (490 - x) > size);
      };
      check(body.head, 0.2);
      for (const { arm, leg } of body.sides) {
        check(arm.end, 0.064);
        check(leg.end, 0.092);
        check(arm.joint, 0.031);
        check(leg.joint, 0.035);
      }
    }
  }
});

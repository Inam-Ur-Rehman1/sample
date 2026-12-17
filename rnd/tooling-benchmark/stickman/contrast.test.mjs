import assert from "node:assert/strict";
import test from "node:test";
import { Color, PerspectiveCamera, Vector3 } from "three";
import { choiceCamera, choiceFrames, choicePose, contrastLooks } from "./contrast.ts";
import { ANKLE_HEIGHT, solve } from "./rig.ts";

const roles = ["hero", "rival"];
const up = new Vector3(0, 1, 0);
const { fov, x, y, z, tilt } = choiceCamera;
const camera = new PerspectiveCamera(fov, 9 / 16, 0.05, 42);
camera.position.set(x, y, z);
camera.rotation.x = tilt;
camera.updateMatrixWorld();

test("the two finishes separate body brightness, eye color and rim hue", () => {
  const { hero, rival } = contrastLooks;
  const lightness = look => new Color(look.body.base).getHSL({}).l;
  assert.ok(lightness(hero) > lightness(rival) * 3);
  assert.notEqual(hero.eye, rival.eye);
  assert.notEqual(hero.body.left, rival.body.left);
  assert.notEqual(hero.body.right, rival.body.right);
});

test("the opening bounce mirrors both lanes before the choice", () => {
  const mirror = (a, b) => assert.ok(a.distanceTo(new Vector3(-b.x, b.y, b.z)) < 1e-8);
  for (let f = 0; f <= 16; f++) {
    const a = choicePose(f, "hero");
    const b = choicePose(f, "rival");
    assert.equal(a.x, -b.x);
    assert.equal(a.yaw, -b.yaw);
    assert.equal(a.pose.headYaw, -b.pose.headYaw);
    assert.equal(a.pose.headPitch, b.pose.headPitch);
    assert.equal(a.pose.blink, b.pose.blink);
    mirror(a.phone, b.phone);
    mirror(solve(a.pose).head, solve(b.pose).head);
    const opposite = solve(b.pose).sides.reverse();
    solve(a.pose).sides.forEach((side, i) => {
      for (const limb of ["arm", "leg"]) {
        for (const point of ["root", "joint", "end"]) mirror(side[limb][point], opposite[i][limb][point]);
      }
    });
  }
});

test("hands track the case through rotation and four swipes without sliding feet", () => {
  for (const role of roles) {
    const start = choicePose(0, role);
    let pulses = 0;
    let last = 0;
    for (let f = 0; f < choiceFrames; f++) {
      const m = choicePose(f, role);
      if (m.size > 0 && !last) pulses++;
      last = m.size;
      const { sides } = solve(m.pose);
      sides.forEach(({ arm, leg }, i) => {
        const key = i ? "right" : "left";
        assert.ok(arm.end.distanceTo(m.pose[key].hand) < 1e-8);
        assert.ok(leg.end.distanceTo(start.pose[key].ankle) < 1e-8);
        assert.equal(m.pose[key].ankle.y, ANKLE_HEIGHT);
      });
      const hero = role === "hero";
      const grip = new Vector3(hero ? 0.116 : -0.116, -0.104, 0).applyEuler(m.rotation).add(m.phone);
      assert.ok(grip.distanceTo(sides[hero ? 0 : 1].arm.end) < 1e-8);
      if (f >= 49) assert.ok(hero ? m.pose.lean < 0.02 : m.pose.lean > 0.45);
    }
    assert.equal(pulses, role === "hero" ? 0 : 4);
    assert.equal(last, 0);
    assert.deepEqual(choicePose(0, role), start);
  }
});

test("both silhouettes and props stay in the action column for all four seconds", () => {
  for (let f = 0; f < choiceFrames; f++) {
    for (const role of roles) {
      const m = choicePose(f, role);
      const { head, hip, sides } = solve(m.pose);
      function check(point, radius) {
        const p = point.clone().applyAxisAngle(up, m.yaw).add(new Vector3(m.x, 0, 0));
        const pad = radius * 960 / Math.tan(fov * Math.PI / 360) / (z - p.z - radius);
        p.project(camera);
        const px = 540 * (1 + p.x);
        const py = 960 * (1 - p.y);
        assert.ok(px - pad >= 100 && px + pad <= 880, role + " x at " + f);
        assert.ok(py - pad >= 430 && py + pad <= 1550, role + " y at " + f);
      }
      check(head, 0.32); // Include the headband tails.
      check(hip, 0.066);
      for (const { arm, leg } of sides) {
        check(arm.joint, 0.04);
        check(arm.end, 0.067);
        check(leg.joint, 0.04);
        check(leg.end.clone().add(new Vector3(0, 0, 0.047)), 0.13);
      }
      for (const dx of [-0.089, 0.089]) {
        for (const dy of [-0.158, 0.158]) {
          check(new Vector3(dx, dy, 0).applyEuler(m.rotation).add(m.phone), 0.03);
        }
      }
      if (m.size > 0) check(m.badge, 0.067 * m.size);
    }
  }
});

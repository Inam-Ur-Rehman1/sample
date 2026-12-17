import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { ANKLE_HEIGHT, ARM, LEG, bend, solve } from "./rig.ts";
import { cast, duration, headerOffset, headerY, lane, readyTurn, studyMotion, studyPose, tilt } from "./study.ts";

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + " differs from " + expected);
}

function checkBones({ root, joint, end }, length) {
  close(root.distanceTo(joint), length);
  close(joint.distanceTo(end), length);
}

test("parallel poles, fully folded and unreachable targets keep both bones rigid", () => {
  const root = new Vector3(1, 2, 3);
  for (const step of [new Vector3(), new Vector3(0, -0.2, 0), new Vector3(0, 0, 0.3), new Vector3(5, 2, 1)]) {
    const target = root.clone().add(step);
    const chain = bend(root, target, step, ARM);
    checkBones(chain, ARM);
    close(chain.end.distanceTo(root), Math.min(step.length(), 2 * ARM));
    assert.deepEqual(target, root.clone().add(step));
  }
});

test("the pole chooses the bend side and seeks reproduce a pose", () => {
  const pose = studyPose(0, 1);
  const first = solve(pose);
  const knee = bend(new Vector3(), new Vector3(0, -0.7, 0), new Vector3(0, 0, 1), LEG);
  assert.ok(knee.joint.z > 0);
  solve(studyPose(60, -1));
  assert.deepEqual(solve(pose), first);
  assert.deepEqual(solve(studyPose(0, 1)), first);
});

test("the opening compresses, rebounds and settles front-on within half a second", () => {
  assert.ok(readyTurn(0).yaw > 0.4);
  assert.ok(studyPose(7, 1).hip.y < studyPose(0, 1).hip.y - 0.14);
  assert.ok(studyPose(16, 1).hip.y > studyPose(0, 1).hip.y + 0.06);
  assert.ok(readyTurn(16).zoom > 1.13 * readyTurn(0).zoom);
  close(readyTurn(28).yaw, 0);
  close(readyTurn(31).impact, 0);
  assert.deepEqual(readyTurn(duration), readyTurn(0));
  for (const { facing } of cast) {
    assert.deepEqual(studyPose(duration, facing), studyPose(0, facing));
  }
});

test("both sides start level and keep planted feet, separated limbs and equal reach", () => {
  assert.deepEqual(cast.map(({ role }) => role), ["hero", "rival"]);
  const up = new Vector3(0, 1, 0);
  for (let frame = 0; frame < duration; frame++) {
    const { zoom } = readyTurn(frame);
    const [hero, rival] = cast.map(({ facing }) => {
      const { pose, turn, prop, engaged, flip } = studyMotion(frame, facing);
      const rig = solve(pose);
      const rotate = (p) => p.clone().applyAxisAngle(up, turn);
      const project = (p) => 490 + zoom * (rotate(p).x - facing * lane);
      const screenY = (p) => 960 - zoom * ((p.y - 1) * Math.cos(tilt) - rotate(p).z * Math.sin(tilt));
      const headY = screenY(rig.head);
      assert.ok(headY - 0.19 * zoom >= 430, "head near HUD at frame " + frame);
      if (facing === 1 && engaged > 0 && flip > 0 && flip < 1) {
        // Allow 0.265 m above the spine for the raised page, plus a gap below the chin.
        assert.ok(screenY(prop) - 0.265 * zoom > headY + 0.19 * zoom + 10, "page near chin at frame " + frame);
      }
      const width = (facing === 1 ? 0.231 : 0.12) * zoom;
      assert.ok(project(prop) - width >= 100 && project(prop) + width <= 880);
      assert.ok(facing * (490 - project(prop)) > width);
      for (const [i, { arm, leg }] of rig.sides.entries()) {
        const side = i ? "right" : "left";
        const sign = i ? -1 : 1;
        checkBones(arm, ARM);
        checkBones(leg, LEG);
        close(leg.end.y, ANKLE_HEIGHT);
        close(rotate(leg.end).distanceTo(new Vector3(sign * 0.164, ANKLE_HEIGHT, 0)), 0);
        close(rig.sides[i].footYaw + turn, sign * 0.32);
        close(arm.end.distanceTo(pose[side].hand), 0);
        for (const chain of [arm, leg]) {
          for (const [point, radius] of [[chain.root, 0.05], [chain.joint, 0.044], [chain.end, 0.051]]) {
            const px = project(point);
            assert.ok(px - radius * zoom >= 100 && px + radius * zoom <= 880);
            assert.ok(facing * (490 - px) > radius * zoom, "limbs cross at frame " + frame);
          }
        }
      }
      return rig;
    });
    if (frame <= 24 || frame >= 224) {
      close(hero.head.y, rival.head.y);
      close(hero.hip.y, rival.hip.y);
    }
  }
});

test("static titles stay inside the HUD as the two habits diverge", () => {
  assert.ok(headerY >= 220 && headerY + 61 + 32 <= 360);
  assert.ok(headerOffset > 150 && headerOffset + 150 <= 390);
  assert.deepEqual(cast.map(({ habit }) => habit), ["READS DAILY", "DOOMSCROLLS"]);
  const hero = studyMotion(94, 1);
  const rival = studyMotion(82, -1);
  close(hero.flip, 0.5);
  close(rival.flick, 1);
  assert.ok(rival.pose.lean > hero.pose.lean + 0.2);
  assert.ok(rival.pose.browAngle < hero.pose.browAngle);
});

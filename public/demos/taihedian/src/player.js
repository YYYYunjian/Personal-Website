// player.js — the visitor. A simple articulated figure built from primitives,
// posed procedurally so walking, running and turning read without an animation
// clip. It is deliberately plain: the palace is the subject, the figure is the
// scale reference and the thing you steer.
import * as THREE from 'three';

/** Body dimensions, in metres. A 1.72 m figure sets the scale of everything else. */
const BODY = {
  height: 1.72,
  radius: 0.34,
  hipY: 0.92,
  shoulderY: 1.42,
};

/**
 * Build the figure. Returns the root group plus the joints the pose function needs.
 * The root's origin is at the feet, so it can be placed directly on a ground height.
 */
export function createPlayer() {
  const root = new THREE.Group();
  root.name = 'player';

  const robe = new THREE.MeshStandardMaterial({ color: 0x2f4f6f, roughness: 0.82 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xc9a25c, roughness: 0.42, metalness: 0.55 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8b08a, roughness: 0.7 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.85 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x1c1916, roughness: 0.9 });

  const part = (geometry, material, parent) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---- torso: a robe that flares toward the hem ----
  const torso = new THREE.Group();
  torso.position.y = BODY.hipY;
  root.add(torso);
  const chest = part(new THREE.CylinderGeometry(0.21, 0.25, 0.56, 12), robe, torso);
  chest.position.y = 0.28;
  // 腰带
  const belt = part(new THREE.CylinderGeometry(0.235, 0.235, 0.1, 12), trim, torso);
  belt.position.y = 0.06;
  // 下摆: a cone that swings with the legs
  const skirt = part(new THREE.CylinderGeometry(0.25, 0.36, 0.62, 14, 1, true), robe, torso);
  skirt.position.y = -0.28;
  skirt.material = robe.clone();
  skirt.material.side = THREE.DoubleSide;

  // ---- head ----
  const neck = part(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), skin, torso);
  neck.position.y = 0.6;
  const head = new THREE.Group();
  head.position.y = 0.68;
  torso.add(head);
  part(new THREE.SphereGeometry(0.135, 16, 12), skin, head);
  // 发髻 and a simple 冠
  const bun = part(new THREE.SphereGeometry(0.09, 10, 8), hair, head);
  bun.position.set(0, 0.11, -0.03);
  const cap = part(new THREE.CylinderGeometry(0.12, 0.135, 0.09, 12), hair, head);
  cap.position.y = 0.07;
  const capTop = part(new THREE.CylinderGeometry(0.05, 0.06, 0.06, 8), trim, head);
  capTop.position.y = 0.14;

  // ---- arms: shoulder pivot, then elbow ----
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.24, 0.5, 0);
    torso.add(shoulder);
    part(new THREE.CapsuleGeometry(0.062, 0.28, 4, 8), robe, shoulder).position.y = -0.18;
    const elbow = new THREE.Group();
    elbow.position.y = -0.36;
    shoulder.add(elbow);
    part(new THREE.CapsuleGeometry(0.055, 0.24, 4, 8), robe, elbow).position.y = -0.16;
    const hand = part(new THREE.SphereGeometry(0.055, 8, 6), skin, elbow);
    hand.position.y = -0.32;
    return { shoulder, elbow };
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // ---- legs: hip pivot, then knee ----
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0, 0);
    torso.add(hip);
    part(new THREE.CapsuleGeometry(0.085, 0.3, 4, 8), robe, hip).position.y = -0.22;
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);
    part(new THREE.CapsuleGeometry(0.072, 0.28, 4, 8), boot, knee).position.y = -0.18;
    const foot = part(new THREE.BoxGeometry(0.11, 0.07, 0.24), boot, knee);
    foot.position.set(0, -0.36, 0.05);
    return { hip, knee };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // ---- motion state ----
  let phase = 0;
  let lean = 0;
  let turnLean = 0;

  return {
    root,
    body: BODY,
    /** Feet position in world space. */
    get position() { return root.position; },

    /**
     * Pose the figure.
     * @param {number} dt seconds
     * @param {{speed:number, running:boolean, turning:number, airborne:boolean, moving:boolean}} state
     */
    update(dt, state) {
      const { speed, running, turning, airborne, moving } = state;
      // Stride frequency scales with speed but saturates, so a run does not turn
      // into a blur.
      const stride = Math.min(3.4, 1.1 + speed * 0.55);
      if (moving && !airborne) phase += dt * stride * Math.PI * 2;
      const swing = airborne ? 0 : Math.min(1, speed / 3.2) * (running ? 0.85 : 0.55);
      const s = Math.sin(phase);

      if (airborne) {
        // Tuck: both legs forward, arms out.
        leftLeg.hip.rotation.x = -0.55;
        rightLeg.hip.rotation.x = 0.35;
        leftLeg.knee.rotation.x = 0.9;
        rightLeg.knee.rotation.x = 0.5;
        leftArm.shoulder.rotation.x = -0.9;
        rightArm.shoulder.rotation.x = -0.9;
        leftArm.elbow.rotation.x = 0.5;
        rightArm.elbow.rotation.x = 0.5;
      } else {
        leftLeg.hip.rotation.x = s * swing;
        rightLeg.hip.rotation.x = -s * swing;
        // Knees bend only on the backswing.
        leftLeg.knee.rotation.x = Math.max(0, -s) * swing * 1.5;
        rightLeg.knee.rotation.x = Math.max(0, s) * swing * 1.5;
        // Arms counter-swing.
        leftArm.shoulder.rotation.x = -s * swing * 0.8;
        rightArm.shoulder.rotation.x = s * swing * 0.8;
        leftArm.elbow.rotation.x = 0.18 + Math.max(0, s) * 0.35;
        rightArm.elbow.rotation.x = 0.18 + Math.max(0, -s) * 0.35;
        // Shoulders lift slightly on a run.
        leftArm.shoulder.rotation.z = 0.08 + (running ? 0.05 : 0);
        rightArm.shoulder.rotation.z = -0.08 - (running ? 0.05 : 0);
      }

      // Forward lean with speed, and a bank into turns.
      const targetLean = airborne ? 0.06 : Math.min(0.24, speed * 0.045) + (running ? 0.06 : 0);
      lean += (targetLean - lean) * Math.min(1, dt * 8);
      turnLean += (-turning * 0.22 - turnLean) * Math.min(1, dt * 6);
      torso.rotation.x = lean;
      torso.rotation.z = turnLean;

      // Idle breathing, so a standing figure is not a statue.
      if (!moving && !airborne) {
        const breathe = Math.sin(performance.now() * 0.0016) * 0.012;
        chest.scale.set(1 + breathe, 1, 1 + breathe);
        head.rotation.y = Math.sin(performance.now() * 0.0005) * 0.18;
      } else {
        chest.scale.set(1, 1, 1);
        head.rotation.y *= 0.9;
      }
    },

    dispose() {
      root.traverse((object) => {
        object.geometry?.dispose();
      });
      for (const material of [robe, trim, skin, hair, boot]) material.dispose();
      skirt.material.dispose();
    },
  };
}

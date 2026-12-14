import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getDefaultGameSettings } from '../../../services/settingsStorage';
import { CollisionSystem } from '../../physics/CollisionSystem';
import { GRAPHICS_PRESETS } from '../../rendering/GraphicsConfig';
import { CAMERA_PRESETS, CameraController } from '../CameraController';
import { CameraOcclusionFader } from '../CameraOcclusionFader';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Default over-the-shoulder framing, swipe look sensitivity, and Top View switch
runTest('Camera starts over-the-shoulder, scales swipe look by sensitivity, and switches to Top View', () => {
  const defaults = getDefaultGameSettings();
  assert.equal(defaults.cameraMode, 'shoulder');
  assert.equal(defaults.cameraDistance, 4.8);
  assert.equal(defaults.cameraAngleDeg, 14);
  assert.equal(defaults.cameraSensitivity, 1.0);

  const cam = new CameraController(16 / 9, {
    distance: defaults.cameraDistance,
    angleDeg: defaults.cameraAngleDeg,
  });
  assert.equal(cam.isOverTheShoulder(), true);

  cam.snapTo(0, 0, 0, Math.PI);
  const yawStart = cam.getYaw();

  // Swipe right with sensitivity 1.0
  cam.setSensitivity(1.0);
  cam.addLookDelta(50, 0);
  for (let i = 0; i < 40; i++) cam.update(0.02, 0, 0, 0, 0, 0, 0);
  const yawDelta1x = Math.abs(cam.getYaw() - yawStart);

  // Reset and swipe right with sensitivity 2.0 -> should turn ~2x further
  cam.snapTo(0, 0, 0, Math.PI);
  cam.setSensitivity(2.0);
  cam.addLookDelta(50, 0);
  for (let i = 0; i < 40; i++) cam.update(0.02, 0, 0, 0, 0, 0, 0);
  const yawDelta2x = Math.abs(cam.getYaw() - yawStart);
  assert.ok(yawDelta2x > yawDelta1x * 1.75, '2x sensitivity must rotate significantly faster');

  // Switch to Classic Top View
  const topPreset = CAMERA_PRESETS[CAMERA_PRESETS.length - 1];
  cam.setConfig({
    distance: topPreset.distance,
    angleDeg: topPreset.angleDeg,
    shoulderOffset: topPreset.shoulderOffset,
    fov: topPreset.fov,
  });
  assert.equal(cam.isOverTheShoulder(), false);
});

// 2. Camera-relative joystick movement math
runTest('Joystick movement aligns accurately with camera look direction at any yaw', () => {
  const toWorld = (camYaw: number, joyX: number, joyY: number) => {
    const sinCam = Math.sin(camYaw);
    const cosCam = Math.cos(camYaw);
    const forwardX = -sinCam;
    const forwardZ = -cosCam;
    const rightX = cosCam;
    const rightZ = -sinCam;
    return {
      x: rightX * joyX + forwardX * -joyY,
      z: rightZ * joyX + forwardZ * -joyY,
    };
  };

  // Looking North (yaw = 0): pushing stick Up (joyY = -1) moves North (0, -1)
  const north = toWorld(0, 0, -1);
  assert.ok(Math.abs(north.x) < 1e-6 && Math.abs(north.z + 1) < 1e-6);

  // Looking East (yaw = -PI/2): pushing stick Up moves East (+1, 0), pushing Right moves South (0, +1)
  const eastFwd = toWorld(-Math.PI / 2, 0, -1);
  assert.ok(Math.abs(eastFwd.x - 1) < 1e-6 && Math.abs(eastFwd.z) < 1e-6);

  const eastRight = toWorld(-Math.PI / 2, 1, 0);
  assert.ok(Math.abs(eastRight.x) < 1e-6 && Math.abs(eastRight.z - 1) < 1e-6);
});

// 3. Camera avoids clipping inside walls, tree trunks, and outdoor hills
runTest('Camera spring-arm avoids walls, tree trunks, and rises smoothly over outdoor hills', () => {
  const collision = new CollisionSystem();
  collision.registerRegionColliders('forest', {
    boxes: [{ minX: -2, maxX: 2, minZ: 2.2, maxZ: 3.6 }], // Solid wall directly behind player
    circles: [{ x: 0, z: -2.4, radius: 0.6 }], // Thick tree trunk to the North
  });
  collision.setActiveRegion('forest');

  // Ray toward wall at z=2.2 must stop before wall
  const wallHit = collision.resolveCameraRay(0, 0, 0, 5.0);
  assert.ok(wallHit.hitFraction < 0.5, 'Camera ray must pull in before wall');
  assert.ok(wallHit.z < 2.2, 'Camera Z must stay in front of wall');

  // Ray toward tree trunk at z=-2.4 must stop before trunk
  const treeHit = collision.resolveCameraRay(0, 0, 0, -5.0);
  assert.ok(treeHit.hitFraction < 0.5, 'Camera ray must pull in before tree trunk');
  assert.ok(treeHit.z > -2.4, 'Camera Z must stay in front of tree trunk');

  // Hill crest between player (z=0) and camera (z=4.8) lifts camera cleanly above terrain
  const hillHeight = (_x: number, z: number) => (z > 1.0 && z < 4.0 ? 3.5 : 0);
  const cam = new CameraController(16 / 9, { distance: 4.8, angleDeg: 14, shoulderOffset: 0.68 });
  cam.setRegionLimits(
    { minX: -40, maxX: 40, minZ: -40, maxZ: 40 },
    hillHeight,
    true
  );
  cam.snapTo(0, 0, 0, Math.PI);
  for (let i = 0; i < 40; i++) cam.update(0.02, 0, 0, 0, 0, 0, 0);
  assert.ok(
    cam.camera.position.y > 4.0,
    `Camera must elevate above intervening hill crest (got y=${cam.camera.position.y.toFixed(2)})`
  );
});

// 4. CameraOcclusionFader makes blocking trees/walls see-through and restores them cleanly
runTest('CameraOcclusionFader fades blocking walls/trees see-through and restores opaque material', () => {
  const root = new THREE.Group();
  root.name = 'Region_Test';

  // Flat floor (must NOT fade)
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x556655 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), floorMat);
  floor.name = 'Floors';
  floor.position.set(0, -0.1, 0);
  root.add(floor);

  // Blocking tree/wall between camera (0, 2, 5) and player (0, 0, 0)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x886644 });
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 0.5), wallMat);
  blocker.name = 'OakTreeTrunk';
  blocker.position.set(0, 2, 2.5);
  root.add(blocker);

  const fader = new CameraOcclusionFader();
  fader.setRegionRoot(root);

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.18, 120);
  camera.position.set(0, 1.8, 5);
  camera.lookAt(0, 1.2, 0);
  camera.updateMatrixWorld(true);

  // Step while blocker hides the player
  for (let i = 0; i < 20; i++) {
    fader.update(0.05, camera, 0, 0, 0);
  }
  const fadedMat = blocker.material as THREE.MeshStandardMaterial;
  assert.notEqual(fadedMat, wallMat, 'Blocker should swap to translucent faded clone');
  assert.equal(fadedMat.transparent, true);
  assert.ok(fadedMat.opacity < 0.4, `Blocker should fade see-through (got opacity=${fadedMat.opacity})`);
  assert.equal(floor.material, floorMat, 'Floor must never fade');

  // Move camera to unobstructed side -> blocker restores exact original opaque material
  camera.position.set(5, 1.8, 0);
  camera.lookAt(0, 1.2, 0);
  camera.updateMatrixWorld(true);
  for (let i = 0; i < 40; i++) {
    fader.update(0.05, camera, 0, 0, 0);
  }
  assert.equal(blocker.material, wallMat, 'Unobstructed blocker must restore exact original material');
  fader.dispose();
  floor.geometry.dispose();
  blocker.geometry.dispose();
  floorMat.dispose();
  wallMat.dispose();
});

// 5. Performance mode enforces shorter view distance and thicker atmospheric fog
runTest('Performance mode shortens camera view distance and increases fog density', () => {
  const high = GRAPHICS_PRESETS.high;
  const perf = GRAPHICS_PRESETS.performance;
  assert.ok(perf.viewDistance < high.viewDistance * 0.5, 'Performance view distance must be much shorter');
  assert.ok(perf.outdoorFogMultiplier > high.outdoorFogMultiplier * 2.0, 'Performance fog must be thicker');
  assert.ok(perf.fogDensity > high.fogDensity);

  const cam = new CameraController(16 / 9, { distance: 4.8, angleDeg: 14 });
  cam.setViewDistance(perf.viewDistance);
  assert.equal(cam.camera.far, perf.viewDistance);
});

console.log('\nALL OVER-THE-SHOULDER CAMERA TESTS PASSED.');

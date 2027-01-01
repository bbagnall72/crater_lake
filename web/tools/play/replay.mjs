export function closeView(camera, eye, hand, anchor, turn, side) {
  const target = hand.clone();
  if (anchor && hand.distanceTo(anchor) < 0.55) target.lerp(anchor, 0.4);
  // The outward side of the palm is mirrored between the two hand models.
  const outward = hand.clone().set(side === 'right' ? 1 : -1, 0, 0).applyQuaternion(turn);
  const offset = eye.clone().sub(target).normalize().multiplyScalar(0.55).add(outward).setLength(0.49);
  camera.position.copy(target).add(offset);
  camera.lookAt(target);
  camera.fov = 52;
  camera.updateProjectionMatrix();
}

/** Runs in the test browser. All recorded positions are world-space. */
export async function installReplay() {
  const { PerspectiveCamera, Quaternion, Vector2, Vector3, Vector4 } = await import('/node_modules/three/build/three.module.js');
  const { closeView } = await import('/tools/play/replay.mjs');
  const { Hand } = await import('/src/engine/hand.ts');
  const { Screw, Button, Tie } = await import('/src/engine/parts/index.ts');
  const { renderer, player } = game;
  const draw = renderer.render.bind(renderer);
  const eyes = renderer.xr.getCamera().cameras;
  const fov = eyes[0] ? 2 * Math.atan(1 / eyes[0].projectionMatrix.elements[5]) * 180 / Math.PI : 70;
  const camera = new PerspectiveCamera(fov, 16 / 9, player.camera.near, player.camera.far);
  const hands = { left: new Hand('left'), right: new Hand('right') };
  const names = new Map(), warnings = new Set();
  let visit = -1;
  let exposure;
  renderer.render = (scene, xrCamera) => {
    if (!exposure) return;
    const { capture, resolve, reject } = exposure;
    exposure = undefined;
    try {
      draw(scene, xrCamera);
      const target = renderer.getRenderTarget();
      const viewport = renderer.getViewport(new Vector4());
      const size = renderer.getSize(new Vector2());
      const ratio = renderer.getPixelRatio();
      renderer.xr.enabled = false;
      renderer.setRenderTarget(null);
      renderer.setDrawingBufferSize(640, 360, 1);
      try { resolve(capture()); }
      finally {
        renderer.setDrawingBufferSize(size.x, size.y, ratio);
        renderer.setViewport(viewport);
        renderer.xr.enabled = true;
        renderer.setRenderTarget(target);
      }
    } catch (error) { reject(error); }
  };

  const position = (pose) => new Vector3().fromArray(pose);
  const rotation = (pose) => new Quaternion().fromArray(pose, 3).normalize();
  function place(object, pose) {
    object.position.copy(position(pose));
    object.quaternion.copy(rotation(pose));
    if (!object.parent) return;
    const turn = object.parent.getWorldQuaternion(new Quaternion()).invert();
    object.parent.worldToLocal(object.position);
    object.quaternion.premultiply(turn);
    object.updateWorldMatrix(false, true);
  }

  function find(id, at) {
    if (!id) return;
    if (names.has(id)) return names.get(id);
    const { area } = game;
    let object;
    try { object = area.find(id); }
    catch {
      const tag = /^(.*)#\d+$/.exec(id)?.[1];
      if (tag) {
        const used = new Set(names.values());
        const props = area.physics.props.filter((prop) =>
          (prop.tag || 'prop') === tag && !area.recordingName(prop) && !used.has(prop));
        const handles = tag === 'handle' ? area.handles.filter((part) =>
          !area.recordingName(part) && !used.has(part) && part.position) : [];
        const candidates = [...props, ...handles];
        if (at) {
          const gap = (candidate) => at.distanceTo(candidate.mesh?.getWorldPosition(new Vector3()) ?? candidate.position());
          candidates.sort((a, b) => gap(a) - gap(b));
        }
        if (at || candidates.length === 1) object = candidates[0];
        if (candidates.length > 1 && object) warnings.add(id + ' matched to nearest unnamed model');
      }
      if (!object) warnings.add(id + ' has no model in this area state');
    }
    if (object) names.set(id, object);
    return object;
  }

  function setPart(part, value, active) {
    if (!part || !Number.isFinite(value)) return;
    if (part.setPosition) part.setPosition(value);
    else if (part instanceof Screw) { part.in = value; part.show(); }
    else if (part instanceof Button) {
      part.on = Boolean(value);
      part.cap.position.z = active ? 0 : part.rest;
    } else if (part instanceof Tie) {
      part.wound = value;
      part.coils.forEach((coil, i) => { coil.visible = value > i + 0.3; });
    }
  }

  function picture() {
    draw(game.area.scene, camera);
    return renderer.domElement.toDataURL('image/jpeg', 0.93);
  }

  window.playFrame = async (frame, state) => {
    if (visit !== frame.visit) {
      if (visit !== -1 || game.area.id !== frame.area) {
        game.progress.assume(frame.area);
        await game.load(frame.area);
      }
      visit = frame.visit;
      names.clear();
      warnings.clear();
      for (const hand of Object.values(hands)) game.area.scene.add(hand.hold);
    }
    if (frame.rig) place(player.rig, frame.rig);
    player.rig.visible = false;
    for (const [id, entry] of state.parts) {
      const part = find(id, entry.at && position(entry.at));
      setPart(part, entry.value, Object.keys(hands).some((side) => frame[side].part === id));
    }
    for (const [id, pose] of state.props) {
      const prop = find(id, position(pose));
      if (prop?.mesh) place(prop.mesh, pose);
    }
    for (const [side, hand] of Object.entries(hands)) {
      const sample = frame[side];
      hand.hold.visible = !!sample.drawn;
      if (!sample.drawn) continue;
      const { grip, trigger, buttons, drawn, controller } = sample;
      place(hand.hold, controller ?? drawn);
      const prop = find(sample.held, sample.heldPose && position(sample.heldPose));
      hand.carrying = prop?.mesh ? { prop } : null;
      hand.grip = sample.part ? { fist: true } : null;
      hand.source = { gamepad: { buttons: Array.from({ length: 6 }, (_, i) => ({
        value: i === 0 ? trigger ?? 0 : i === 1 ? grip ?? 0 : 0, touched: Boolean(buttons & (1 << i)),
      })) } };
      hand.bend(1);
      place(hand.look, drawn);
    }

    return new Promise((resolve, reject) => {
      exposure = { resolve, reject, capture: () => {
        camera.far = player.camera.far;
        camera.fov = fov;
        camera.updateProjectionMatrix();
        place(camera, frame.head);
        const viewer = picture();
        const close = {};
        for (const side of state.busy) {
          const sample = frame[side];
          const hand = position(sample.drawn);
          const prop = names.get(sample.held), part = names.get(sample.part);
          const anchor = prop?.mesh?.getWorldPosition(new Vector3()) ?? part?.position?.();
          closeView(camera, position(frame.head), hand, anchor, rotation(sample.drawn), side);
          close[side] = picture();
        }
        return { viewer, close, warnings: [...warnings] };
      } };
    });
  };
}

// Unity's only V8 adapter. The browser and the Node host use the original object API.
(() => {
  const native = CS.CraterLake.UnityCalls;
  const shared = new Float64Array(globalThis.craterShared);
  delete globalThis.craterShared;
  const readPose = (at) => ({ position: shared.subarray(at + 1, at + 4),
    orientation: shared.subarray(at + 4, at + 8) });
  const head = readPose(0);
  const controller = (at) => ({
    grip: readPose(at), aim: readPose(at + 8), axes: shared.subarray(at + 16, at + 18),
    buttons: Array.from({ length: 6 }, (_, i) => ({
      get value() { return shared[at + 18 + i * 2]; },
      get pressed() { return !!(shared[at + 19 + i * 2] & 1); },
      get touched() { return !!(shared[at + 19 + i * 2] & 2); },
    })),
  });
  const hands = [controller(8), controller(38)];
  const sideNames = ['left', 'right'];
  const activeHands = hands.map(({ axes, buttons }) => ({ axes, buttons, grip: null, aim: null }));
  const input = { head: null, left: null, right: null };
  const pending = new Map();
  const structures = new Map();
  const sameStructure = (a, b) => a && a.parent === b.parent && a.name === b.name && a.kind === b.kind &&
    a.order === b.order && a.shape === b.shape && a.held === b.held && a.castShadow === b.castShadow &&
    a.receiveShadow === b.receiveShadow && a.roadsideFirstIndex === b.roadsideFirstIndex &&
    !!a.light === !!b.light && !!a.morph === !!b.morph && a.materials?.length === b.materials?.length &&
    (!a.materials || a.materials.every((id, i) => id === b.materials[i]));
  let requestID = 0;
  globalThis.craterResolve = (id, value, error) => {
    const request = pending.get(id);
    pending.delete(id);
    if (error) request.reject(new Error(error));
    else request.resolve(value);
  };
  const request = (kind, file, bytes = null) => new Promise((resolve, reject) => {
    const id = ++requestID;
    pending.set(id, { resolve, reject });
    native.Request(id, kind, file?.replace(/^\/+/, '') ?? null, bytes);
  });
  const send = (kind, id, value) => {
    const blobs = [];
    const json = JSON.stringify(value, (_, item) => {
      if (ArrayBuffer.isView(item)) {
        blobs.push(item.buffer.slice(item.byteOffset, item.byteOffset + item.byteLength));
        return { given: true, blob: blobs.length - 1, type: item.constructor.name };
      }
      if (item instanceof ArrayBuffer) {
        blobs.push(item);
        return { given: true, blob: blobs.length - 1, type: 'Uint8Array' };
      }
      if (item && typeof item === 'object' && !Array.isArray(item)) return { given: true, ...item };
      return item === Infinity ? 2147483647 : item;
    });
    for (const blob of blobs) native.Blob(blob);
    native.Resource(kind, id, json);
  };
  const host = {
    now: () => native.Now(),
    options: () => JSON.parse(native.Options()).rows,
    setOption: (id, value) => native.SetOption(id, value),
    stats: () => native.Stats(),
    quit: () => native.Quit(),
    fetch: (file) => request(0, file),
    image: async (asset) => {
      const [width, height] = (await request(1, typeof asset === 'string' ? asset : null, asset.bytes ?? null)).split(',').map(Number);
      return { width, height };
    },
    audioClip: async (file) => {
      const audio = await request(2, file);
      if (!audio) return null;
      if (typeof audio === 'number') return { duration: audio };
      const data = new Float32Array(audio);
      return { duration: data[0], sampleRate: data[1], samples: data.subarray(2) };
    },
    read: (key) => native.Read(key),
    save: (key, value) => native.Save(key, value),
    audioStart: (id, sound) => send(4, id, { ...sound, follow: sound.object }),
    audioSet: (id, loud, pitch, wall) => native.AudioSet(id, loud, pitch, wall),
    audioStop: (id, fade) => native.AudioStop(id, fade),
    audioRelease: (id) => native.AudioRelease(id),
    audioShelter: (part, quiet) => native.AudioShelter(part, quiet),
    buzz: (hand, strength, ms) => native.Buzz(hand === 'left', strength, ms),
    fade: (opacity) => native.Fade(opacity),
    shape: (id, data) => send(0, id, data),
    material: (id, data) => send(1, id, data),
    picture: (id, { file, drawing, ...data }) => send(2, id, {
      ...data, path: typeof file === 'string' ? file.replace(/^\/+/, '') : null, bytes: file?.bytes,
      drawing: drawing?.map(([op, ...args]) => ({
        op, key: op === 'set' ? args[0] : null,
        text: args.find((value, i) => typeof value === 'string' && (op !== 'set' || i > 0)),
        points: args.filter((value) => typeof value === 'number'),
      })),
    }),
    environment: (value) => send(5, 0, value),
    night: (values, light, side) => send(9, 0, { values, light, side }),
    release: (shapes, materials, pictures) => send(6, 0, { shapes, materials, pictures }),
    audioForget: (file) => send(7, 0, { file: file.replace(/^\/+/, '') }),
    renderPicture: (id, view) => send(8, id, view),
    scene({ added, updated, removed, ids, matrices, visible }) {
      for (const id of removed) structures.delete(id);
      for (const node of added) if (node.light || node.morph) structures.set(node.id, node);
      const structural = [];
      const dynamic = [];
      for (const node of updated) {
        if (!node.instances && !node.skin && (node.light || node.morph) && sameStructure(structures.get(node.id), node))
          dynamic.push(node);
        else {
          if (node.light || node.morph) structures.set(node.id, node);
          else structures.delete(node.id);
          structural.push(node);
        }
      }
      if (added.length || structural.length || removed.length)
        send(3, 0, { added, updated: structural, removed: [...removed] });
      if (72 + ids.length * 18 > shared.length) throw new RangeError('Unity scene packet is full');
      for (let i = 0, at = 72; i < ids.length; i++, at += 18) {
        shared[at] = ids[i];
        shared[at + 1] = visible[i];
        for (let j = 0; j < 16; j++) shared[at + 2 + j] = matrices[i * 16 + j];
      }
      let at = 72 + ids.length * 18;
      for (const { id, light, morph } of dynamic) {
        if (at + 2 + (light ? 15 : morph.length) > shared.length) throw new RangeError('Unity scene packet is full');
        shared[at++] = id;
        shared[at++] = light ? -1 : morph.length;
        if (light) {
          shared[at++] = light.intensity ?? 0;
          shared[at++] = light.distance ?? 0;
          shared[at++] = light.angle ?? 0;
          shared[at++] = light.penumbra ?? 0;
          shared[at++] = light.target ?? 0;
          for (let i = 0; i < 3; i++) shared[at++] = light.color[i] ?? 0;
          for (let i = 0; i < 3; i++) shared[at++] = light.ground?.[i] ?? 0;
          shared[at++] = +!!light.targetPosition;
          for (let i = 0; i < 3; i++) shared[at++] = light.targetPosition?.[i] ?? 0;
        } else {
          shared.set(morph, at);
          at += morph.length;
        }
      }
      native.Commit(ids.length, at);
    },
  };
  globalThis.craterStart = (proof) => {
    CraterLake.start(host, proof ? 'roadside' : undefined, !proof).then(
      () => native.Ready(), (error) => native.Failed(error.stack ?? String(error)));
  };
  globalThis.craterFrame = () => {
    input.head = shared[0] ? head : null;
    for (let i = 0; i < hands.length; i++) {
      const at = 8 + i * 30;
      const hand = activeHands[i];
      hand.grip = shared[at] ? hands[i].grip : null;
      hand.aim = shared[at + 8] ? hands[i].aim : null;
      input[sideNames[i]] = hand.grip || hand.aim ? hand : null;
    }
    CraterLake.frame(1 / 72, input, shared[68], shared[69], !!shared[70]);
  };
  globalThis.craterStop = () => { CraterLake.stop().catch((error) => native.Failed(String(error))); };
  globalThis.craterTest = () => {
    const take = (view) => new Promise((resolve) => {
      globalThis.craterCaptured = resolve;
      native.Capture(JSON.stringify(view));
    });
    CraterLake.test(take).then(async (result) => {
      native.TestResult(JSON.stringify(result));
      try {
        await CraterLake.scenePictures(take, (scene, error) => native.PictureWarning(scene + ': ' + error));
      } finally {
        native.ScenePicturesFinished();
      }
    }).catch((error) => native.Failed(error.stack ?? String(error)));
  };
})();

// Give each game session its own module state.
function createGame(boot, testing) {
  let active;
  async function start(host, area, startScreen) {
    if (active) throw new Error('CraterLake is already running');
    const session = active = {};
    session.ready = boot(host).then(async ({ create }) => {
      const game = await create(area, startScreen);
      session.game = game;
      return game;
    });
    try {
      await session.ready;
    } catch (error) {
      if (active === session) active = undefined;
      throw error;
    }
  }
  function frame(dt, input, displayDt, displayFrames, shown) {
    if (active && !active.stopped) active.game?.frame(dt, input, displayDt, undefined, displayFrames, shown);
  }
  async function stop() {
    const session = active;
    if (!session) return;
    session.stopped ??= session.ready.then((game) => game.stop()).finally(() => {
      if (active === session) active = undefined;
    });
    return session.stopped;
  }
  const api = { start, frame, stop };
  if (testing) {
    api.test = (picture) => active.game.test(picture);
    api.scenePictures = (picture, failed) => active.game.scenePictures(picture, failed);
    api.testAreas = (onSample) => active.game.testAreas(onSample);
  }
  return Object.freeze(api);
}

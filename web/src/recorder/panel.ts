import type { Game } from '../engine/game';
import { RecordingClock } from './indicator';
import { Recorder } from './recorder';
import type { FromWorker, ToWorker } from './format';

const tokenKey = 'crater-lake-record-token';

export function recordingPanel(game: Game, automatic: boolean) {
  const panel = document.querySelector<HTMLDetailsElement>('#recording')!;
  const input = panel.querySelector('input[type=password]') as HTMLInputElement;
  const credentials = panel.querySelector<HTMLElement>('#record-credentials')!;
  const paste = panel.querySelector<HTMLButtonElement>('#record-paste')!;
  const save = panel.querySelector<HTMLButtonElement>('#record-save')!;
  const forget = panel.querySelector<HTMLButtonElement>('#record-forget')!;
  const download = panel.querySelector<HTMLButtonElement>('#record-download')!;
  const status = panel.querySelector('output')!;
  let token = '';
  try {
    token = localStorage.getItem(tokenKey) ?? '';
  } catch { /* Storage can be disabled in a private window. */ }
  let worker: Worker | undefined;
  let last: Extract<FromWorker, { kind: 'status' }> = { kind: 'status', waiting: 0 };
  let message = '';
  let candidate = '';
  let local = true;
  const clock = new RecordingClock(game.player.camera);
  /** Stopped in the game, and the player has not been told yet whether it arrived. */
  let awaited = false;
  let sentBefore: number | undefined;
  panel.open = !!token;

  function show() {
    credentials.hidden = !!token;
    forget.hidden = !token;
    download.hidden = !!token;
    const ready = token ? 'Ready to publish to public play-logs' : 'Recording is off';
    status.textContent = [
      message || last.problem || ready,
      last.waiting ? `${last.waiting} ${last.waiting === 1 ? 'part' : 'parts'} waiting` : '',
      last.lastSent ? 'Last sent ' + new Date(last.lastSent).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    ].filter(Boolean).join(' · ');
  }

  function receive({ data }: MessageEvent<FromWorker>) {
    if (data.kind === 'status') {
      last = data;
      if (awaited && data.lastSent !== sentBefore) {
        awaited = false;
        game.toast('Recording sent', 4);
      } else if (awaited && data.problem) {
        awaited = false;
        game.toast(`Recording kept on the headset. ${data.problem}`, 8);
      }
    }
    if (data.kind === 'validated') {
      save.disabled = false;
      message = data.problem ?? '';
      if (!data.problem) {
        try {
          localStorage.setItem(tokenKey, candidate);
          token = candidate;
          send({ kind: 'token', token });
        } catch { message = 'This browser could not save the token.'; }
      }
      candidate = '';
    }
    if (data.kind === 'download') {
      download.disabled = false;
      message = data.problem ?? '';
      if (data.file) {
        const url = URL.createObjectURL(data.file);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'crater-lake-recordings.zip';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    }
    show();
  }

  function send(data: ToWorker) {
    try {
      if (!worker) {
        worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = receive;
        worker.onerror = (event) => {
          event.preventDefault();
          message = 'The recording worker could not run.';
          save.disabled = download.disabled = false;
          show();
        };
        if (data.kind !== 'token') worker.postMessage({ kind: 'token', token });
      }
      worker.postMessage(data);
    } catch {
      message = 'The browser could not send data to the recording worker.';
      save.disabled = download.disabled = false;
      show();
    }
  }

  paste.onclick = async () => {
    try {
      input.value = (await navigator.clipboard.readText()).replace(/\s/g, '');
      input.focus();
      message = '';
    } catch { message = 'Clipboard access is unavailable. Paste into the token field.'; }
    show();
  };
  save.onclick = () => {
    candidate = input.value.replace(/\s/g, '');
    input.value = '';
    if (!candidate || !/^[A-Za-z0-9_-]+$/.test(candidate)) {
      message = 'Enter a repository access token.';
      candidate = '';
      show();
      return;
    }
    save.disabled = true;
    message = 'Checking repository access…';
    show();
    send({ kind: 'validate', token: candidate });
  };
  forget.onclick = () => {
    try {
      localStorage.removeItem(tokenKey);
      token = message = '';
      send({ kind: 'token', token: '' });
    } catch { message = 'This browser could not forget the saved token.'; }
    show();
  };
  download.onclick = () => { download.disabled = true; send({ kind: 'download' }); };
  panel.ontoggle = () => { if (panel.open && !worker) send({ kind: 'token', token }); };
  if (token || automatic) send({ kind: 'token', token });
  show();

  const error = (text: string) => game.recorder?.event('error', null, text);
  addEventListener('error', (event) => error(event.error?.stack ?? event.message ?? 'Resource error'), true);
  addEventListener('unhandledrejection', (event) => error(String(event.reason?.stack ?? event.reason)));
  addEventListener('online', () => { if (worker) send({ kind: 'retry' }); });
  function start() {
    // What was recorded before a token was saved is sent once there is one.
    local = automatic || !token;
    game.recorder = new Recorder(game, automatic, send);
    for (const hand of game.player.hands) hand.pulse(0.65, 300);
    game.toast(local ? 'Recording: kept on this device' : 'Recording', 4);
    game.sound.play('radio_on', undefined, 1, 0.5);
    clock.start();
    game.recordingRate(game.recorder.rate);
  }

  function stop(feedback = false) {
    const recorder = game.recorder;
    if (!recorder) return;
    if (feedback) {
      game.toast(local ? 'Recording stopped: kept on this device' : 'Recording stopped: sending it', 4);
      game.sound.play('radio_off', undefined, 1, 0.5);
      awaited = !local;
      sentBefore = last.lastSent;
      for (const hand of game.player.hands) {
        const source = hand.source;
        hand.pulse(0.6, 40);
        setTimeout(() => { if (hand.source === source) hand.pulse(0.6, 40); }, 95);
      }
    }
    recorder.finish();
    game.recorder = null;
    clock.stop();
    game.recordingRate(game.rate);
  }

  function leavePage() {
    game.recorder?.visibility(true);
    stop();
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) leavePage(); });
  addEventListener('pagehide', leavePage);

  return {
    enter() { if (automatic) start(); },
    stop,
    toggle() { if (game.recorder) stop(true); else start(); },
    showClock: () => clock.update(),
  };
}

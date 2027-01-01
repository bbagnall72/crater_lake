import { archive } from './download';
import { recordingPath, type FromWorker, type ToWorker } from './format';
import { count, keep, kept, pending, recording, sent } from './storage';
import { GitHub, UploadProblem, type Destination } from './upload';

const send = (message: FromWorker) => postMessage(message);
let destination: Destination | undefined;
let retry: number | undefined;
let blocked = false;
let uploading = false;
let uploadAgain = false;
let lastSent: number | undefined;
let problem: string | undefined;
let storageProblem: string | undefined;
const secrets = new Set<string>();
const encode = (row: unknown) => JSON.stringify(row, (_, value) => {
  if (typeof value !== 'string') return value;
  for (const token of secrets) value = value.replaceAll(token, '[redacted]');
  return value;
});

let reading: Promise<void> = Promise.resolve();
let lines: string[] = [];
const active = new Map<string, () => void>();
const sessionLock = (session: string) => 'crater-lake-recording:' + session;

function begin(session: string) {
  if (!navigator.locks) {
    active.set(session, () => {});
    return;
  }
  return new Promise<void>((ready, failed) => {
    void navigator.locks.request(sessionLock(session), () => new Promise<void>((release) => {
      active.set(session, release);
      ready();
    })).catch(failed);
  });
}

async function status() {
  send({ kind: 'status', waiting: await count(), lastSent, problem: storageProblem ?? problem });
}

async function upload() {
  if (blocked || retry !== undefined || !destination) return;
  if (uploading) { uploadAgain = true; return; }
  uploading = true;
  const drain = async () => {
    const target = destination;
    const uploadSession = async (session: string) => {
      const parts = await recording(session);
      if (!parts.length || !target || target !== destination) return;
      try {
        await target.put(session, parts);
      } catch (error) {
        if (target !== destination) return;
        const failure = error instanceof UploadProblem ? error : new UploadProblem('Upload failed. Parts are kept here.', 5000);
        problem = failure.message;
        blocked = !Number.isFinite(failure.wait);
        if (!blocked) retry = self.setTimeout(() => { retry = undefined; void upload(); }, failure.wait);
        return;
      }
      await sent(parts);
      lastSent = Date.now();
      problem = undefined;
      await status();
    };
    for (const session of await pending()) {
      if (target !== destination || blocked || retry !== undefined) break;
      if (active.has(session)) continue;
      if (navigator.locks) {
        await navigator.locks.request(sessionLock(session), { ifAvailable: true }, (lock) => lock && uploadSession(session));
      } else await uploadSession(session);
    }
    await status();
  };
  try {
    if (navigator.locks) await navigator.locks.request('crater-lake-recording-upload', drain);
    else await drain();
  } catch {
    send({ kind: 'status', waiting: 0, lastSent, problem: 'Could not read recordings kept in this browser.' });
  } finally {
    uploading = false;
    if (uploadAgain) { uploadAgain = false; void upload(); }
  }
}

async function collect(message: Extract<ToWorker, { kind: 'rows' }>) {
  const { header } = message;
  for (const row of message.rows) lines.push(encode(row));
  if (!message.close) return;
  const contents = new Blob([encode(header) + '\n', lines.join('\n'), '\n']);
  const compressed = new Response(contents.stream().pipeThrough(new CompressionStream('gzip')));
  const bytes = new Uint8Array(await compressed.arrayBuffer());
  const session = recordingPath(header);
  const part = String(header.part).padStart(3, '0');
  lines = [];
  await keep({ name: `${session}/${part}.jsonl.gz`, bytes, local: message.local, shared: message.local ? undefined : session });
  storageProblem = undefined;
  await status();
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  switch (data.kind) {
    case 'token':
      clearTimeout(retry);
      retry = undefined;
      problem = undefined;
      blocked = false;
      if (data.token) secrets.add(data.token);
      destination?.stop();
      destination = data.token ? new GitHub(data.token) : undefined;
      void upload();
      void status().catch(() => send({ kind: 'status', waiting: 0, problem: 'This browser could not open recording storage.' }));
      break;
    case 'retry':
      if (problem?.startsWith('Offline')) {
        clearTimeout(retry);
        retry = undefined;
        void upload();
      }
      break;
    case 'validate':
      secrets.add(data.token);
      void new GitHub(data.token).validate().then(
        () => send({ kind: 'validated' }),
        (error) => send({ kind: 'validated', problem: error instanceof UploadProblem ? error.message : 'Could not check repository access.' }),
      );
      break;
    case 'begin':
      reading = reading.then(() => begin(data.session)).catch(() => {
        storageProblem = 'The browser could not reserve this recording.';
      });
      break;
    case 'finish':
      reading = reading.then(() => {
        active.get(data.session)?.();
        active.delete(data.session);
        void upload();
      });
      break;
    case 'rows':
      reading = reading.then(() => collect(data)).catch(() => {
        lines = [];
        storageProblem = 'The browser could not keep a recording part.';
        void status().catch(() => send({ kind: 'status', waiting: 0, problem: storageProblem }));
      });
      break;
    case 'download':
      void reading.then(kept).then((parts) => send(parts.length
        ? { kind: 'download', file: archive(parts) }
        : { kind: 'download', problem: 'There are no kept recordings.' }),
      () => send({ kind: 'download', problem: 'Could not read kept recordings.' }));
      break;
  }
};

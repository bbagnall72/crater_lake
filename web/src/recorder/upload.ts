import type { Part } from './storage';

const repository = 'https://api.github.com/repos/bbagnall72/crater_lake';
const branch = '/git/ref/heads/main';

export class UploadProblem extends Error {
  constructor(message: string, readonly wait = Infinity) { super(message); }
}

export interface Destination {
  put(session: string, parts: Part[]): Promise<void>;
  stop(): void;
}

export class GitHub implements Destination {
  private connection = new AbortController();

  constructor(private token: string) {}

  stop() { this.connection.abort(); }

  private async request(path: string, method = 'GET', data?: object) {
    try {
      return await fetch(repository + path, {
        method, redirect: 'error', cache: 'no-store', signal: this.connection.signal,
        headers: {
          Authorization: 'Bearer ' + this.token, Accept: 'application/vnd.github+json',
          ...(data && { 'Content-Type': 'application/json' }),
        },
        body: data && JSON.stringify(data),
      });
    } catch {
      throw new UploadProblem('Offline or the repository could not be reached. Recordings are kept here.', 5000);
    }
  }

  private check(response: Response) {
    if (response.ok) return;
    const { status, headers } = response;
    const retry = headers.get('Retry-After');
    const reset = headers.get('X-RateLimit-Reset');
    if (status === 429 || status === 403 && (retry || headers.get('X-RateLimit-Remaining') === '0')) {
      const seconds = Number(retry);
      const until = retry ? (Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retry) - Date.now())
        : reset ? Number(reset) * 1000 - Date.now() : 60000;
      throw new UploadProblem('Upload limit reached. Recordings are kept here while waiting.', Math.max(1000, until || 60000));
    }
    if (status === 401) throw new UploadProblem('The token was rejected. Save a new token to send kept recordings.');
    if (status === 403 || status === 404) throw new UploadProblem('The token needs write access to crater_lake and permission to update main.');
    throw new UploadProblem('The repository could not accept the recording. It is kept here for retry.', 5000);
  }

  private async object(path: string, method = 'GET', data?: object) {
    const response = await this.request(path, method, data);
    this.check(response);
    return response.json();
  }

  async validate() {
    const details = await this.object('');
    if (details.permissions?.push !== true) throw new UploadProblem('This token does not show write access to crater_lake.');
  }

  private async blob(bytes: Uint8Array<ArrayBuffer>) {
    let binary = '';
    for (let start = 0; start < bytes.length; start += 8192) {
      binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
    }
    const { sha } = await this.object('/git/blobs', 'POST', { content: btoa(binary), encoding: 'base64' });
    return sha as string;
  }

  private async head() {
    const { object } = await this.object(branch);
    return object.sha as string;
  }

  async put(session: string, parts: Part[]) {
    const folder = 'play-logs/' + session;
    const files: { path: string; mode: string; type: string; sha: string }[] = [];
    for (const part of parts) {
      files.push({ path: 'play-logs/' + part.name, mode: '100644', type: 'blob', sha: await this.blob(part.bytes) });
    }
    const date = session.slice(0, 10);
    const time = session.slice(11, 17).match(/../g)!.join(':');
    for (let attempt = 0; attempt <= 6; attempt++) {
      const head = await this.head();
      // An earlier PATCH can reach main even if its response never reaches this browser.
      const existing = await this.request('/contents/' + folder + '?ref=' + head);
      if (existing.ok) {
        const filesOnMain: { path: string; sha: string }[] = await existing.json();
        if (Array.isArray(filesOnMain) && files.every((file) =>
          filesOnMain.some((saved) => saved.path === file.path && saved.sha === file.sha))) return;
        throw new UploadProblem('A different recording already uses this path. This recording is kept here.');
      }
      if (existing.status !== 404) this.check(existing);
      const base = await this.object('/git/commits/' + head);
      const tree = await this.object('/git/trees', 'POST', { base_tree: base.tree.sha, tree: files });
      const commit = await this.object('/git/commits', 'POST', {
        message: `Play recording ${date} ${time} [skip ci]`, tree: tree.sha, parents: [head],
      });
      const updated = await this.request('/git/refs/heads/main', 'PATCH', { sha: commit.sha, force: false });
      if (updated.ok) return;
      if (updated.status !== 409 && updated.status !== 422) this.check(updated);
      if (await this.head() === head) {
        throw new UploadProblem('The repository refused the update to main. Check its branch rules. This recording is kept here.');
      }
      if (attempt < 6) await new Promise((done) => setTimeout(done, 250 * 2 ** attempt));
    }
    throw new UploadProblem('Main kept moving. This recording is kept here for the next visit.');
  }
}

import { get, list, readRecording } from './recording.mjs';
import { summarize } from './summary.mjs';

try {
  const [command, input, from, to, count = '5', ...extra] = process.argv.slice(2);
  if (command === 'list' && !input) console.log(list());
  else if (command === 'get' && input && from === undefined) console.log(get(input));
  else if (command === 'sum' && input && from === undefined) console.log(summarize(readRecording(input)));
  else if (command === 'show' && input && from?.trim() && to?.trim() && !extra.length) {
    const [start, end, pictures] = [Number(from), Number(to), Number(count)];
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start ||
      !Number.isInteger(pictures) || pictures < 1 || pictures > 30) {
      throw new Error('Use 0 <= from <= to and 1–30 pictures.');
    }
    const { show } = await import('./show.mjs');
    await show(readRecording(input), start, end, pictures);
  } else throw new Error('Usage: node tools/play/play.mjs list | get <session> | sum <recording> | show <recording> <from s> <to s> [n pictures]');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

// Keep third-party outages and rate limits separate from the release gate.
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const html = readFileSync('index.html', 'utf8');
const urls = new Set([...html.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/gi)]
  .map(match => match[1].replaceAll('&amp;', '&')));
const run = promisify(execFile);
await Promise.all([...urls].map(async url => {
  try {
    const {stdout} = await run('curl', [
      '--silent', '--show-error', '--location', '--max-redirs', '5', '--max-time', '25',
      '--proto', '=https', '--output', '/dev/null', '--write-out', '%{http_code}', url
    ]);
    console.log(stdout, url);
    if (stdout === '429') {
      // Do not retry or classify rate limiting as evidence of a broken URL.
      console.warn('::warning::HTTP 429, link check inconclusive: ' + url);
    } else if (Number(stdout) >= 400) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(url, err.message);
    process.exitCode = 1;
  }
}));

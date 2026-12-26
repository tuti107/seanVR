// Starts the dev server if needed and prints the URL to open on the Quest.
import { execFileSync, spawnSync } from 'node:child_process';

const LISTEN_PORT = 8443; // Keep in step with quest-setup.ps1.

const devStatus = () => {
  const { stdout } = spawnSync('npx', ['iwsdk', 'dev', 'status'], {
    encoding: 'utf8',
  });
  try {
    return JSON.parse(stdout).data.state;
  } catch {
    return null;
  }
};

if (!devStatus()?.running) {
  console.log('開発サーバーを起動しています…');
  const up = spawnSync('npx', ['iwsdk', 'dev', 'up', '--no-open'], {
    encoding: 'utf8',
  });
  if (up.status !== 0) {
    console.error(up.stdout, up.stderr);
    process.exit(1);
  }
}

// The address of the adapter Windows uses to reach the router.
const ip = execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    '(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1).IPv4Address.IPAddress',
  ],
  { encoding: 'utf8' },
).trim();
if (!ip) {
  console.error('Windows の Wi-Fi の IP アドレスが見つかりません。');
  process.exit(1);
}

const url = `https://${ip}:${LISTEN_PORT}`;
let status = '';
for (let i = 0; i < 5 && status !== '200'; i++) {
  status = spawnSync(
    'curl.exe',
    ['-sk', '-m', '3', '-o', 'NUL', '-w', '%{http_code}', url],
    { encoding: 'utf8', cwd: '/mnt/c' },
  ).stdout;
}
if (status !== '200') {
  console.error(
    `${url} に接続できません。\n初回は npm run quest:setup を実行してください。`,
  );
  process.exit(1);
}

console.log(`
Quest のブラウザで開いてください:

    ${url}

終了するとき: npm run dev:down`);

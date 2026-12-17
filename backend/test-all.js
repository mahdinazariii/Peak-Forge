/* Unified test runner for Peak-Forge (unit + API + auth + social + journey) */
const { spawn } = require('child_process');
const path = require('path');

const SUITES = [
  'test-unit.js',
  'test-auth.js',
  'test-chat.js',
  'test-coach.js',
  'test-social.js',
  'test-journey.js',
];

async function isServerAlive() {
  try {
    const res = await fetch('http://localhost:3000/api/health');
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerAlive()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function runNodeScript(script) {
  return new Promise((resolve) => {
    console.log(`\n=== Running ${script} ===`);
    const child = spawn(process.execPath, [path.join(__dirname, script)], {
      cwd: __dirname,
      stdio: 'inherit',
    });
    child.on('exit', (code) => resolve(code || 0));
  });
}

(async () => {
  let serverProc = null;
  const alreadyRunning = await isServerAlive();

  if (!alreadyRunning) {
    console.log('Starting local test server on http://localhost:3000 ...');
    serverProc = spawn(process.execPath, [path.join(__dirname, 'src', 'server.js')], {
      cwd: __dirname,
      stdio: 'ignore',
    });
    const ready = await waitForServer();
    if (!ready) {
      console.error('Failed to start backend server for tests.');
      serverProc.kill();
      process.exit(1);
    }
  } else {
    console.log('Using running server on http://localhost:3000 ...');
  }

  const results = [];
  for (const suite of SUITES) {
    const code = await runNodeScript(suite);
    results.push({ suite, ok: code === 0 });
  }

  if (serverProc) {
    serverProc.kill();
  }

  console.log('\n=== Test Summary ===');
  let allOk = true;
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.suite}`);
    if (!r.ok) allOk = false;
  }
  process.exit(allOk ? 0 : 1);
})();

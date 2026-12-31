// Starts scripts/serve-out.mjs for Stage A ./out, runs Playwright with PLAYWRIGHT_BASE_URL,
// and cleanly stops the server via Node (avoids Windows webServer taskkill hangs).
import { spawn } from "node:child_process";
import path from "node:path";

const port = Number(process.env.PLAYWRIGHT_PORT || 4173);
const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;
const baseUrl = externalBaseUrl || `http://127.0.0.1:${port}`;
const extraArgs = process.argv.slice(2);
const playwrightBin = path.resolve(
  process.cwd(),
  "node_modules",
  "@playwright",
  "test",
  "cli.js",
);

async function waitForServer(url, timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // Wait for server socket to bind.
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for static server at ${url}`);
}

let serverProc = null;
try {
  if (!externalBaseUrl) {
    serverProc = spawn(
      process.execPath,
      [path.resolve(process.cwd(), "scripts", "serve-out.mjs"), String(port)],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    await waitForServer(`${baseUrl}/`);
  }

  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [playwrightBin, "test", ...extraArgs],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          PLAYWRIGHT_BASE_URL: baseUrl,
        },
      },
    );
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });

  process.exitCode = exitCode;
} finally {
  if (serverProc && !serverProc.killed) {
    serverProc.kill("SIGKILL");
  }
}

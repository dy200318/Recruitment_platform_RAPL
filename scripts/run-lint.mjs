// Runs ESLint CLI directly using .eslintrc.json (replaces deprecated `next lint`).
// Works identically on Windows, macOS, and Linux CI with zero extra dependencies.
import { spawnSync } from "node:child_process";
import path from "node:path";

const eslintBin = path.resolve(
  process.cwd(),
  "node_modules",
  "eslint",
  "bin",
  "eslint.js",
);

const args = [
  eslintBin,
  ".",
  "--ext",
  ".ts,.tsx,.mjs",
  "--max-warnings=0",
  ...process.argv.slice(2),
];

const res = spawnSync(process.execPath, args, {
  stdio: "inherit",
  env: {
    ...process.env,
    ESLINT_USE_FLAT_CONFIG: "false",
  },
});

if (res.error) {
  console.error(res.error);
  process.exit(1);
}
process.exit(res.status ?? 1);

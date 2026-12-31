// Zero-dependency HTTP smoke check for Stage A / Stage B deployments.
// Usage:
//   node scripts/smoke-check.mjs https://recruitment-platform-rapl.onrender.com
//   node scripts/smoke-check.mjs https://recruitment-platform-rapl.onrender.com --stage-b

const args = process.argv.slice(2);
const checkStageB = args.includes("--stage-b");
const urlArg = args.find((arg) => !arg.startsWith("--"));
const baseUrl = (urlArg || "http://localhost:3000").replace(/\/+$/, "");

const routes = [
  "/",
  "/dashboard/",
  "/jobs/",
  "/candidates/",
  "/reports/",
  "/portal/",
  "/portal/login/",
  "/login/",
  "/admin/",
];

const EXPECTED_HEADERS = [
  ["x-content-type-options", "nosniff"],
  ["x-frame-options", "deny"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["strict-transport-security", "max-age="],
  ["content-security-policy", "frame-ancestors 'none'"],
];

let failed = 0;

for (const route of routes) {
  const url = `${baseUrl}${route}`;
  try {
    const res = await fetch(url, { redirect: "follow" });
    const ok = res.status >= 200 && res.status < 400;
    console.log(`${ok ? "PASS" : "FAIL"} ${res.status} ${url}`);
    if (!ok) failed += 1;

    if (checkStageB && route === "/") {
      const poweredBy = res.headers.get("x-powered-by");
      if (poweredBy) {
        console.error(`FAIL header x-powered-by should be absent, got: ${poweredBy}`);
        failed += 1;
      } else {
        console.log("PASS header x-powered-by absent");
      }

      for (const [name, expected] of EXPECTED_HEADERS) {
        const value = (res.headers.get(name) || "").toLowerCase();
        if (!value.includes(expected)) {
          console.error(`FAIL header ${name}: expected substring "${expected}", got "${value || "<missing>"}"`);
          failed += 1;
        } else {
          console.log(`PASS header ${name}`);
        }
      }
    }
  } catch (err) {
    console.error(`FAIL ERR ${url}: ${err instanceof Error ? err.message : String(err)}`);
    failed += 1;
  }
}

if (checkStageB) {
  const apiUrl = `${baseUrl}/api/v1/jobs/`;
  try {
    const res = await fetch(apiUrl, { redirect: "follow" });
    if (res.status !== 200) {
      console.error(`FAIL ${res.status} ${apiUrl}`);
      failed += 1;
    } else {
      const body = await res.json();
      const jobs = Array.isArray(body?.items) ? body.items : null;
      if (!jobs) {
        console.error(`FAIL invalid JSON shape from ${apiUrl} (expected { items: [] })`);
        failed += 1;
      } else {
        const closedJobs = jobs.filter((job) => job?.status && job.status !== "open");
        if (closedJobs.length > 0) {
          console.error(`FAIL ${apiUrl} returned ${closedJobs.length} non-open job(s)`);
          failed += 1;
        } else {
          console.log(`PASS 200 ${apiUrl} (${jobs.length} open jobs, 0 non-open)`);
        }
      }
    }
  } catch (err) {
    console.error(`FAIL ERR ${apiUrl}: ${err instanceof Error ? err.message : String(err)}`);
    failed += 1;
  }
}

if (failed > 0) {
  process.exit(1);
}

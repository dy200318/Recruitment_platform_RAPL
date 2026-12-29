// Zero-dependency HTTP smoke check for Stage A / Stage B deployments.
// Usage: node scripts/smoke-check.mjs https://recruitment-platform-rapl.onrender.com

const baseUrl = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const routes = ["/", "/dashboard/", "/jobs/", "/candidates/", "/portal/", "/login/", "/admin/"];

let failed = 0;
for (const route of routes) {
  const url = `${baseUrl}${route}`;
  try {
    const res = await fetch(url, { redirect: "follow" });
    const ok = res.status >= 200 && res.status < 400;
    console.log(`${ok ? "PASS" : "FAIL"} ${res.status} ${url}`);
    if (!ok) failed += 1;
  } catch (err) {
    console.error(`FAIL ERR ${url}: ${err instanceof Error ? err.message : String(err)}`);
    failed += 1;
  }
}

if (failed > 0) {
  process.exit(1);
}

// Baseline read-only k6 load test (Blueprint p. 14 progression: 100 -> 1,000 VUs).
// Run only against staging or your own approved deployment:
//   BASE_URL=https://recruitment-platform-rapl.onrender.com k6 run tests/load/baseline.k6.js

import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = (__ENV.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

export const options = {
  stages: [
    { duration: "30s", target: 25 },
    { duration: "1m", target: 100 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500", "p(99)<1200"],
  },
};

export default function () {
  const jobsRes = http.get(`${BASE_URL}/jobs/`);
  check(jobsRes, { "jobs status 200": (r) => r.status === 200 });

  const portalRes = http.get(`${BASE_URL}/portal/`);
  check(portalRes, { "portal status 200": (r) => r.status === 200 });

  sleep(1);
}

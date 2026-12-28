import fs from "node:fs";
import path from "node:path";

const action = process.argv[2];
const root = process.cwd();
const srcDir = path.join(root, "templates", "stage-b-api");
const destDir = path.join(root, "app", "api");

if (action === "enable") {
  if (!fs.existsSync(srcDir)) {
    console.error("Missing templates/stage-b-api directory.");
    process.exit(1);
  }
  fs.cpSync(srcDir, destDir, { recursive: true, force: true });
  console.log("Stage B API routes mounted into app/api/. Run with DATA_SOURCE=supabase.");
} else if (action === "disable") {
  if (fs.existsSync(destDir)) {
    fs.rmSync(destDir, { recursive: true, force: true });
  }
  console.log("Removed app/api/ so Stage A static export (DATA_SOURCE=mock) builds cleanly.");
} else {
  console.error("Usage: node scripts/toggle-stage-b-api.mjs <enable|disable>");
  process.exit(1);
}

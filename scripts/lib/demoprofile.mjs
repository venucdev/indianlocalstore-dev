// Gives mobile/eas.json a "demo" build profile that knows where the demo server is, then puts the
// file back as it was. Expo's cloud build doesn't see this computer's environment variables, so the
// server address has to travel inside eas.json.
//
//   node scripts/lib/demoprofile.mjs set http://192.168.1.20:8000/api/v1
//   node scripts/lib/demoprofile.mjs restore
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const easFile = fileURLToPath(new URL("../../mobile/eas.json", import.meta.url));
const backup = `${easFile}.before-demo`;

const [action, apiUrl] = process.argv.slice(2);

if (action === "set") {
  if (!apiUrl?.startsWith("http")) {
    console.error("Give the demo server's API address, e.g. http://192.168.1.20:8000/api/v1");
    process.exit(1);
  }
  // Keep the first backup if a previous run was interrupted before it could restore.
  if (!existsSync(backup)) copyFileSync(easFile, backup);

  const eas = JSON.parse(readFileSync(easFile, "utf8"));
  eas.build.demo = {
    distribution: "internal",
    android: { buildType: "apk" },
    env: { EXPO_PUBLIC_DEMO: "1", EXPO_PUBLIC_API_URL: apiUrl },
  };
  writeFileSync(easFile, `${JSON.stringify(eas, null, 2)}\n`);
} else if (action === "restore") {
  if (existsSync(backup)) renameSync(backup, easFile);
} else {
  console.error("Usage: demoprofile.mjs set <api url> | restore");
  process.exit(1);
}

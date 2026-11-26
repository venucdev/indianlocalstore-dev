// Looks inside an exported app bundle for text that must (or must not) be there.
//
//   node scripts/lib/bundlecheck.mjs <export folder> --absent TEXT [--absent TEXT ...]
//   node scripts/lib/bundlecheck.mjs <export folder> --present TEXT
//
// Hermes stores the app's strings inside bytecode, so the search is done on raw bytes, in the
// encodings strings are kept in. Exits with 1 when a check fails.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const [folder, ...rest] = process.argv.slice(2);
if (!folder || rest.length === 0) {
  console.error("Usage: bundlecheck.mjs <folder> (--absent TEXT | --present TEXT)...");
  process.exit(2);
}

const checks = [];
for (let i = 0; i < rest.length; i += 2) {
  const kind = rest[i];
  const text = rest[i + 1];
  if (!["--absent", "--present"].includes(kind) || !text) {
    console.error(`Don't understand: ${kind} ${text ?? ""}`);
    process.exit(2);
  }
  checks.push({ wantPresent: kind === "--present", text });
}

function files(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const contents = files(folder).map((path) => readFileSync(path));

function found(text) {
  const needles = [Buffer.from(text, "utf8"), Buffer.from(text, "utf16le")];
  return contents.some((content) => needles.some((needle) => content.includes(needle)));
}

let failed = false;
for (const { wantPresent, text } of checks) {
  const isThere = found(text);
  const ok = isThere === wantPresent;
  console.log(`${ok ? "ok  " : "FAIL"} ${wantPresent ? "present" : "absent "} ${text}`);
  if (!ok) failed = true;
}
process.exit(failed ? 1 : 0);

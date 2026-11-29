// Proves the demo is not part of a normal app. It builds the app three ways and looks inside each
// build for text that only demo code contains:
//
//   normal build          -> no demo text at all (this is what goes to the stores)
//   demo build (server)   -> the demo chooser, but not the built-in demo server
//   offline demo build    -> the chooser and the built-in demo server
//
//   node scripts/lib/checkdemo.mjs        (or: npm run checkdemo --workspace mobile)
//
// Each build takes a minute or two. Exits with 1 if any check fails.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const mobile = fileURLToPath(new URL("../../mobile", import.meta.url));
const bundleCheck = fileURLToPath(new URL("./bundlecheck.mjs", import.meta.url));

// Text that exists only in demo code. Each is a user-visible or protocol string, so it survives
// minifying.
const CHOOSER = "Try the demo";
const SERVER = ["demo.invalid", "demo-access:", "Alphonso mangoes just arrived"];
// The start-up crash message only demo builds carry (src/demo/crash-guard.js).
const GUARD = "Demo start-up error";
// The pretend payment sheet (src/demo/DemoPaymentSheet.tsx): demo builds only.
const PAYMENT = "Pretend payment sheet";

const builds = [
  { name: "normal build", env: {}, present: [], absent: [CHOOSER, GUARD, PAYMENT, ...SERVER] },
  {
    name: "demo build (server)",
    env: { EXPO_PUBLIC_DEMO: "1" },
    present: [CHOOSER, GUARD, PAYMENT],
    absent: SERVER,
  },
  {
    name: "offline demo build",
    env: { EXPO_PUBLIC_DEMO_OFFLINE: "1" },
    present: [CHOOSER, GUARD, PAYMENT, ...SERVER],
    absent: [],
  },
];

const scratch = mkdtempSync(join(tmpdir(), "ils-checkdemo-"));
let failed = false;

try {
  for (const build of builds) {
    console.log(`\n== ${build.name} ==`);
    const out = join(scratch, build.name.replace(/\W+/g, "-"));
    // Plain JavaScript (no bytecode) so the text can be searched; the demo code is included or
    // left out by the bundler before bytecode is made, so this shows the same thing.
    const exported = spawnSync(
      "npx",
      ["expo", "export", "--platform", "android", "--no-bytecode", "--clear", "--output-dir", out],
      {
        cwd: mobile,
        stdio: ["ignore", "ignore", "inherit"],
        shell: true,
        env: {
          ...process.env,
          EXPO_PUBLIC_DEMO: "",
          EXPO_PUBLIC_DEMO_OFFLINE: "",
          ...build.env,
        },
      },
    );
    if (exported.status !== 0) {
      console.error(`The ${build.name} could not be built.`);
      failed = true;
      continue;
    }
    const args = [
      bundleCheck,
      out,
      ...build.present.flatMap((text) => ["--present", text]),
      ...build.absent.flatMap((text) => ["--absent", text]),
    ];
    if (spawnSync(process.execPath, args, { stdio: "inherit" }).status !== 0) failed = true;
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

console.log(
  failed ? "\nFAILED: demo code is in the wrong builds." : "\nOK: the demo is only in demo builds.",
);
process.exit(failed ? 1 : 0);

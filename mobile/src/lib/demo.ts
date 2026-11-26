/**
 * The way into everything demo-only. It is `null` in a normal build.
 *
 * Both checks read values fixed at build time, written out in full here so the bundler can see they
 * are false, drop the branch, and never bundle the demo files. Don't move them into a variable or
 * a helper: that would hide the check from the bundler and put the demo code in every build.
 * `npm run checkdemo --workspace mobile` fails if demo code ever ends up in a normal build.
 */
export const demoKit: typeof import("~/demo/kit") | null =
  process.env.EXPO_PUBLIC_DEMO === "1" || process.env.EXPO_PUBLIC_DEMO_OFFLINE === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("~/demo/kit")
    : null;

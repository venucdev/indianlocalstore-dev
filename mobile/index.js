/* eslint-disable @typescript-eslint/no-require-imports -- the demo guard has to be a build-time `require` */
// App entry. The real app starts straight away; the two demo builds first install a small guard so a
// crash at start-up shows its message on screen (a demo build has no console to read it from).
// The condition is written inline so a real build drops the guard completely.
const guard =
  process.env.EXPO_PUBLIC_DEMO === "1" || process.env.EXPO_PUBLIC_DEMO_OFFLINE === "1"
    ? require("./src/demo/crash-guard")
    : null;
void guard;

require("expo-router/entry");

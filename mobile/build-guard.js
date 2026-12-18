// Checks run while Expo reads app.config.ts, so a build meant for real people can't go out
// pointing at the emulator's address or with the demo switched on.
//
// A release build is marked by ILS_RELEASE_BUILD=1 in its mobile/eas.json profile: a profile's env
// is there when the config is read, on this computer and on Expo's servers. EAS_BUILD_PROFILE is
// checked as well, but Expo doesn't provide it when the config is read on this computer.

// Plain JavaScript on purpose: Expo compiles app.config.ts on its own and can't load other .ts files.

const RELEASE_PROFILES = new Set(["production", "preview"]);

/**
 * What is wrong with this build's settings, if it is a release build. Empty when all is well.
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
function releaseBuildProblems(env) {
  const profile = env.EAS_BUILD_PROFILE ?? "release";
  const isRelease = env.ILS_RELEASE_BUILD === "1" || RELEASE_PROFILES.has(profile);
  if (!isRelease) return [];

  const problems = [];
  const api = env.EXPO_PUBLIC_API_URL ?? "";
  if (!api) {
    problems.push(
      `The "${profile}" build has no EXPO_PUBLIC_API_URL, so the app would talk to the emulator's ` +
        `address. Set it in mobile/eas.json to https://<server>/api/v1.`,
    );
  } else if (!api.startsWith("https://")) {
    problems.push(
      `The "${profile}" build's EXPO_PUBLIC_API_URL (${api}) must start with https://.`,
    );
  }
  for (const flag of ["EXPO_PUBLIC_DEMO", "EXPO_PUBLIC_DEMO_OFFLINE"]) {
    if (env[flag] === "1") {
      problems.push(
        `The "${profile}" build has ${flag}=1, which would make it a demo app. ` +
          `Remove it (check mobile/.env and Expo's environment variables).`,
      );
    }
  }
  return problems;
}

module.exports = { releaseBuildProblems };

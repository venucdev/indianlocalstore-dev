import { releaseBuildProblems } from "./build-guard";

const LIVE = "https://ils-api.onrender.com/api/v1";
// mobile/eas.json sets this on the preview and production profiles.
const RELEASE = { ILS_RELEASE_BUILD: "1" };

describe("releaseBuildProblems", () => {
  it("passes a release build that points at a live https server", () => {
    expect(releaseBuildProblems({ ...RELEASE, EXPO_PUBLIC_API_URL: LIVE })).toEqual([]);
  });

  it("also knows a release build by EAS's profile name, where EAS provides it", () => {
    expect(releaseBuildProblems({ EAS_BUILD_PROFILE: "production" })).not.toEqual([]);
  });

  it("stops a store build that has no server address, which would fall back to the emulator's", () => {
    expect(releaseBuildProblems({ ...RELEASE })).toEqual([
      expect.stringContaining("EXPO_PUBLIC_API_URL"),
    ]);
  });

  it("stops a store build that talks to its server over plain http", () => {
    const problems = releaseBuildProblems({
      ...RELEASE,
      EXPO_PUBLIC_API_URL: "http://192.168.1.20:8000/api/v1",
    });

    expect(problems).toEqual([expect.stringContaining("https")]);
  });

  it.each(["EXPO_PUBLIC_DEMO", "EXPO_PUBLIC_DEMO_OFFLINE"])(
    "stops a store build with the demo switched on by %s",
    (flag) => {
      const problems = releaseBuildProblems({
        ...RELEASE,
        EXPO_PUBLIC_API_URL: LIVE,
        [flag]: "1",
      });

      expect(problems).toEqual([expect.stringContaining(flag)]);
    },
  );

  it("leaves development and demo builds alone", () => {
    expect(releaseBuildProblems({ EAS_BUILD_PROFILE: "development" })).toEqual([]);
    expect(releaseBuildProblems({ EAS_BUILD_PROFILE: "demo", EXPO_PUBLIC_DEMO: "1" })).toEqual([]);
    expect(releaseBuildProblems({})).toEqual([]);
  });
});

import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

import { useAuth } from "~/lib/auth";
import { space } from "~/theme/spacing";

// Same size as the picture on the phone's own splash screen (see app.config.ts), so the hand-over
// from that screen to this one doesn't jump.
const TILE = 120;
// Long enough to see the animation once, short enough not to feel like a wait.
const MIN_SHOWN_MS = 1100;
const FADE_MS = 320;

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles images by require
const tile = require("../../assets/images/splash-tile.png") as number;

/**
 * The animated screen shown while the app finds out whether someone is signed in. The phone's own
 * splash screen is plain (white, with the logo); this takes over from it straight away, ripples
 * out from the logo, then fades away once the app is ready.
 */
export function StartupScreen() {
  const { status } = useAuth();
  const theme = useTheme();
  const [gone, setGone] = useState(false);
  const [minTimePassed, setMinTimePassed] = useState(false);

  const ripple = useRef(new Animated.Value(0)).current;
  // The second ring joins half a turn later; until then it sits behind the logo.
  const ripple2 = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const intro = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;

  // Looping animations: two rings spreading out, and the logo breathing.
  useEffect(() => {
    const spread = (value: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration: 1800,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );
    const loop = spread(ripple, 0);
    const loop2 = spread(ripple2, 900);
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    const words = Animated.timing(intro, {
      toValue: 1,
      duration: 600,
      delay: 250,
      useNativeDriver: true,
    });
    loop.start();
    loop2.start();
    breathe.start();
    words.start();
    const timer = setTimeout(() => setMinTimePassed(true), MIN_SHOWN_MS);
    return () => {
      loop.stop();
      loop2.stop();
      breathe.stop();
      clearTimeout(timer);
    };
  }, [ripple, ripple2, pulse, intro]);

  const ready = status !== "loading" && minTimePassed;
  useEffect(() => {
    if (!ready) return;
    Animated.timing(exit, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => setGone(true));
  }, [ready, exit]);

  if (gone) return null;

  const ring = (value: Animated.Value) => ({
    opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
    transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
  });

  const rings = [ring(ripple), ring(ripple2)];

  return (
    <Animated.View
      pointerEvents="auto"
      // The phone's splash screen stays up until this is on screen, so there is no flash between.
      onLayout={() => void SplashScreen.hideAsync()}
      style={[
        styles.root,
        {
          backgroundColor: theme.colors.background,
          opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        },
      ]}
      accessibilityLabel="IndianLocalStore is starting"
    >
      <View style={styles.center}>
        {rings.map((style, index) => (
          <Animated.View
            key={index}
            style={[styles.ring, { backgroundColor: theme.colors.primaryContainer }, style]}
          />
        ))}
        <Animated.Image
          source={tile}
          style={[
            styles.tile,
            {
              transform: [
                {
                  scale: Animated.add(
                    pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }),
                    exit.interpolate({ inputRange: [0, 1], outputRange: [0, 0.18] }),
                  ),
                },
              ],
            },
          ]}
        />
      </View>

      <Animated.View
        style={[
          styles.words,
          {
            opacity: intro,
            transform: [
              {
                translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
              },
            ],
          },
        ]}
      >
        <Text variant="titleLarge" style={[styles.name, { color: theme.colors.onSurface }]}>
          IndianLocalStore
        </Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Shops near you
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    elevation: 1000,
  },
  center: { width: TILE, height: TILE, alignItems: "center", justifyContent: "center" },
  ring: {
    position: "absolute",
    width: TILE,
    height: TILE,
    borderRadius: TILE / 2,
  },
  tile: { width: TILE, height: TILE },
  words: { position: "absolute", bottom: "22%", alignItems: "center", gap: space[1] },
  name: { fontWeight: "700" },
});

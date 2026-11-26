import * as Network from "expo-network";
import { onlineManager } from "@tanstack/react-query";

/**
 * Whether the phone knows it has no internet. Unknown counts as online: a phone that hasn't
 * worked it out yet shouldn't be told it is offline.
 */
export function isOffline(
  state: Pick<Network.NetworkState, "isConnected" | "isInternetReachable">,
) {
  return state.isConnected === false || state.isInternetReachable === false;
}

/**
 * Tell react-query when the connection drops and returns. While offline it pauses requests and
 * keeps showing what it already has; when the connection comes back it refreshes what is on screen.
 */
export function watchConnection(): () => void {
  onlineManager.setEventListener((setOnline) => {
    const subscription = Network.addNetworkStateListener((state) => setOnline(!isOffline(state)));
    return () => subscription.remove();
  });
  return () => onlineManager.setEventListener(() => () => undefined);
}

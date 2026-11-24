export interface Position {
  lat: number;
  lng: number;
}

/** The device couldn't (or wouldn't) say where it is. Screens add their own advice. */
export class GeolocationError extends Error {}

/** The device's position as a promise. */
export function getPosition(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new GeolocationError("Location isn't available on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () => reject(new GeolocationError("We couldn't read your location.")),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  });
}

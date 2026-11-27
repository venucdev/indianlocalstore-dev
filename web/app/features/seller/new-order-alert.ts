// What a shop hears and sees when an order arrives while the page is open in the background:
// a short two-note chime, and the tab title flashing until the shop comes back to it.

type AudioContextConstructor = typeof AudioContext;

/** Two quick notes. Browsers may refuse to play before the page has been touched; that is fine. */
export function playChime(): void {
  try {
    const Context: AudioContextConstructor | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
    if (!Context) return;

    const context = new Context();
    const volume = context.createGain();
    volume.gain.value = 0.15;
    volume.connect(context.destination);

    [880, 1175].forEach((frequency, index) => {
      const note = context.createOscillator();
      note.type = "sine";
      note.frequency.value = frequency;
      note.connect(volume);
      const start = context.currentTime + index * 0.18;
      note.start(start);
      note.stop(start + 0.15);
    });
    window.setTimeout(() => void context.close(), 800);
  } catch {
    // No sound is not a reason to break anything.
  }
}

/**
 * Alternate the tab title with a message until the shop looks at the page again. Does nothing if
 * they are already looking at it. Returns a function that stops it early.
 */
export function flashTitle(message: string): () => void {
  if (typeof document === "undefined" || document.hasFocus()) return () => {};

  const original = document.title;
  let showing = false;
  const timer = window.setInterval(() => {
    showing = !showing;
    document.title = showing ? message : original;
  }, 1000);

  function stop() {
    window.clearInterval(timer);
    window.removeEventListener("focus", stop);
    document.title = original;
  }
  window.addEventListener("focus", stop);
  return stop;
}

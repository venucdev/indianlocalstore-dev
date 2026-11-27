// Demo builds only (see index.js). Instead of closing without a word when something throws at
// start-up, show what went wrong so it can be read off the phone and sent back.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Alert } = require("react-native");

const ErrorUtils = global.ErrorUtils;

if (ErrorUtils) {
  let shown = false;

  ErrorUtils.setGlobalHandler((error, isFatal) => {
    const text = String((error && error.stack) || error);
    console.error(text);
    if (shown) return;
    shown = true;
    // Give the screen a moment to exist before putting a dialog on it.
    setTimeout(() => {
      Alert.alert(isFatal ? "Demo start-up error" : "Demo error", text.slice(0, 1200));
      shown = false;
    }, 800);
  });
}

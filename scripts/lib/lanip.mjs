// Prints this computer's address on the local network, such as 192.168.1.20, so a phone on the
// same Wi-Fi can reach the demo server. Used by the demo scripts.
import { networkInterfaces } from "node:os";

const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((entry) => entry && entry.family === "IPv4" && !entry.internal)
  .map((entry) => entry.address);

// Home and office networks first; virtual adapters (WSL, Docker) tend to use other ranges.
const usual = addresses.filter((address) => /^(192\.168\.|10\.)/.test(address));
const choice = usual[0] ?? addresses[0];

if (!choice) {
  console.error("No network address found. Connect to Wi-Fi, or pass the address yourself.");
  process.exit(1);
}
console.log(choice);

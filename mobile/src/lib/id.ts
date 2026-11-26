import { randomUUID } from "expo-crypto";

/** A fresh random id, used as an idempotency key for requests that must not run twice. */
export const newId = (): string => randomUUID();

import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { isUUID } from "../api/ids";

// Installation scope is independent of login and provider token lifetimes.
// Only a future, opted-in registration flow should call this.
const key = "ornder.installation.v1";
let pending: Promise<string> | undefined;
async function load() {
  const current = await vault.getItemAsync(key);
  if (isUUID(current)) return current;
  const id = randomUUID();
  await vault.setItemAsync(key, id, {
    keychainAccessible: vault.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return id;
}
export function installationId() {
  return (pending ??= load().catch((error) => {
    pending = undefined;
    throw error;
  }));
}

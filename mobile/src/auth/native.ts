import * as SecureStore from "expo-secure-store";
import { baseURL } from "../config";
import { createClient } from "../api/client";
import { createSession, type StoredSession } from "./session";

const key = "ornder.session.v1";
export const session = createSession(createClient(baseURL), {
  async load() {
    const raw = await SecureStore.getItemAsync(key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as StoredSession & { origin: string };
    if (!baseURL || saved.origin !== baseURL || !saved.id || !saved.refresh)
      return null;
    return saved;
  },
  save(value) {
    return value
      ? SecureStore.setItemAsync(
          key,
          JSON.stringify({ ...value, origin: baseURL }),
          { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY },
        )
      : SecureStore.deleteItemAsync(key);
  },
});

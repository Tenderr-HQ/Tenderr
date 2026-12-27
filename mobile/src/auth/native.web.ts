import { createClient } from "../api/client";
import { baseURL } from "../config";
import { createSession } from "./session";

// A preview session lasts only as long as this JS runtime. Never write a JWT
// into browser storage. Production Expo web authentication is disabled.
export const session = createSession(
  createClient(__DEV__ ? baseURL : undefined),
  {
    async load() {
      return null;
    },
    async save() {},
  },
);

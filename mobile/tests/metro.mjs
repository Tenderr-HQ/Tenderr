// Start the actual Expo CLI and request both native manifests without a device.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";

const probe = createServer();
probe.listen(0, "localhost");
await once(probe, "listening");
const port = probe.address().port;
probe.close();
await once(probe, "close");
const origin = "http://localhost:" + port;
const cli = spawn(
  process.execPath,
  [
    "node_modules/expo/bin/cli",
    "start",
    "--localhost",
    "--port",
    String(port),
    "--max-workers",
    "2",
  ],
  { windowsHide: true, stdio: ["ignore", "inherit", "inherit"] },
);
try {
  for (let i = 0; i < 180; i++) {
    if (cli.exitCode !== null)
      throw Error("Expo stopped before Metro was ready.");
    const status = await fetch(origin + "/status").catch(() => null);
    if (status?.ok && (await status.text()).includes("packager-status:running"))
      break;
    await delay(500);
  }
  for (const platform of ["android", "ios"]) {
    const response = await fetch(origin, {
      headers: { "expo-platform": platform, accept: "application/expo+json" },
    });
    assert(response.ok, "Manifest request failed " + response.status);
    const manifest = await response.json();
    assert.equal(manifest.extra.expoClient.slug, "ornder-mobile");
    assert(manifest.launchAsset.url.includes("platform=" + platform));
    console.log("PASS Metro manifest", platform);
  }
} finally {
  cli.kill();
}

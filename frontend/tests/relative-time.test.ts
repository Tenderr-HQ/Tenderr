import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import RelativeTimestamp from "../components/ui/RelativeTimestamp";
import { formatRelativeTime, parseTimestamp } from "../lib/relative-time";

const now = Date.parse("2026-12-14T12:00:00Z");
const day = 86_400_000;

test("compact elapsed units change at the exact boundaries", () => {
  const cases: [number, string][] = [
    [-3000, "Just now"], [0, "Just now"], [59999, "Just now"],
    [60000, "1m"], [120000, "2m"], [1800000, "30m"], [3599999, "59m"],
    [3600000, "1h"], [7200000, "2h"], [day - 1, "23h"],
    [day, "1d"], [2*day, "2d"], [3*day, "3d"], [7*day, "7d"], [30*day, "30d"],
    [365*day - 1, "364d"], [365*day, "1y"], [730*day, "2y"], [1095*day, "3y"],
  ];
  for (const [age, expected] of cases) {
    assert.equal(formatRelativeTime(new Date(now - age).toISOString(), now), expected);
  }
});

test("ISO offsets, fractional seconds and zone-less UTC agree", () => {
  for (const value of ["2026-12-14T12:00:00+01:00", "2026-12-14T06:00:00-05:00",
    "2026-12-14T11:00:00.000000Z", "2026-12-14T11:00:00"]) {
    assert.equal(parseTimestamp(value), now - 3600000);
    assert.equal(formatRelativeTime(value, now), "1h");
  }
});

test("invalid and absent timestamps produce no label", () => {
  for (const value of [null, undefined, "", "bad date", NaN]) {
    assert.equal(formatRelativeTime(value, now), "");
  }
});

test("server output omits clock-dependent content and the separator", () => {
  const element = createElement(RelativeTimestamp, { value: new Date(now).toISOString(), separator: true });
  assert.equal(renderToString(element), "");
});

import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMlKitText } from "../src/lib/mlkitOcr.js";

// Prototype-only adapter. Not imported by the app until reviewed/tested.
// We only test the pure normalizer here; the native plugin path is validated on-device.
test("normalizeMlKitText trims and normalizes newlines", () => {
  assert.equal(normalizeMlKitText({ text: "TOTAL\r\nRp 12.000\r\n" }), "TOTAL\nRp 12.000");
  assert.equal(normalizeMlKitText({ text: "  hello  " }), "hello");
  assert.equal(normalizeMlKitText({}), "");
  assert.equal(normalizeMlKitText(null), "");
  assert.equal(normalizeMlKitText(undefined), "");
});

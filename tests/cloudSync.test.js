import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isCloudSignedIn,
  normalizeSyncMode,
  shouldOfferRestore,
} from "../src/lib/cloud.js";
import {
  GOOGLE_WEB_CLIENT_ID,
  hasGoogleWebClientId,
} from "../src/lib/googleAuthConfig.js";

test("sync mode is auto only when explicitly auto, manual otherwise", () => {
  assert.equal(normalizeSyncMode("auto"), "auto");
  assert.equal(normalizeSyncMode("manual"), "manual");
  assert.equal(normalizeSyncMode("AUTO"), "manual");
  assert.equal(normalizeSyncMode(""), "manual");
  assert.equal(normalizeSyncMode(null), "manual");
  assert.equal(normalizeSyncMode(undefined), "manual");
});

test("signed-in state comes from the stored Google email", () => {
  assert.equal(isCloudSignedIn({ email: "a@gmail.com" }), true);
  assert.equal(isCloudSignedIn({ email: "  a@gmail.com " }), true);
  assert.equal(isCloudSignedIn({ email: "" }), false);
  assert.equal(isCloudSignedIn({}), false);
  assert.equal(isCloudSignedIn(null), false);
  assert.equal(isCloudSignedIn(undefined), false);
});

test("restore is offered only when the cloud backup is newer than last sync", () => {
  const cloud = { email: "a@gmail.com", lastSyncAt: "2026-12-10T08:00:00.000Z" };
  assert.equal(shouldOfferRestore("2026-12-12T08:00:00.000Z", cloud), true);
  assert.equal(shouldOfferRestore("2026-12-10T08:00:00.000Z", cloud), false);
  assert.equal(shouldOfferRestore("2026-12-01T08:00:00.000Z", cloud), false);
  assert.equal(shouldOfferRestore(null, cloud), false);
  assert.equal(shouldOfferRestore("", cloud), false);
  // Belum pernah sinkron dari perangkat ini: backup cloud apa pun ditawarkan.
  assert.equal(shouldOfferRestore("2026-12-01T08:00:00.000Z", { email: "a@gmail.com", lastSyncAt: null }), true);
  assert.equal(shouldOfferRestore(Date.parse("2026-12-12T08:00:00.000Z"), cloud), true);
});

test("bundled Google web client id is a plain string config", () => {
  assert.equal(typeof GOOGLE_WEB_CLIENT_ID, "string");
  assert.equal(hasGoogleWebClientId(), GOOGLE_WEB_CLIENT_ID.length > 0);
});

// Sign-in utama harus satu ketuk lewat plugin native GoogleDriveAuth di
// APK (GIS popup diblokir Google di WebView). Proxy plugin tidak boleh
// di-return telanjang dari fungsi async (pelajaran bug v1.1.9).
test("cloud layer signs in via the native GoogleDriveAuth plugin", () => {
  const src = readFileSync("src/lib/cloud.js", "utf8");
  assert.match(src, /registerPlugin\("GoogleDriveAuth"\)/);
  assert.match(src, /return \{ plugin: registerPlugin\("GoogleDriveAuth"\) \}/);
  assert.doesNotMatch(src, /return registerPlugin\("GoogleDriveAuth"\)/);
  assert.match(src, /export async function signInWithGoogle/);
  assert.match(src, /export async function ensureAccessToken/);
  assert.match(src, /export async function uploadCurrentBackup/);
  assert.match(src, /getAccessToken\(\{ silent: true \}\)/);
});

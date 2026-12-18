import test from "node:test";
import assert from "node:assert/strict";

import { parseFinanceNotification, parseNotificationBatch } from "../src/lib/notificationParser.js";

test("parses BCA-like expense notification", () => {
  const p = parseFinanceNotification({
    packageName: "com.bca.mobile",
    title: "BCA",
    text: "Pembayaran QRIS Rp25.000 di KOPI KENANGAN berhasil",
    postedAt: "2026-05-20T10:00:00Z",
  });
  assert.equal(p.direction, "expense");
  assert.equal(p.amount, 25000);
  assert.equal(p.account, "BCA");
  assert.match(p.name.toLowerCase(), /kopi/);
});

test("parses income notification", () => {
  const p = parseFinanceNotification({
    packageName: "id.dana",
    title: "DANA",
    text: "Kamu menerima uang masuk Rp150.000",
  });
  assert.equal(p.direction, "income");
  assert.equal(p.amount, 150000);
});

test("parses GoPay expense notification", () => {
  const p = parseFinanceNotification({
    packageName: "com.gojek.gopay",
    title: "GoPay",
    text: "Pembayaran Rp100.000 di WARUNG",
  });
  assert.equal(p.account, "GoPay");
  assert.equal(p.amount, 100000);
  assert.equal(p.direction, "expense");
});

test("ignores promo/non-finance notifications", () => {
  const p = parseFinanceNotification({ packageName: "com.bca.mobile", title: "Promo", text: "Diskon hingga 50% ayo belanja" });
  assert.equal(p, null);
});

test("batch dedupes same notification", () => {
  const items = [
    { packageName: "com.bca.mobile", title: "BCA", text: "Pembayaran Rp10.000 di WARUNG", postedAt: "2026-05-20T10:00:00Z" },
    { packageName: "com.bca.mobile", title: "BCA", text: "Pembayaran Rp10.000 di WARUNG", postedAt: "2026-05-20T10:00:30Z" },
  ];
  const out = parseNotificationBatch(items);
  assert.equal(out.length, 1);
});

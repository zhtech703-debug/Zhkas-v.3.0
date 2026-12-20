import test from "node:test";
import assert from "node:assert/strict";
import { parseReceiptText } from "../src/lib/receiptOcr.js";
import { BANK_RECEIPT_REFERENCES, STORE_RECEIPT_REFERENCES } from "./fixtures/receiptReferences.js";

for (const ref of BANK_RECEIPT_REFERENCES) {
  test(`bank receipt reference: ${ref.label}`, () => {
    const parsed = parseReceiptText(ref.text);
    const exp = ref.expected;

    assert.equal(parsed.receiptType, "bank");
    assert.equal(parsed.categoryKey, "lainnya");
    assert.equal(parsed.amount, exp.amount);
    assert.equal(parsed.totalAmount, exp.amount);
    assert.equal(parsed.transactionDate, exp.date);
    assert.equal(parsed.transactionTime, exp.time);
    assert.equal(parsed.paymentMethod, exp.paymentMethod);
    assert.equal(parsed.adminFee, exp.adminFee ?? null);
    assert.equal(parsed.referenceNumber, exp.referenceNumber);
    assert.equal(parsed.name, exp.recipientName);
    assert.equal(parsed.merchantName, exp.recipientName);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].name, "Transfer");
    assert.equal(parsed.items[0].totalPrice, exp.amount);

    for (const [key, value] of Object.entries(exp.metadata)) {
      assert.equal(parsed.metadata[key], value, `metadata.${key}`);
    }
    assert.equal(parsed.metadata.recipientName, exp.recipientName);
  });
}

for (const ref of STORE_RECEIPT_REFERENCES) {
  test(`store receipt reference: ${ref.label}`, () => {
    const parsed = parseReceiptText(ref.text);
    const exp = ref.expected;

    assert.equal(parsed.receiptType, exp.receiptType);
    assert.equal(parsed.categoryKey, exp.categoryKey);
    assert.equal(parsed.name, exp.name);
    assert.equal(parsed.merchantName, exp.name);
    assert.equal(parsed.amount, exp.amount);
    assert.equal(parsed.totalAmount, exp.amount);
    if ("subtotal" in exp) assert.equal(parsed.subtotal, exp.subtotal);
    if ("tax" in exp) assert.equal(parsed.tax, exp.tax);
    if ("discount" in exp) assert.equal(parsed.discount, exp.discount);
    assert.equal(parsed.paymentMethod, exp.paymentMethod);
    assert.equal(parsed.transactionDate, exp.date);
    assert.equal(parsed.transactionTime, exp.time);
    assert.equal(parsed.referenceNumber, exp.referenceNumber);

    assert.equal(parsed.items.length, exp.items.length);
    exp.items.forEach((item, i) => {
      assert.equal(parsed.items[i].name, item.name, `items[${i}].name`);
      assert.equal(parsed.items[i].qty, item.qty, `items[${i}].qty`);
      assert.equal(parsed.items[i].unitPrice, item.unitPrice, `items[${i}].unitPrice`);
      assert.equal(parsed.items[i].totalPrice, item.totalPrice, `items[${i}].totalPrice`);
    });

    for (const [key, value] of Object.entries(exp.metadata || {})) {
      assert.equal(parsed.metadata[key], value, `metadata.${key}`);
    }
    for (const [key, value] of Object.entries(exp.store || {})) {
      assert.equal(parsed.metadata.store?.[key], value, `metadata.store.${key}`);
    }
  });
}

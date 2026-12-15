import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryMeta } from "../src/data.js";
import { expenseCategories } from "../src/lib/csv.js";
import { EDITABLE_CATEGORIES } from "../src/lib/transactionEdit.js";

test("Lain-lain is a selectable expense category everywhere categories are listed", () => {
  assert.equal(categoryMeta.lainnya.label, "Lain-lain");
  assert.ok(expenseCategories.includes("lainnya"), "csv expense categories");
  assert.ok(EDITABLE_CATEGORIES.includes("lainnya"), "editable categories");

  const sheet = readFileSync("src/components/AddTransactionSheet.jsx", "utf8");
  assert.match(sheet, /"lainnya"/);

  const icon = readFileSync("src/components/CategoryIcon.jsx", "utf8");
  assert.match(icon, /lainnya:\s*Shapes/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { listBillingPlans } from "../src/services/planService.js";

test("public plan comparison includes filtered Telegram alerts for every paid plan", () => {
  const plans = listBillingPlans();
  assert.equal(plans.find((plan) => plan.id === "free").hasTelegramAlerts, false);
  for (const id of ["monthly", "semester", "yearly"]) {
    assert.equal(plans.find((plan) => plan.id === id).hasTelegramAlerts, true, id);
  }
});

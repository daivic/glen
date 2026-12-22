import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveActiveNavKey,
  getRouteKey,
  computeNavDirection,
  measureNavGlider,
  getNextNavFocusIndex,
  inferToastTone,
  createToastPayload,
  getToastDuration,
} from "./craftShell.js";

test("resolveActiveNavKey selects a single active sidebar item", () => {
  assert.equal(
    resolveActiveNavKey({ page: "Payments", activeComplex: null, modalTitle: null }),
    "Payments",
  );
  assert.equal(
    resolveActiveNavKey({
      page: "Properties",
      activeComplex: { id: "c1" },
      modalTitle: null,
    }),
    "Overview",
  );
  assert.equal(
    resolveActiveNavKey({
      page: "Payments",
      activeComplex: null,
      modalTitle: "Notifications",
    }),
    "Notifications",
  );
});

test("computeNavDirection distinguishes sibling, drill-in, back, and no-op navigation", () => {
  const order = ["Overview", "Listings", "Tenants", "Payments", "Books"];
  assert.equal(
    computeNavDirection({
      prevPage: "Overview",
      prevComplexId: null,
      nextPage: "Overview",
      nextComplexId: null,
      navOrder: order,
    }),
    "none",
  );
  assert.equal(
    computeNavDirection({
      prevPage: "Overview",
      prevComplexId: null,
      nextPage: "Payments",
      nextComplexId: null,
      navOrder: order,
    }),
    "down",
  );
  assert.equal(
    computeNavDirection({
      prevPage: "Books",
      prevComplexId: null,
      nextPage: "Listings",
      nextComplexId: null,
      navOrder: order,
    }),
    "up",
  );
  assert.equal(
    computeNavDirection({
      prevPage: "Overview",
      prevComplexId: null,
      nextPage: "Properties",
      nextComplexId: "oak",
      navOrder: order,
    }),
    "forward",
  );
  assert.equal(
    computeNavDirection({
      prevPage: "Properties",
      prevComplexId: "oak",
      nextPage: "Overview",
      nextComplexId: null,
      navOrder: order,
    }),
    "back",
  );
});

test("getRouteKey stays stable across non-route updates", () => {
  assert.equal(getRouteKey({ page: "Payments", activeComplex: null }), "Payments");
  assert.equal(
    getRouteKey({ page: "Properties", activeComplex: { id: "cedar" } }),
    "Properties:cedar",
  );
});

test("measureNavGlider accounts for scroll offset and rejects hidden targets", () => {
  const navEl = {
    scrollTop: 40,
    scrollLeft: 0,
    clientTop: 0,
    clientLeft: 0,
    getBoundingClientRect: () => ({ left: 17, top: 82, width: 198, height: 500 }),
  };
  const btnEl = {
    getBoundingClientRect: () => ({ left: 17, top: 150, width: 198, height: 39 }),
  };
  assert.deepEqual(measureNavGlider(navEl, btnEl), {
    x: 0,
    y: 108,
    width: 198,
    height: 39,
  });
  assert.equal(
    measureNavGlider(navEl, {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    }),
    null,
  );
});

test("getNextNavFocusIndex wraps ArrowUp/ArrowDown and handles Home/End", () => {
  assert.equal(getNextNavFocusIndex(0, 5, "ArrowDown"), 1);
  assert.equal(getNextNavFocusIndex(4, 5, "ArrowDown"), 0);
  assert.equal(getNextNavFocusIndex(0, 5, "ArrowUp"), 4);
  assert.equal(getNextNavFocusIndex(3, 5, "Home"), 0);
  assert.equal(getNextNavFocusIndex(1, 5, "End"), 4);
  assert.equal(getNextNavFocusIndex(1, 5, "Tab"), -1);
});

test("toast tone classification reserves success marks for verified success only", () => {
  assert.equal(inferToastTone("Changes saved", "success"), "success");
  assert.equal(inferToastTone("Invitation copied"), "success");
  assert.equal(inferToastTone("Saved privately"), "success");
  assert.equal(inferToastTone("Listing copied"), "success");

  // Errors, unavailable, cancellations, and pending states NEVER get success tone
  assert.equal(inferToastTone("Something went wrong", "error"), "error");
  assert.equal(inferToastTone("This listing is unavailable."), "error");
  assert.equal(inferToastTone("Invitation expired"), "error");
  assert.equal(inferToastTone("Request failed"), "error");
  assert.equal(inferToastTone("Checkout canceled"), "info");
  assert.equal(inferToastTone("Checking payment confirmation…"), "info");
  assert.equal(inferToastTone("Heads up"), "info");

  const payload = createToastPayload("Saved privately", undefined, 7);
  assert.deepEqual(payload, {
    id: 7,
    message: "Saved privately",
    tone: "success",
    closing: false,
  });
  assert.equal(createToastPayload("   "), null);
  assert.equal(getToastDuration("error"), 6000);
  assert.equal(getToastDuration("success"), 4200);
});

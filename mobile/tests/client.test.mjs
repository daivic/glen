import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stripeCheckout,
  origin,
  imageURL,
  request,
  Expired,
  inbox,
} from "../client.ts";
const base = "https://glen.example";
test("release requires HTTPS; HTTP only for local simulation", () => {
  assert.equal(origin(base + "/", false), base);
  for (const value of [
    "http://localhost:3000",
    "https://glen.example/path",
    "https://user@glen.example",
    "file:///tmp/x",
  ])
    assert.throws(() => origin(value, false));
  assert.equal(origin("http://10.0.2.2:3000", true), "http://10.0.2.2:3000");
  assert.throws(() => origin("http://example.com", true));
});
test("resolve local listing photos, reject external origins", () => {
  assert.equal(imageURL(base, "/api/image/1"), base + "/api/image/1");
  assert.equal(imageURL(base, "2.jpg"), base + "/2.jpg");
  for (const path of [
    "//other.example/pic",
    "https://other.example",
    "javascript:alert(1)",
    "",
  ])
    assert.equal(imageURL(base, path), "");
});
test("inbox separates roles and participants; outgoing replies retain unread status", () => {
  const data = {
    me: [{ user_id: "a" }],
    properties: [
      { property_id: "1", host_id: "a" },
      { property_id: "2", host_id: "b" },
    ],
    messages: [
      { property_id: "1", sender_id: "b", receiver_id: "a", content: "hello" },
      { property_id: "1", sender_id: "a", receiver_id: "b", content: "thanks" },
      { property_id: "2", sender_id: "a", receiver_id: "b" },
      { property_id: "1", sender_id: "c", receiver_id: "a" },
    ],
  };
  const { threads } = inbox(data, true);
  assert.equal(threads.length, 2);
  assert.equal(threads[1].preview, "thanks");
  assert.equal(threads[1].unread, true);
  assert.equal(inbox(data, false).threads[0].property, "2");
});
test("state and writes follow the portal protocol", async (t) => {
  const f = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true }),
  );
  await request(base, "state");
  await request(base, "message", { notes: "test" });
  const [get, post] = f.mock.calls.map((c) => c.arguments);
  assert.equal(get[1].method, "GET");
  assert.equal(post[0], base + "/api/message");
  assert.equal(post[1].credentials, "include");
  assert.equal(post[1].headers["X-Glen"], "1");
  assert.equal(post[1].method, "POST");
  assert.deepEqual(JSON.parse(post[1].body), { notes: "test" });
  await assert.rejects(request(base, "../outside"));
  assert.equal(f.mock.calls.length, 2);
});
test("expired sessions and rejected operations are not successful writes", async (t) => {
  const f = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("", { status: 401 }),
  );
  await assert.rejects(request(base, "state"), Expired);
  f.mock.mockImplementation(async () =>
    Response.json({ success: false, message: "declined" }),
  );
  await assert.rejects(request(base, "pay", {}), /declined/);
});

test("only open Stripe hosted checkout", () => {
  assert.ok(stripeCheckout("https://checkout.stripe.com/c/pay/example"));
  assert.ok(!stripeCheckout("https://checkout.stripe.com.example/c/pay"));
  assert.ok(!stripeCheckout("http://checkout.stripe.com/"));
});

import { computeIncomeStatement } from "../host/types.ts";
test("year to date excludes later entries and sums in cents", () => {
  const chart = [
    { code: "4000", name: "Rent", class: "Income" },
    { code: "5000", name: "Repair", class: "Expense" },
  ];
  const entries = [
    { posted: "2026-01-02", credit: "4000", amount: 950.25 },
    { posted: "2026-06-12", debit: "5000", amount: 120.1 },
    { posted: "2026-06-13", credit: "4000", amount: 500 },
    { posted: "2025-12-01", credit: "4000", amount: 200 },
  ];
  assert.equal(
    computeIncomeStatement(chart, entries, "ytd", "2026-06", "2026-06-12")
      .profit,
    830.15,
  );
});

import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://localhost:3002";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const id = Date.now(),
  errors = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).last().click();
const row = (p, text) =>
  p.locator(".row,.card").filter({ hasText: text }).first().click();
async function fill(p, fields) {
  for (const [k, v] of Object.entries(fields))
    await p.locator("[name=" + k + "]").fill(v);
}
async function save(p, label) {
  await click(p, label);
  await p.locator("[role=dialog]").waitFor({ state: "detached" });
}
const nav = async (p, n) => {
  if (await p.locator(".mobile").isVisible()) await click(p, "Menu");
  await p.locator("nav button").filter({ hasText: n }).click();
};
const api = async (p, path, body) =>
  p.evaluate(
    async ([path, body]) => {
      const res = await fetch(path, {
        headers: { Authorization: "Bearer " + localStorage.glen },
        ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      });
      return res.ok ? (path === "/api/state" ? res.json() : true) : false;
    },
    [path, body],
  );
const state = (p) => api(p, "/api/state");
async function account(name, role) {
  let p = await browser.newPage({
    viewport: { width: role === "Host" ? 1280 : 390, height: 900 },
  });
  p.setDefaultTimeout(4000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", async (r) => {
    if (r.status() >= 400 && r.status() !== 404)
      console.log(r.url(), r.status(), await r.text().catch(() => ""));
  });
  await p.goto(base);
  await click(p, "Create an account");
  await click(p, role);
  await fill(p, {
    firstName: name,
    lastName: "Lee",
    email: name + id + "@example.org",
    password: "Example-12345",
  });
  await click(p, "Create account");
  await p.locator("header").waitFor();
  return p;
}
try {
  const h = await account("Taylor", "Host"),
    r = await account("River", "Renter"),
    z = await account("Other", "Renter");
  const name = "Test House " + id;
  await click(h, "Add property");
  await fill(h, {
    title: name,
    address: "14 Pine St",
    city: "Austin",
    state: "TX",
    zip: "78702",
    rent: "2000",
  });
  await h.locator("[name=photos]").setInputFiles("public/1.jpg");
  await save(h, "Add property");
  const p = (await state(h)).properties.find((x) => x.name === name);
  assert.equal(p.name, name);
  assert(p.images[0].url);
  assert(await api(h, "/v1/properties/" + p.property_id));
  console.log("Listing saved");
  await r.goto(base + "/?listing=" + p.property_id);
  await click(r, "Apply now");
  const date = new Date(),
    today = date.toLocaleDateString("sv-SE");
  date.setMonth(date.getMonth() + 3);
  await fill(r, {
    phone: "5555555555",
    move: today,
    employment: "Engineer",
    history: "Two years",
  });
  await save(r, "Submit application");
  await nav(r, "Applications");
  await row(r, name);
  await click(r, "Message Taylor Lee");
  await fill(r, { notes: "Can we schedule a tour?" });
  await click(r, "Send");
  await r.locator(".stream .self").waitFor();
  await h.reload();
  await nav(h, "Applications");
  await row(h, name);
  await save(h, "Approve");
  await row(h, name);
  await click(h, "Set lease terms");
  await fill(h, { end: date.toLocaleDateString("sv-SE"), deposit: "1000" });
  await save(h, "Create lease");
  let data = await state(h),
    lease = data.leases[0],
    pay = data.payments.at(-1);
  assert.equal(data.messages.length, 1);
  assert(data.payments.length >= 4);
  assert.equal(data.properties[0].occupied, true);
  console.log("Messaging, application, lease and schedule saved");
  await nav(h, "Leases");
  await row(h, name);
  await h
    .locator("[name=document]")
    .setInputFiles({
      name: "lease.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
  await save(h, "Upload lease PDF");
  const path = "/api/pdf?id=" + lease.lease_id;
  assert(await api(r, path));
  assert.equal(await api(z, path), false);
  assert.equal((await state(z)).leases.length, 0);
  assert.equal(
    await api(z, "/api/pay", {
      property: p.property_id,
      id: pay.payment_id,
      method: "Cash",
    }),
    false,
  );
  assert.equal(
    await api(r, "/api/pay", {
      property: p.property_id,
      id: pay.payment_id,
      method: "Simulation",
    }),
    false,
  );
  await nav(h, "Payments");
  await row(h, name);
  await save(h, "Record payment");
  await r.reload();
  await nav(r, "Payments");
  await r.locator(".tag.good").first().waitFor();
  await nav(r, "Maintenance");
  await click(r, "New request");
  await fill(r, { title: "Door stuck" });
  await save(r, "Submit request");
  await h.reload();
  await nav(h, "Maintenance");
  await row(h, "Door stuck");
  await h.locator("[name=status]").selectOption("Resolved");
  await save(h, "Update status");
  await nav(h, "Expenses");
  await click(h, "Add expense");
  await fill(h, { title: "Door repair", amount: "150" });
  await save(h, "Save expense");
  assert.equal((await state(r)).repairs[0].status, "Resolved");
  assert.equal((await state(h)).expenses[0].amount, 150);
  assert.equal((await state(r)).expenses.length, 0);
  await nav(h, "Overview");
  await click(h, "Add property");
  await fill(h, {
    title: "Private",
    address: "6 Oak St",
    city: "Austin",
    state: "TX",
    zip: "78702",
    rent: "1500",
  });
  await h.locator("[name=available]").uncheck();
  await save(h, "Add property");
  await nav(h, "Tenants");
  await click(h, "Invite tenant");
  await click(h, "Create invitation");
  const link = await h.getByLabel("Invitation link").inputValue();
  await z.goto(link);
  await fill(z, { phone: "5555555555" });
  await save(z, "Accept invitation");
  assert.equal((await state(z)).applications[0].status, "APPROVED");
  assert.equal(
    await api(
      r,
      "/api/invitation?token=" + new URL(link).searchParams.get("invite"),
    ),
    false,
  );
  await click(h, "Close");
  await click(h, "Settings");
  await click(h, "Recovery code");
  await fill(h, { current: "Example-12345" });
  await click(h, "Generate recovery code");
  const code = await h
    .locator('input[aria-label="Recovery code"]')
    .inputValue();
  await click(h, "Close");
  await click(h, "Settings");
  await click(h, "Sign out");
  await click(h, "Reset with recovery code");
  await fill(h, { current: code, password: "Updated-12345" });
  await click(h, "Reset password");
  await fill(h, {
    email: "Taylor" + id + "@example.org",
    password: "Updated-12345",
  });
  await click(h, "Sign in");
  await h.locator("header").waitFor();
  const final = await state(h);
  assert.equal(
    final.properties.filter((x) => x.host_id === final.me[0].user_id).length,
    2,
  );
  console.log("Private invitation and password recovery passed");
  assert.deepEqual(errors, []);
  console.log(
    "Access control, payment, PDF, repair, expense and persistence passed",
  );
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages())
      console.log((await p.locator("body").innerText()).slice(-400));
  throw e;
} finally {
  await browser.close();
}

import { chromium } from "playwright";
import assert from "node:assert/strict";
// Match the UTC business date of the test PostgreSQL instance.
process.env.TZ = "UTC";
const base = process.env.TEST_URL || "http://localhost:3002";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const id = Date.now(),
  errors = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).last().click();
const row = (p, text) =>
  p.locator(".row,.card").filter({ hasText: text }).first().click();
const groupRow = (p, group, text) =>
  p
    .locator(".pvGroup")
    .filter({ hasText: group })
    .locator(".row")
    .filter({ hasText: text })
    .first()
    .click();
async function fill(p, fields) {
  for (const [k, v] of Object.entries(fields))
    await p.locator("[name=" + k + "]").fill(v);
}
async function save(p, label) {
  await click(p, label);
  await p.locator("[role=dialog]").waitFor({ state: "detached" });
}
async function pickChoice(p, label, option) {
  await p
    .getByRole("button", { name: new RegExp("^" + label + ":") })
    .first()
    .click();
  const dlg = p.getByRole("dialog", { name: label, exact: true });
  await dlg.waitFor();
  await dlg.getByRole("option", { name: option, exact: true }).click();
  await dlg.waitFor({ state: "detached" });
}
const nav = async (p, n) => {
  await p.locator("header").waitFor();
  if (await p.locator(".mobile").isVisible()) await click(p, "Menu");
  await p.locator("nav button").filter({ hasText: n }).click();
};
const api = async (p, path, body) =>
  p.evaluate(
    async ([path, body]) => {
      const res = await fetch(path, {
        headers: { "X-Glen": "1" },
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
  p.setDefaultTimeout(10000);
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
  assert.equal(
    await h.locator("aside nav button", { hasText: /^Properties$/ }).count(),
    0,
  );
  const name = "Test House " + id;
  await click(h, "Add property");
  await click(h, "Single unit or home");
  await fill(h, {
    title: name,
    building: "Example",
    unit: "301",
    address: "14 Pine St",
    city: "Austin",
    state: "TX",
    zip: "78702",
    rent: "2000",
  });
  await h.getByText("Purchase & loan").click();
  await h.locator("[name=financing]").selectOption("fixed");
  await fill(h, {
    price: "250000",
    purchased: "2021-01-01",
    principal: "200000",
    rate: "6",
    months: "360",
    firstDue: "2021-02-01",
    valuation: "290000",
  });
  await h.locator("[name=photos]").setInputFiles("public/1.jpg");
  await save(h, "Add property");
  const p = (await state(h)).properties.find((x) => x.name === name);
  assert.equal(p.name, name);
  assert(p.images[0].url);
  const investment = (await state(h)).investments[0];
  assert.equal(investment.history[0].amount, 290000);
  assert.equal(investment.principal, 200000);
  assert.equal((await state(z)).investments.length, 0);
  assert.equal(
    await api(z, "/api/valuation", {
      property: p.property_id,
      valuation: "1",
      valued: "2022-02-02",
    }),
    false,
  );
  assert.equal(
    await api(h, "/api/valuation", {
      property: p.property_id,
      valuation: "1",
      valued: "2020-01-01",
    }),
    false,
  );
  assert(
    await api(h, "/api/valuation", {
      property: p.property_id,
      valuation: "268000",
      valued: "2022-02-02",
    }),
  );
  assert.equal((await state(h)).investments[0].history.length, 2);
  assert(await api(h, "/v1/properties/" + p.property_id));
  await nav(h, "Valuation");
  await fill(h, { cost: "8000", loss: "5" });
  await h.getByText(/Comparable sales/).click();
  await click(h, "Add sale");
  await fill(h, {
    label: "Nearby sale",
    sold: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    units: "2",
    miles: "1",
    price: "400000",
    cap: "5",
  });
  await click(h, "Include sale");
  await h.locator(".estimate strong").filter({ hasText: "$296,000" }).waitFor();
  await click(h, "Save assumptions & sales");
  await h.getByText(/^Saved [A-Z][a-z]{2} \d{1,2}, \d{4}$/).waitFor();
  assert.equal((await state(h)).models.length, 1);
  assert.equal((await state(z)).models.length, 0);
  await h.getByLabel("Search or ask Glen").click();
  await h.locator(".finder .row").first().click();
  await h.getByText("What is my complex worth?").click();
  await h
    .locator(".reply")
    .filter({ hasText: "$296,000 estimated value" })
    .waitFor();
  await click(h, "Close assistant");
  await nav(h, "Listings");
  assert.equal(
    await h.locator("main").getByText("Partner inventory feed").count(),
    0,
  );
  await click(h, "Track ad");
  await h.locator("[name=status]").selectOption("Live");
  await save(h, "Save ad");
  assert.equal((await state(h)).channels[0].channel, "Zillow");
  assert.equal((await state(z)).channels.length, 0);
  const token = (
    await (
      await h.request.post(base + "/api/distribution", {
        headers: { "X-Glen": "1" },
      })
    ).json()
  ).key;
  const feed = () =>
    h.request.get(base + "/api/inventory", {
      headers: { Authorization: "Bearer " + token },
    });
  const entries = await (await feed()).json();
  assert.equal(entries[0].action, "publish");
  assert.equal(entries[0].listing.rent, 2000);
  assert.equal(entries[0].listing.principal, undefined);
  console.log("Listing, model and distribution feed saved");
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
  await nav(h, "Messages");
  await fill(r, { notes: "Can we schedule a tour?" });
  await click(r, "Send");
  await r.locator(".stream .self").waitFor();
  await h
    .locator(".threads .row")
    .filter({ hasText: "Can we schedule a tour?" })
    .click({ timeout: 6000 });
  await fill(h, { notes: "Tomorrow at 4 PM" });
  await click(h, "Send");
  await r
    .locator(".stream")
    .getByText("Tomorrow at 4 PM")
    .waitFor({ timeout: 5000 });
  await h.locator(".stream .self").getByText(/Read/).waitFor({ timeout: 5000 });
  console.log("Live chat and read receipts passed");
  await nav(h, "Applications");
  await groupRow(h, "Example, Unit 301", "River Lee");
  await save(h, "Approve");
  await groupRow(h, "Example, Unit 301", "River Lee");
  await click(h, "Set lease terms");
  await fill(h, { end: date.toLocaleDateString("sv-SE"), deposit: "1000" });
  await save(h, "Create lease");
  let data = await state(h),
    lease = data.leases[0],
    pay = data.payments.at(-1);
  assert.equal(data.messages.length, 2);
  assert(data.payments.length >= 4);
  assert.equal(data.properties[0].occupied, true);
  assert.equal((await (await feed()).json())[0].action, "withdraw");
  assert(
    (
      await h.request.delete(base + "/api/distribution", {
        headers: { "X-Glen": "1" },
      })
    ).ok(),
  );
  assert.equal((await feed()).status(), 401);
  console.log("Messaging, lease, withdrawal and key revocation passed");
  await nav(h, "Leases");
  await h.locator(".pvCalendar").waitFor();
  await row(h, "Example, Unit 301");
  await h.locator("[name=document]").setInputFiles({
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
  await nav(h, "Documents");
  await click(h, "Upload file");
  const fixture = await browser.newPage();
  await fixture.setContent(
    "<p>Monthly rent: $2,000.00</p><p>Deposit: $500</p><p>Pets are allowed with written permission.</p>",
  );
  const buffer = await fixture.pdf();
  await fixture.close();
  await h
    .locator("[name=file]")
    .setInputFiles({ name: "house.pdf", mimeType: "application/pdf", buffer });
  await h.locator("[name=property]").selectOption(p.property_id);
  await click(h, "Upload and parse");
  await h.getByText("Review extracted values").waitFor();
  const doc = (await state(h)).files[0];
  assert(doc.preview.includes("2,000"));
  assert.equal(await api(r, "/api/files?id=" + doc.id), false);
  assert.equal((await state(r)).files.length, 0);
  await fill(h, { question: "Are pets allowed?" });
  await click(h, "Ask");
  await h
    .locator("blockquote")
    .filter({ hasText: "written permission" })
    .waitFor({ timeout: 30000 });
  await h.getByText("Review terms for River Lee").click();
  assert.equal(+(await h.locator("[name=rent]").inputValue()), 2000);
  assert.equal(+(await h.locator("[name=deposit]").inputValue()), 500);
  await click(h, "Close");
  await nav(h, "Projections");
  await h
    .getByRole("group", { name: "Horizon" })
    .getByRole("button", { name: "6M", exact: true })
    .click();
  assert.equal(await h.locator("tbody tr").count(), 6);
  await h.getByText("Adjust projection assumptions", {exact:true}).click();
  await h.getByLabel("Renewal likelihood").fill("0");
  await h.getByLabel("Search or ask Glen").click();
  await h.locator(".finder .row").first().click();
  await h.getByText("Forecast next month’s cash flow").click();
  await h
    .locator(".reply")
    .getByText("View projections")
    .waitFor({ timeout: 30000 });
  await h.getByText("How much equity do I have?").click();
  await h.locator(".reply").filter({ hasText: "$40,000 change" }).waitFor();
  await click(h, "Close assistant");
  console.log(
    "PDF extraction, file isolation, scenario switch and local AI passed",
  );
  await nav(h, "Overview");
  await click(h, "Add property");
  await click(h, "Single unit or home");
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
  await h
    .getByRole("button", { name: "Listing integrations", exact: true })
    .waitFor();
  await click(h, "Recovery code");
  await fill(h, { current: "Example-12345" });
  await click(h, "Generate recovery code");
  const code = await h
    .locator('input[aria-label="Recovery code"]')
    .inputValue();
  await click(h, "Close");
  await click(h, "Settings");
  const cookies = await h.context().cookies();
  const session = cookies.find((c) => c.name === "glen_session");
  assert(session.httpOnly);
  assert.equal(await h.evaluate(() => localStorage.glen), undefined);
  await click(h, "Sign out");
  await h.getByText("Welcome back").waitFor();
  assert.equal(
    (
      await fetch(base + "/api/state", {
        headers: { Cookie: "glen_session=" + session.value },
      })
    ).status,
    401,
  );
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
  const rentCharge = (await state(h)).payments.find(
    (x) => x.payment_type === "Rent" && !x.paid_on,
  );
  const chargeId = rentCharge.payment_id,
    day = new Date().toLocaleDateString("sv-SE");
  const current = async (page) =>
    (await state(page)).payments.find((x) => x.payment_id === chargeId);
  const share = {
    id: chargeId,
    amount: "1300",
    authority: "Metro Housing",
    future: true,
  };
  assert.equal(await api(r, "/api/share", share), false);
  assert(await api(h, "/api/share", share));
  assert.equal((await current(r)).resident_due, 700);
  const payment = {
    id: chargeId,
    property: p.property_id,
    amount: "200",
    method: "Cash",
    revision: (await current(h)).revision,
  };
  assert(await api(h, "/api/pay", payment));
  assert.equal(await api(h, "/api/pay", payment), false);
  assert.equal((await current(r)).resident_due, 500);
  assert.equal(await api(h, "/api/share", share), false);
  const scanPage = await browser.newPage();
  await scanPage.setContent("<p>Check #52713</p><p>$1,300.00</p>");
  const checkFile = await scanPage.pdf();
  await scanPage.close();
  await h.reload();
  await nav(h, "Payments");
  await h
    .getByLabel("Month", { exact: true })
    .fill(rentCharge.payment_date.slice(0, 7));
  await row(h, "Metro Housing");
  await h.getByText(/Record agency check/).click();
  await h.locator(".paymentDetail input[type=file]").setInputFiles({
    name: "demo.pdf",
    mimeType: "application/pdf",
    buffer: checkFile,
  });
  await h.getByText(/Verify both fields/).waitFor();
  assert.equal(
    await h.locator(".checkfields input[name=reference]").inputValue(),
    "52713",
  );
  await save(h, "Record check");
  const check = (await state(h)).checks[0];
  assert(check.scanned);
  assert.equal((await current(r)).pending_check, 1300);
  assert.equal((await state(r)).checks.length, 0);
  assert.equal((await state(r)).checkStatus[0].reference, undefined);
  assert.equal(
    await api(h, "/api/check", {
      id: chargeId,
      date: day,
      reference: "123",
      amount: "1",
    }),
    false,
  );
  const stage = {
    id: check.id,
    date: day,
    bank: "Bank of America",
    reference: "ABCD",
  };
  assert.equal(await api(h, "/api/clear", stage), false);
  assert.equal(await api(r, "/api/deposit", stage), false);
  assert(await api(h, "/api/deposit", stage));
  assert(await api(h, "/api/clear", stage));
  assert.equal(await api(h, "/api/clear", stage), false);
  assert.equal((await current(r)).agency_paid, 1300);
  assert.equal((await current(r)).resident_due, 500);
  await nav(h, "Books");
  await click(h, "Reconcile");
  await h.getByLabel("Statement CSV").setInputFiles({
    name: "fiction.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Description,,Summary Amt.\nDate,Description,Amount,Running Bal.\n" +
        day +
        ',Mobile deposit,"1,500.00",1500\n' +
        day +
        ",Fee,-3.00,1497",
    ),
  });
  await h.getByRole("button", { name: /Import 2 lines/ }).click();
  await row(h, "Mobile deposit");
  await h
    .locator(".match label")
    .filter({ hasText: "Assistance" })
    .locator("input")
    .check();
  await h
    .locator(".match label")
    .filter({ hasText: "Cash" })
    .locator("input")
    .check();
  await click(h, "Match selected entries");
  await h.locator("h3").getByText("1 unmatched", { exact: true }).waitFor();
  const imported = await state(h);
  assert.equal(imported.bank.length, 2);
  assert(
    await api(h, "/api/bank-import", {
      bank: stage.bank,
      date: day.slice(0, 7) + "-01",
      lines: [{ date: day, description: "Fee", amount: "-3" }],
    }),
  );
  assert.equal((await state(h)).bank.length, 2);
  assert.equal((await state(r)).bank.length, 0);
  const fee = imported.bank.find((x) => x.amount === -3);
  assert.equal(
    await api(r, "/api/bank-entry", { id: fee.id, property: p.property_id }),
    false,
  );
  const stmt = {
    bank: stage.bank,
    date: day.slice(0, 7) + "-01",
    opening: "0",
    ending: "1497",
  };
  assert.equal(await api(h, "/api/close-month", stmt), false);
  assert(
    await api(h, "/api/bank-entry", { id: fee.id, property: p.property_id }),
  );
  assert.equal(
    await api(h, "/api/close-month", { ...stmt, ending: "1498" }),
    false,
  );
  assert(await api(h, "/api/close-month", stmt));
  assert.equal(await api(h, "/api/unmatch", { id: fee.id }), false);
  assert(await api(h, "/api/reopen-month", { ...stmt, notes: "Correction" }));
  assert(await api(h, "/api/unmatch", { id: fee.id }));
  assert(await api(h, "/api/return", { ...stage, notes: "Bank return" }));
  assert.equal((await current(r)).agency_paid, 0);
  assert.equal((await current(r)).resident_due, 500);
  assert.equal((await state(r)).book.length, 0);
  assert(
    await api(h, "/api/reverse-receipt", {
      id: (await current(h)).receipts.find((r) => r.kind === "Rent").id,
      notes: "Correction",
    }),
  );
  assert.equal((await current(r)).resident_due, 700);
  assert(
    await api(h, "/api/check", {
      id: chargeId,
      date: day,
      reference: "789",
      amount: "1300",
    }),
  );
  const replacement = (await state(h)).checks.find(
    (c) => c.reference === "789",
  );
  assert(await api(h, "/api/deposit", { ...stage, id: replacement.id }));
  assert(
    await api(h, "/api/bank-import", {
      ...stmt,
      lines: [{ date: day, description: "Replacement check", amount: "1300" }],
    }),
  );
  assert.equal(
    await api(h, "/api/match", { id: fee.id, reference: replacement.id }),
    false,
  );
  assert.equal((await current(r)).agency_paid, 0);
  await h.reload();
  await nav(h, "Books");
  await click(h, "Reconcile");
  await row(h, "Replacement check");
  await click(h, "Clear and match check");
  await h.locator("h3").getByText("1 unmatched", { exact: true }).waitFor();
  assert.equal((await current(r)).agency_paid, 1300);
  assert.equal((await current(r)).resident_due, 700);
  console.log(
    "Split rent, check scan, posting, bank reconciliation, statement lock and reversals passed",
  );
  const prior = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, 0))
    .toISOString()
    .slice(0, 10);
  const uuid = () => crypto.randomUUID();
  const opening = {
    date: prior,
    property: p.property_id,
    debit: "1000",
    credit: "3200",
    amount: "5000",
    notes: "Carry forward",
    kind: "opening",
    request: uuid(),
  };
  assert.equal(await api(r, "/api/journal", opening), false);
  assert(await api(h, "/api/journal", opening));
  assert.equal(await api(h, "/api/journal", opening), false);
  assert.equal(
    await api(h, "/api/journal", {
      ...opening,
      request: uuid(),
      credit: "4000",
    }),
    false,
  );
  assert(
    await api(h, "/api/lock-books", {
      date: prior,
      notes: "Prior statement verified",
    }),
  );
  assert.equal(
    await api(h, "/api/journal", { ...opening, request: uuid() }),
    false,
  );
  assert.equal(
    await api(h, "/api/expense", {
      date: prior,
      property: p.property_id,
      title: "Late entry",
      amount: "15",
    }),
    false,
  );
  assert(await api(h, "/api/unlock-books", { date: prior, notes: "Review" }));
  assert(
    await api(h, "/api/journal", {
      ...opening,
      request: uuid(),
      date: day,
      kind: "movement",
      debit: "2300",
      credit: "1000",
      amount: "310",
    }),
  );
  const deposit = (await state(h)).payments.find(
    (x) => x.payment_type === "Deposit",
  );
  if (deposit.resident_due)
    assert(
      await api(h, "/api/pay", {
        id: deposit.payment_id,
        property: p.property_id,
        method: "Cash",
      }),
    );
  const refund = {
    id: deposit.payment_id,
    date: day,
    amount: "700",
    request: uuid(),
    notes: "External refund",
  };
  assert.equal(await api(r, "/api/refund-deposit", refund), false);
  assert(await api(h, "/api/refund-deposit", refund));
  assert.equal(
    await api(h, "/api/refund-deposit", { ...refund, request: uuid() }),
    false,
  );
  const gl = await state(h);
  assert.equal(gl.journal.filter((e) => e.kind === "Opening").length, 1);
  assert.equal(
    gl.journal.filter((e) => e.kind === "Deposit refund")[0].debit,
    "2100",
  );
  assert.equal((await state(r)).journal.length, 0);
  await h.reload();
  await nav(h, "Books");
  await click(h, "Reports");
  await pickChoice(h, "Report", "Balance sheet");
  await h.locator(".reportTable").getByText("Total assets").waitFor();
  assert.equal(
    await h
      .locator(".reportTable tr")
      .filter({ hasText: "Resident deposits held" })
      .locator("td")
      .last()
      .innerText(),
    "$300",
  );
  await pickChoice(h, "Report", "Trial balance");
  const totals = await h
    .locator(".reportTable tr.subtotal td")
    .allTextContents();
  assert.equal(totals[1], totals[2]);
  console.log("Journal, lock, deposit liability, isolation and reports passed");
  await click(h, "Bills");
  await click(h, "New bill");
  await h.locator("[role=dialog] [name=property]").selectOption(p.property_id);
  await fill(h, {
    vendorName: "Bay Plumbing",
    reference: "IN-49",
    title: "Sink repair",
    amount: "230.55",
    end: day,
  });
  await save(h, "Save bill");
  const bill = (await state(h)).bills[0];
  assert.equal(bill.status, "Pending");
  assert.equal((await state(r)).bills.length, 0);
  assert.equal((await state(r)).vendors.length, 0);
  const request = {
    property: p.property_id,
    vendor: bill.vendor_id,
    reference: "in-49",
    title: "Duplicate",
    date: day,
    end: day,
    account: "5000",
    amount: "230.55",
  };
  assert.equal(await api(h, "/api/bill", request), false);
  assert.equal(
    await api(z, "/api/bill", { ...request, reference: "X50" }),
    false,
  );
  assert.equal(await api(r, "/api/approve-bill", { id: bill.id }), false);
  await row(h, "IN-49");
  await save(h, "Approve bill");
  const first = {
    id: bill.id,
    revision: 1,
    date: day,
    amount: "100",
    reference: "ACH-15",
  };
  assert.equal(await api(r, "/api/pay-bill", first), false);
  assert(await api(h, "/api/pay-bill", first));
  assert.equal(await api(h, "/api/pay-bill", first), false);
  assert.equal(
    await api(h, "/api/void-bill", { id: bill.id, notes: "No", revision: 2 }),
    false,
  );
  assert.equal(
    await api(h, "/api/pay-bill", { ...first, revision: 2, amount: "131" }),
    false,
  );
  assert.equal((await state(h)).bills[0].balance, 130.55);
  assert(
    await api(h, "/api/bank-import", {
      ...stmt,
      lines: [
        { date: day, description: "Bay Plumbing debit", amount: "-130.55" },
      ],
    }),
  );
  await h.reload();
  await nav(h, "Books");
  await click(h, "Reconcile");
  await row(h, "Bay Plumbing debit");
  await click(h, "Record and match bill");
  await h.locator("h3").getByText("1 unmatched", { exact: true }).waitFor();
  const afterBills = await state(h);
  assert.equal(afterBills.bills[0].status, "Paid");
  assert.equal(
    afterBills.expenses.filter((e) => e.bill_id === bill.id).length,
    2,
  );
  assert.equal(
    afterBills.journal.filter((e) => e.memo.includes("IN-49")).length,
    2,
  );
  assert(
    await api(h, "/api/bill", {
      ...request,
      reference: "R-72",
      document: doc.id,
      repair: afterBills.repairs[0].id,
    }),
  );
  const duplicate = (await state(h)).bills.find((b) => b.invoice === "R-72");
  assert(
    await api(h, "/api/void-bill", {
      id: duplicate.id,
      notes: "Entered in error",
      revision: 0,
    }),
  );
  console.log(
    "Vendor isolation, bill approval, partial payments, duplicate prevention, bank matching and void passed",
  );
  const email = "other" + id + "@example.org";
  const nextYear = +day.slice(0, 4) + 1 + day.slice(4, 7) + "-28";
  await nav(h, "Tenants");
  await click(h, "Import rent roll");
  await h.getByLabel("Building", { exact: true }).fill("Park House");
  await h.getByLabel("Rent roll CSV").setInputFiles({
    name: "roll.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Unit,Tenant,Email,Lease From,Lease To,Rent,Deposit,Assistance,Authority,First Due,Prepaid Rent\nA,Test Resident," +
        email +
        ",2025-01-01," +
        nextYear +
        ",2100,1000,800,City," +
        day +
        ",1500.50\nB,Vacant,,,,2200,,,,,",
    ),
  });
  await fill(h, {
    address: "22 Demo Street",
    city: "San Jose",
    state: "CA",
    zip: "95112",
  });
  await h.getByText("Bring forward unpaid rent (optional)").click();
  await h.getByLabel("Unpaid rent CSV").setInputFiles({
    name: "balances.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Unit,Resident,Due date,Resident due,Agency due,Authority\nA,Test Resident,2025-02-01,50.25,350,City\nA,Test Resident,2025-03-01,75,0,",
    ),
  });
  await h.getByText("2 prior rent balances").waitFor();
  await h.getByText(/prepaid across 2 installments/).waitFor();
  await h.locator(".importConfirm input").check();
  await save(h, "Import 2 units");
  const importedState = await state(h);
  const offline = importedState.leases.find((l) => l.offline);
  assert.equal(offline.email, email);
  assert.equal(importedState.book.filter((e) => e.opening).length, 1);
  assert.equal(importedState.book.find((e) => e.opening).amount, 1000);
  const charges = importedState.payments.filter(
    (x) => x.lease_id === offline.lease_id && x.payment_type === "Rent",
  );
  assert(
    charges
      .filter((x) => !x.carried)
      .every(
        (x) => x.payment_date >= day && x.resident_due + x.prepaid === 1300,
      ),
  );
  assert.equal(
    (await state(z)).payments.filter((x) => x.lease_id === offline.lease_id)
      .length,
    0,
  );
  const prepaid = charges.filter((x) => x.prepaid);
  assert.equal(prepaid.length, 2);
  assert.equal(prepaid[1].resident_due, 0);
  assert.equal(prepaid[0].resident_due, 1099.5);
  assert.equal(prepaid[0].assistance, 800);
  assert(
    !importedState.book.some((b) =>
      prepaid.some((x) => x.payment_id === b.payment_id),
    ),
  );
  const settle = (x) => ({
    property: offline.property_id,
    id: x.payment_id,
    method: "Cash",
  });
  assert.equal(await api(h, "/api/pay", settle(prepaid[1])), false);
  assert.equal(
    await api(h, "/api/share", {
      ...share,
      id: prepaid[0].payment_id,
      future: false,
    }),
    false,
  );
  assert.equal(
    await api(h, "/api/pay", {
      ...settle(prepaid[0]),
      amount: "1100",
      revision: prepaid[0].revision,
    }),
    false,
  );
  assert(await api(h, "/api/pay", settle(prepaid[0])));
  const settled = await state(h);
  assert.deepEqual(
    settled.book
      .filter((b) => b.payment_id === prepaid[0].payment_id)
      .map((b) => b.amount),
    [1099.5],
  );
  console.log("Prepaid rent applied without double counting or overcharging");
  const balances = charges.filter((x) => x.carried);
  assert.equal(balances.length, 2);
  const priorRent = balances.find((x) => x.assistance === 350);
  assert.equal(priorRent.resident_due, 50.25);
  assert.equal(
    importedState.book.some((x) => x.payment_id === priorRent.payment_id),
    false,
  );
  assert(
    await api(h, "/api/pay", {
      property: offline.property_id,
      id: priorRent.payment_id,
      method: "Cash",
    }),
  );
  const collected = (await state(h)).book.filter(
    (x) => x.payment_id === priorRent.payment_id,
  );
  assert.equal(collected.length, 1);
  assert.equal(collected[0].amount, 50.25);
  const duplicateRoll = {
    request: uuid(),
    building: "Park House",
    address: "22 Demo Street",
    city: "San Jose",
    state: "CA",
    zip: "95112",
    roll: [
      { unit: "C", rent: "2100", vacant: true },
      { unit: "A", rent: "2100", vacant: true },
    ],
  };
  assert.equal(await api(h, "/api/import-roll", duplicateRoll), false);
  assert.equal(
    (await state(h)).groups.filter((g) => g.building === "Park House").length,
    2,
  );
  await nav(h, "Tenants");
  await groupRow(h, "Park House", "Test Resident");
  await click(h, "Invite resident");
  await click(h, "Create invitation");
  const tenantLink = await h.getByLabel("Invitation link").inputValue();
  await z.goto(tenantLink);
  await fill(z, { phone: "5555555555" });
  await save(z, "Accept invitation");
  const approvedAccount = (await state(h)).applications.find(
    (a) => a.property_id === offline.property_id,
  );
  const connect = {
    id: offline.lease_id,
    property: offline.property_id,
    to: approvedAccount.application_id,
    email,
  };
  assert.equal(await api(r, "/api/connect-resident", connect), false);
  assert.equal(
    await api(h, "/api/connect-resident", {
      ...connect,
      email: "wrong@example.org",
    }),
    false,
  );
  assert.equal((await state(z)).leases.length, 0);
  assert(await api(h, "/api/connect-resident", connect));
  assert.equal(await api(h, "/api/connect-resident", connect), false);
  assert.equal((await state(z)).leases[0].lease_id, offline.lease_id);
  assert.equal((await state(z)).payments.length, charges.length + 1);
  const linkedBalance = (await state(z)).payments.find(
    (x) => x.payment_id === priorRent.payment_id,
  );
  assert.equal(linkedBalance.resident_due, 0);
  assert.equal(linkedBalance.assistance, 350);
  console.log(
    "Prior balances, cash recognition and linked resident access passed",
  );
  console.log(
    "Import, opening deposit, duplicate rollback and verified lease linking passed",
  );
  await click(h, "Close");
  await nav(h, "Applications");
  await groupRow(h, "Private", "Other Lee");
  await click(h, "Set lease terms");
  await h.locator("[name=kind]").selectOption("monthly");
  assert.equal(await h.locator("[name=end]").count(), 0);
  await fill(h, { deposit: "0" });
  await save(h, "Create lease");
  const openLease = (await state(h)).leases.find(
    (l) => l.end_date === "9999-12-31",
  );
  const installments = async (l) =>
    (await state(h)).payments.filter(
      (x) => x.lease_id === l.lease_id && x.payment_type === "Rent",
    );
  const schedule = await installments(openLease);
  assert.equal(schedule.length, 25);
  assert(
    await api(h, "/api/share", { ...share, id: schedule.at(-1).payment_id }),
  );
  assert.equal((await installments(openLease))[0].assistance, 1300);
  const term = (l) => ({
    property: l.property_id,
    id: l.lease_id,
    current: l.end_date,
    notes: "Signed agreement",
  });
  const moveOut = { ...term(openLease), end: lease.end_date };
  assert.equal(await api(z, "/api/end-lease", moveOut), false);
  assert(
    await api(h, "/api/pay", {
      property: openLease.property_id,
      id: schedule[0].payment_id,
      method: "Cash",
    }),
  );
  assert.equal(await api(h, "/api/end-lease", moveOut), false);
  const previous = await installments(lease);
  await nav(h, "Leases");
  await row(h, "Example, Unit 301");
  await h.getByText("Continue month-to-month", { exact: true }).click();
  await h
    .locator(".termActions details[open] [name=notes]")
    .fill("Signed agreement");
  await save(h, "Confirm continuation");
  assert.equal(await api(h, "/api/continue-monthly", term(lease)), false);
  const added = (await installments(lease)).filter(
    (x) => x.payment_date > lease.end_date,
  );
  assert.equal(added.length, 25);
  assert.equal(added[0].assistance, previous[0].assistance);
  await row(h, "Example, Unit 301");
  await h.getByText("Record move-out", { exact: true }).click();
  await fill(h, { end: lease.end_date, notes: "Signed agreement" });
  await h.getByText(/25 later installments/).waitFor();
  await save(h, "Confirm move-out");
  assert.deepEqual(await installments(lease), previous);
  assert.equal(
    await api(h, "/api/pay", {
      property: lease.property_id,
      id: added[0].payment_id,
      method: "Cash",
    }),
    false,
  );
  assert(
    await api(h, "/api/import-roll", {
      ...duplicateRoll,
      request: uuid(),
      roll: [
        {
          unit: "C",
          resident: "Monthly Resident",
          rent: "2100",
          start: day,
          firstDue: day,
          monthly: true,
        },
      ],
    }),
  );
  assert.equal(
    (await state(h)).leases.filter((l) => l.end_date === "9999-12-31").length,
    2,
  );
  console.log(
    "Monthly creation, import, continuation, payment protection and move-out passed",
  );
  await nav(h, "Payments");
  await pickChoice(h, "Status", "Rent aging");
  await h.getByLabel("Filter results", { exact: true }).fill("Prior rent");
  await h.getByText("91+ days", { exact: true }).waitFor();
  assert.equal(await h.locator(".collections .row").count(), 2);
  const oldRows = await h.locator(".collections tbody tr").last().innerText();
  assert(oldRows.includes("$75") && oldRows.includes("$350"));
  console.log(
    "Rent aging separates agency and resident balances across periods",
  );
  await nav(h, "Overview");
  await click(h, "Open Example");
  await click(h, "Insights");
  await h.getByText("Trailing 12 months").waitFor();
  assert(
    !(await h.locator(".performance").innerText()).includes("Invalid Date"),
  );
  const exportT12 = h.waitForEvent("download");
  await click(h, "Export T12");
  assert((await exportT12).suggestedFilename().includes("rental-performance"));
  await click(h, "Rent");
  await h.getByText("Potential", { exact: true }).waitFor();
  await nav(h, "Overview");
  await click(h, "Add property");
  await click(h, "Single unit or home");
  await h.getByLabel("Property memorandum").setInputFiles({
    name: "listing.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Property Name: Elm Court\n123 Main St, San Jose, CA 95112\nAverage rent: $2,100\nUnits: 3",
    ),
  });
  await click(h, "Fill one unit");
  assert.equal(await h.locator("[name=city]").inputValue(), "San Jose");
  assert.equal(await h.locator("[name=rent]").inputValue(), "2100");
  assert.equal(await h.locator("[name=available]").isChecked(), false);
  await click(h, "Migrate from AppFolio");
  await h.getByLabel("Rent roll CSV").setInputFiles({
    name: "export.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'Rent Roll\nProperty,Unit,Tenant,Lease From,Lease To,Rent,Market Rent,First Due\n"Elm - 123 Main St, San Jose, CA 95112",A,Vacant,,,,2200,\n"Maple - 55 Park St, San Jose, CA 95112",B,Vacant,,,,2300,\nTotals,,,,,,,',
    ),
  });
  await h.getByText(/Review a property/).waitFor();
  assert.equal(await h.locator("[name=address]").inputValue(), "123 Main St");
  await h.getByLabel(/Property in file/).selectOption("1");
  assert.equal(await h.locator("[name=address]").inputValue(), "55 Park St");
  await h.locator(".importConfirm input").check();
  await h.getByText("Edit row 1").click();
  await h.getByLabel("Rent for row 1", { exact: true }).fill("2375");
  assert.equal(await h.locator(".importConfirm input").isChecked(), false);
  await h.locator(".importConfirm input").check();
  await save(h, "Import 1 unit");
  assert((await state(h)).properties.some((p) => p.rent_amount === 2375));
  assert((await state(h)).groups.some((g) => g.building === "Maple"));
  assert(!(await state(h)).groups.some((g) => g.building === "Elm"));
  console.log(
    "T12, memorandum prefill and multi-building AppFolio migration passed",
  );
  await nav(h, "Overview");
  await h.locator(".cxBuilding").first().waitFor();
  assert.equal(await h.locator(".performance").count(), 0);
  await click(h, "Add property");
  const building = {
    building: "Garden Court",
    address: "21 Oak St",
    city: "Austin",
    state: "TX",
    zip: "78702",
  };
  await fill(h, { ...building, count: "3", labels: "1A,1B,1C" });
  await save(h, "Create complex");
  await h.getByRole("heading", { name: building.building }).waitFor();
  assert.equal(await h.locator(".cxEdit").count(), 3);
  const beforeEdit = await state(h);
  const complex = beforeEdit.complexes.find(
    (c) => c.building === building.building,
  );
  const members = beforeEdit.groups.filter((g) => g.complex_id === complex.id);
  assert.equal(members.length, 3);
  assert(
    beforeEdit.properties
      .filter((p) => members.some((g) => g.property_id === p.property_id))
      .every((p) => !p.is_available && p.rent_amount === 0),
  );
  assert(!(await api(h, "/api/complex", { ...building, units: ["4"] })));
  assert(
    !(await api(h, "/api/complex", {
      ...building,
      building: "Duplicate",
      address: "43 Elm",
      units: ["a", "A"],
    })),
  );
  assert(!(await state(z)).complexes.some((c) => c.id === complex.id));
  await click(h, "Edit unit 1B");
  await fill(h, { unit: "2A", rent: "1795", beds: "2", baths: "1" });
  await save(h, "Save changes");
  await h.reload();
  await h.getByRole("button", { name: "Edit unit 2A" }).waitFor();
  const saved = (await state(h)).properties.find(
    (p) => p.property_id === members.find((g) => g.unit === "1B").property_id,
  );
  assert.equal(saved.rent_amount, 1795);
  assert.equal(saved.address_line1, "21 Oak St, Unit 2A");
  await click(h, "Add unit");
  await fill(h, { unit: "4", rent: "2000" });
  await save(h, "Add unit");
  assert.equal(await h.locator(".cxEdit").count(), 4);
  await click(h, "Insights");
  await h.getByText("Trailing 12 months").waitFor();
  assert(!(await h.locator(".performance").innerText()).includes("Park House"));
  await click(h, "← Back to overview");
  assert.equal(await h.evaluate(() => location.hash), "");
  await h
    .getByRole("button", { name: "Import rent roll", exact: true })
    .waitFor();
  await click(h, "Migrate from AppFolio");
  await h.getByLabel("Rent roll CSV").waitFor();
  await save(h, "Close");
  await click(h, "Open Garden Court");
  await h.getByPlaceholder("Find unit or resident").fill("2A");
  assert.equal(await h.locator(".cxEdit").count(), 1);
  console.log(
    "Complex creation, isolation, duplicate prevention, unit edits, reload and search passed",
  );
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

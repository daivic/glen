// Run against the synthetic renter demo. Mock the room feeds; never submit a post.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = new URL(process.env.TEST_URL || "http://localhost:3000");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  for (const width of [375, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(5000);
    const rooms = ["Maple", "Cedar"].map((building) => ({
      id: building,
      building,
      alias: "Neighbor Test",
    }));
    let expired = false;
    await page.route("**/api/neighbors*", (route) => {
      const url = new URL(route.request().url());
      assert.equal(route.request().method(), "GET");
      if (expired) return route.fulfill({ status: 403, body: "Lease ended" });
      const room = url.searchParams.get("room");
      return route.fulfill({
        json: room
          ? {
              posts: [
                {
                  id: room,
                  body: `Hello ${room}`,
                  alias: "Neighbor Other",
                  mine: false,
                },
              ],
            }
          : { rooms },
      });
    });
    await page.goto(new URL("/?demo=renter#neighbors", base).href);
    await page.getByText("Hello Maple").waitFor();
    const stream = page.getByRole("log");
    assert.ok(
      await stream.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)
    );
    const draft = page.locator(".nbComposer textarea");
    await draft.fill("Private to Maple");
    await page.getByRole("tab", { name: "Cedar" }).click();
    await page.getByText("Hello Cedar").waitFor();
    assert.equal(await draft.inputValue(), "");
    assert.doesNotMatch(await stream.innerText(), /Maple/);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    expired = true;
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange"))
    );
    await page.getByText("Lease ended").waitFor();
    assert.doesNotMatch(await stream.innerText(), /Hello/);
    await page.close();
    console.log(`Neighbors passed at ${width}px`);
  }
} finally {
  await browser.close();
}

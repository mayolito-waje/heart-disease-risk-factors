import { chromium } from "playwright";

const BASE = "http://127.0.0.1:5000/";
const errors = [];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});

async function shot(target, path) {
  await target.evaluate(() => window.scrollTo(0, 0));
  await target.waitForTimeout(450);
  await target.screenshot({ path, fullPage: true });
}

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: /See what moves the/i }).waitFor();
await page.addStyleTag({ content: ".toast{display:none !important;}" });
await page.waitForTimeout(1000);
await shot(page, "/tmp/ui-desktop.png");

// Manual input with the default profile.
await page.getByRole("button", { name: /Estimate likelihood/i }).click();
await page.getByText("Simulation result").waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
await shot(page, "/tmp/ui-manual.png");

// Real held-out person.
await page.getByRole("button", { name: /Load a test-set person/i }).click();
await page.getByText("Simulation result").waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
await shot(page, "/tmp/ui-result.png");

await page.getByRole("button", { name: /Reveal answer/i }).click();
await page.getByText(/Survey answer:/).waitFor({ timeout: 15000 });
await page.waitForTimeout(700);
await shot(page, "/tmp/ui-revealed.png");

await page.getByRole("radio", { name: /Gradient boosting/i }).click();
await page.getByRole("heading", { name: "Gradient boosting" }).waitFor({
  timeout: 30000,
});
await page.waitForTimeout(900);
await shot(page, "/tmp/ui-hgb.png");

await page.getByRole("button", { name: "History" }).click();
await page.getByRole("heading", { name: "Simulation history" }).waitFor();
await page.waitForTimeout(800);
await shot(page, "/tmp/ui-history.png");

await page.getByRole("button", { name: "Model card" }).click();
await page.getByRole("heading", { name: /What this simulator is built on/i }).waitFor();
await page.waitForTimeout(600);
await shot(page, "/tmp/ui-about.png");

// Mobile layout + auto-scroll to result.
const mobile = await context.newPage();
mobile.on("pageerror", (error) => errors.push(`mobile pageerror: ${error.message}`));
mobile.on("console", (message) => {
  if (message.type() === "error") errors.push(`mobile console: ${message.text()}`);
});
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(BASE, { waitUntil: "networkidle" });
await mobile.getByRole("heading", { name: /See what moves the/i }).waitFor();
await mobile.addStyleTag({ content: ".toast{display:none !important;}" });
await mobile.waitForTimeout(900);
await shot(mobile, "/tmp/ui-mobile.png");

await mobile.getByRole("button", { name: /Load a test-set person/i }).click();
await mobile.getByText("Simulation result").waitFor({ timeout: 30000 });
await mobile.waitForTimeout(1600);
const scrollY = await mobile.evaluate(() => window.scrollY);
if (scrollY < 100) errors.push(`mobile did not auto-scroll to the result (y=${scrollY})`);
await mobile.screenshot({ path: "/tmp/ui-mobile-result.png", fullPage: false });

await browser.close();

if (errors.length) {
  console.error("Browser errors:\n" + errors.join("\n"));
  process.exit(1);
}
console.log(`UI smoke test passed (mobile result scrollY=${Math.round(scrollY)}); screenshots in /tmp/ui-*.png`);

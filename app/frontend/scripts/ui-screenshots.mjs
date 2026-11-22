import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const OUT = join(ROOT, "docs/images");
const BASE = process.env.UI_BASE_URL ?? "http://127.0.0.1:5000/";
mkdirSync(OUT, { recursive: true });

let browser;
try {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    headless: true,
  });
} catch {
  browser = await chromium.launch({ headless: true });
}

const page = await browser.newPage({
  viewport: { width: 1400, height: 960 },
  deviceScaleFactor: 1,
});
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

async function ready() {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: /See what moves the/i }).waitFor();
await page.addStyleTag({ content: ".toast{display:none !important;}" });
await ready();
await page.screenshot({ path: join(OUT, "ui-home.png") });

// Create a manual run, then load and reveal a held-out person.
await page.getByRole("button", { name: /Estimate likelihood/i }).click();
await page.getByText("Simulation result").waitFor({ timeout: 30000 });
await page.waitForTimeout(900);
await page.getByRole("button", { name: /Load a test-set person/i }).click();
await page.getByText("Simulation result").waitFor({ timeout: 30000 });
await page.waitForTimeout(900);
await page.getByRole("button", { name: /Reveal answer/i }).click();
await page.getByText(/Survey answer:/).waitFor({ timeout: 15000 });
await page.waitForTimeout(900);
await page.evaluate(() => {
  document.querySelector(".result-column")?.scrollIntoView({
    behavior: "instant",
    block: "center",
  });
});
await page.waitForTimeout(700);
await page.screenshot({ path: join(OUT, "ui-result.png") });

await page.getByRole("button", { name: "History" }).click();
await page.getByRole("heading", { name: "Simulation history" }).waitFor();
await ready();
await page.screenshot({ path: join(OUT, "ui-history.png") });

await page.getByRole("button", { name: "Model card" }).click();
await page.getByRole("heading", { name: /What this simulator is built on/i }).waitFor();
await ready();
await page.screenshot({ path: join(OUT, "ui-model-card.png") });

await browser.close();

if (errors.length) {
  console.error("Browser errors:\n" + errors.join("\n"));
  process.exit(1);
}
console.log(`Screenshots written to ${OUT}`);

const { chromium } = require("playwright"); // "@playwright/test" also works
const { spawn } = require("child_process");
const fs = require("fs");
 
const CONFIG = {
  chromePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  profileDir: "C:\\chrome-debug-profile",
  port: 9222,
  url: "https://www.linkedin.com/mynetwork/",
  heading: "Suggestions for you",
  keywords: ["qa", "sqa", "automation", "pruebas", "testing", "playwright"],
  maxSearchScrolls: 15,
  maxIdleRounds: 4,
  maxLoadRounds: 40,
};
 
// Whole words only, case-insensitive
const KEYWORD_REGEX = new RegExp(`\\b(${CONFIG.keywords.join("|")})\\b`, "i");
const ENDPOINT = `http://127.0.0.1:${CONFIG.port}`;
 
async function isChromeReady() {
  try {
    const res = await fetch(`${ENDPOINT}/json/version`); // Node 18+
    return res.ok;
  } catch {
    return false;
  }
}
 
async function startChrome(timeoutMs = 15_000) {
  if (await isChromeReady()) return; // reuse the one already open
 
  if (!fs.existsSync(CONFIG.chromePath)) {
    throw new Error(`Chrome not found at: ${CONFIG.chromePath}`);
  }
 
  const chrome = spawn(
    CONFIG.chromePath,
    [`--remote-debugging-port=${CONFIG.port}`, `--user-data-dir=${CONFIG.profileDir}`],
    { detached: true, stdio: "ignore" }
  );
  chrome.on("error", (err) => console.error("Error starting Chrome:", err));
  chrome.unref();
 
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isChromeReady()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Chrome did not open the debugging port in time");
}
 
const scrollMain = (page, pixels) =>
  page.locator("main").evaluate((el, px) => el.scrollBy(0, px), pixels);
 
async function findSection(page) {
  const heading = page.locator("h2", { hasText: CONFIG.heading }).first();
 
  for (let i = 0; i < CONFIG.maxSearchScrolls; i++) {
    if (await heading.count()) {
      return heading.locator('xpath=following::div[@role="list"][1]');
    }
    await scrollMain(page, 400);
    await page.waitForTimeout(1000);
  }
  throw new Error(`Section "${CONFIG.heading}" not found`);
}
 
// Reads every card currently in the DOM in a single round trip
const readCards = (list) =>
  list.locator('[role="listitem"]').evaluateAll((items) =>
    items.map((item) => {
      const spans = item.querySelectorAll('a[href*="/in/"] p span');
      return {
        url: item.querySelector('a[href*="/in/"]')?.href.split("?")[0] ?? null,
        name: spans[0]?.textContent.trim() ?? "",
        role: spans[1]?.textContent.trim() ?? "",
      };
    })
  );
 
async function collectProfiles(page, list) {
  const profiles = new Map(); // key: profile URL, so no duplicates
  let idleRounds = 0;
 
  for (let round = 0; round < CONFIG.maxLoadRounds; round++) {
    const before = profiles.size;
    for (const card of await readCards(list)) {
      if (card.url) profiles.set(card.url, card);
    }
 
    idleRounds = profiles.size > before ? 0 : idleRounds + 1;
    if (idleRounds >= CONFIG.maxIdleRounds) break;
 
    await scrollMain(page, 500);
    await page.waitForTimeout(1200);
  }
  return [...profiles.values()];
}
 
async function main() {
  await startChrome();
  const browser = await chromium.connectOverCDP(ENDPOINT);
 
  try {
    const context = browser.contexts()[0];
    const page = await context.newPage();
 
    await page.goto(CONFIG.url, { waitUntil: "domcontentloaded" });
 
    if (/\/(login|authwall|checkpoint|uas)/.test(page.url())) {
      throw new Error("Not logged in. Sign in in the Chrome window and run again.");
    }
 
    const list = await findSection(page);
    await list.locator('[role="listitem"]').first().waitFor();
 
    const profiles = await collectProfiles(page, list);
    const matches = profiles.filter((p) => KEYWORD_REGEX.test(p.role));
 
    console.log(`Profiles read: ${profiles.length}. Matches: ${matches.length}`);
    console.table(matches);
  } finally {
    await browser.close(); // disconnects the script from Chrome
  }
}
 
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
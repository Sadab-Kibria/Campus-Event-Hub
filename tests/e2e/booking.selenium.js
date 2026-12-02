/**
 * Selenium End-to-End Test for Campus Event & Ticketing Hub
 * Prerequisites:
 *   1. Next.js app running at http://localhost:3000 (`npm run dev` or `npm start`)
 *   2. Google Chrome installed (Selenium 4 Selenium Manager resolves chromedriver automatically)
 *
 * Run: npm run test:e2e
 */
const assert = require("assert");
const { Builder, By, until } = require("selenium-webdriver");
const chrome = require("selenium-webdriver/chrome");

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";

async function runE2EBookingTest() {
  const options = new chrome.Options();
  options.addArguments("--headless=new", "--no-sandbox", "--disable-dev-shm-usage");

  const driver = await new Builder()
    .forBrowser("chrome")
    .setChromeOptions(options)
    .build();

  try {
    console.log(`Navigating to ${BASE_URL}...`);
    await driver.get(BASE_URL);

    // 1. Wait for page heading and seeded events to hydrate & render
    await driver.wait(until.elementLocated(By.css("h1")), 10000);
    await driver.wait(
      until.elementLocated(By.css('[data-testid="book-btn-evt-techfest-2026"]')),
      10000
    );
    const heading = await driver.findElement(By.css("h1")).getText();
    assert(
      heading.includes("Campus Event & Ticketing Hub"),
      `Expected main heading, got: ${heading}`
    );

    // 2. Register a unique STUDENT account so the test is repeatable
    const uniqueSuffix = Date.now();
    const testEmail = `e2e.student.${uniqueSuffix}@student.ruet.ac.bd`;

    const nameInput = await driver.findElement(By.id("reg-name"));
    const emailInput = await driver.findElement(By.id("reg-email"));
    await nameInput.clear();
    await nameInput.sendKeys("E2E Test Student");
    await emailInput.clear();
    await emailInput.sendKeys(testEmail);

    const registerBtn = await driver.findElement(
      By.xpath("//button[contains(text(), 'Register Account')]")
    );
    await registerBtn.click();

    await driver.wait(until.elementLocated(By.id("status-banner")), 10000);
    const regBanner = await driver.findElement(By.id("status-banner")).getText();
    assert(
      regBanner.includes("Registered E2E Test Student"),
      `Expected registration confirmation, got: ${regBanner}`
    );

    // 3. Select STUDENT pricing strategy and IN_APP notification channel
    await driver.findElement(By.id("tier-STUDENT")).click();
    await driver.findElement(By.id("channel-IN_APP")).click();

    // 4. Book a ticket for the first seeded event
    const eventId = "evt-techfest-2026";
    const seatsBeforeText = await driver
      .findElement(By.css(`[data-testid="seats-${eventId}"]`))
      .getText();
    const seatsBefore = parseInt(seatsBeforeText.split(":")[1].trim().split("/")[0], 10);

    const bookBtn = await driver.findElement(
      By.css(`[data-testid="book-btn-${eventId}"]`)
    );
    await bookBtn.click();

    // 5. Verify confirmation banner, decremented seat count, and analytics update
    await driver.wait(async () => {
      const els = await driver.findElements(By.id("status-banner"));
      if (els.length === 0) return false;
      const text = await els[0].getText();
      return text.includes("confirmed!");
    }, 10000);

    const bookingBanner = await driver.findElement(By.id("status-banner")).getText();
    assert(
      bookingBanner.includes("Paid BDT 200 (STUDENT)") &&
        bookingBanner.includes("Alert sent via IN_APP"),
      `Unexpected booking confirmation message: ${bookingBanner}`
    );

    const seatsAfterText = await driver
      .findElement(By.css(`[data-testid="seats-${eventId}"]`))
      .getText();
    const seatsAfter = parseInt(seatsAfterText.split(":")[1].trim().split("/")[0], 10);
    assert.strictEqual(
      seatsAfter,
      seatsBefore - 1,
      `Expected available seats to decrement from ${seatsBefore} to ${seatsBefore - 1}`
    );

    const bookingsListText = await driver.findElement(By.id("bookings-list")).getText();
    assert(
      bookingsListText.includes(eventId),
      "Expected confirmed booking to appear in My Confirmed Tickets list"
    );

    console.log("Selenium E2E booking test passed successfully.");
  } finally {
    await driver.quit();
  }
}

runE2EBookingTest().catch((err) => {
  console.error("Selenium E2E test failed:", err);
  process.exit(1);
});

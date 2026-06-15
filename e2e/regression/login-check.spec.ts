import { test, expect, Page } from "@playwright/test";
import { clearBrowserStorageBeforeLogin, hasE2eAuth } from "../helpers/auth";
import { blockLoginBootstrapRedirect } from "../helpers/loginBootstrap";

console.log("EMAIL:", JSON.stringify(process.env.E2E_LOGIN_EMAIL));
console.log("PASSWORD set:", !!process.env.E2E_LOGIN_PASSWORD); test("login check", async ({ page }) => {
    const email = process.env.E2E_LOGIN_EMAIL?.trim();
    const password = process.env.E2E_LOGIN_PASSWORD;

    await blockLoginBootstrapRedirect(page);
    await clearBrowserStorageBeforeLogin(page.context(), page);

    await page.waitForSelector("input[placeholder='Enter Your Email']");
    await page.getByPlaceholder("Enter Your Email").fill(email!);
    await page.getByPlaceholder("Password").fill(password!);

    const checkbox = page.getByRole("checkbox").first();
    const isChecked = await checkbox.isChecked().catch(() => false);
    if (!isChecked) {
        await page
            .locator("label:has(input[type='checkbox']), [class*='checkbox']")
            .first()
            .click()
            .catch(() => checkbox.check());
    }

    const loginBtn = page.getByRole("button", { name: "Login" });
    await expect(loginBtn).toBeEnabled({ timeout: 10_000 });
    await loginBtn.click();

    // Wait longer for toast and redirect
    await page.waitForTimeout(5000);

    // ── Toaster capture ──
    const toaster = page.locator(
        [
            "[role='alert']",
            "[role='status']",
            ".MuiSnackbar-root",
            ".MuiAlert-root",
            "[class*='toast']",
            "[class*='snack']",
            "[class*='notification']",
            "[class*='error']",
        ].join(", ")
    );

    const toastCount = await toaster.count();
    if (toastCount > 0) {
        for (let i = 0; i < toastCount; i++) {
            const toastText = await toaster.nth(i).textContent();
            console.log(`🔔 Toast [${i}]:`, toastText?.trim());
        }
        await page.screenshot({ path: "test-results/login-toast.png" });
        console.log("📸 Screenshot saved to test-results/login-toast.png");
    } else {
        console.log("No toast detected");
    }

    // ── Give more time for redirect ──
    await expect(page).not.toHaveURL(/\/login/, { timeout: 180_000 }); // 3 minutes
    console.log("✅ Login successful! Current URL:", page.url());
    await page.goto("/app/setup");
});
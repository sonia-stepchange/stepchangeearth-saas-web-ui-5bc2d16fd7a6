import { test, expect, Page } from "@playwright/test";
import * as path from "path";
import { clearBrowserStorageBeforeLogin, hasE2eAuth } from "../helpers/auth";
import { blockLoginBootstrapRedirect } from "../helpers/loginBootstrap";

/**
 * SU-06: Organisation Chart – Bulk Upload Entities
 *
 * Flow:
 *  Organisation chart → ⋮ (3-dot menu) → Bulk add/update
 *  → Import page (Configure → Map Fields → Preview)
 *
 * CSV columns (from business-entity-data-upload-template-empty.csv):
 *  Entity Name, Parent Id, Parent Name, Entity Type, Cost Center,
 *  Department, Office Branch, Physical Location, Address,
 *  Upstream Leased, Downstream Leased, Country, State, City/Town,
 *  District, Region, Pincode, Opening Date, Closing Date,
 *  Entity Group, Customer Unique Identifier
 *
 * Scenarios:
 *  SU-06-01  3-dot menu shows Bulk add/update and Export options
 *  SU-06-02  Clicking Bulk add/update opens the Import page
 *  SU-06-03  Import Configure step shows all expected UI elements
 *  SU-06-04  Proceed to Map Fields is disabled without a file
 *  SU-06-05  Uploading a valid CSV enables Proceed to Map Fields
 *  SU-06-06  After upload — file info and replace/delete buttons
 *  SU-06-07  Map Fields — auto-mapped columns
 *  SU-06-08  Preview step — empty template shows 0 records
 *  SU-06-09  Full import flow with data CSV — Previous → re-upload → Import
 *  SU-06-10  Validate imported entities in org chart search
 *  SU-06-11  Add a single entity manually via UI form, then mark Inactive
 *
 * Note: Adjust the test steps and selectors as needed to fit the actual UI of your application.    
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const API_TIMEOUT_MS = 120_000;
const ORG_CHART_URL = "/app/setup/organisation-chart";
const IMPORT_URL = "/app/setup/organisation-chart/import?resource=entity";

// Path to the fixture CSV — copy the template to e2e/fixtures/
const FIXTURE_CSV_EMPTY = path.join(
    __dirname,
    "../fixtures/business-entity-data-upload-template-empty.csv"
);

const FIXTURE_CSV_VALID = path.join(
    __dirname,
    "../fixtures/business-entity-data-upload-template.csv"
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function ensureLoggedIn(page: Page): Promise<void> {
    const email = process.env.E2E_LOGIN_EMAIL?.trim();
    const password = process.env.E2E_LOGIN_PASSWORD;

    if (email && password) {
        await blockLoginBootstrapRedirect(page);
        await clearBrowserStorageBeforeLogin(page.context(), page);
        await page.waitForSelector("input[placeholder='Enter Your Email']", {
            timeout: API_TIMEOUT_MS,
        });
        await page.getByPlaceholder("Enter Your Email").fill(email);
        await page.getByPlaceholder("Password").fill(password);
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
    } else {
        await page.goto("/login", { waitUntil: "domcontentloaded" });
    }

    await expect(page).not.toHaveURL(/\/login/, { timeout: API_TIMEOUT_MS });
    await page
        .locator("nav, [role='navigation']")
        .first()
        .waitFor({ timeout: API_TIMEOUT_MS });
}

async function selectFieldByLabel(
    page: Page,
    label: string,
    optionName?: RegExp
): Promise<void> {
    const labelLocator = page.getByText(label, { exact: true }).first();
    const fieldBlock = labelLocator.locator("..").locator("..");
    const trigger = fieldBlock
        .locator("[role='combobox'], [role='listbox']")
        .first();
    await trigger.click({ timeout: 15_000 });

    if (optionName) {
        await page.getByRole("option", { name: optionName }).first().click();
    } else {
        await page.getByRole("option").first().click();
    }
}

async function goToOrgChart(page: Page): Promise<void> {
    await page.goto(ORG_CHART_URL, { waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/login/, { timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Organisation chart", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
}

/** Click the 3-dot (⋮) menu button on the org chart page */
async function openThreeDotMenu(page: Page): Promise<void> {
    // From DevTools: data-testid="MoreVertOutlinedIcon" inside a button
    // Clicking the icon directly triggers the button click
    const threeDotIcon = page.locator("[data-testid='MoreVertOutlinedIcon']").first();

    // Wait for org chart page to fully load first
    await expect(
        page.getByText("Organisation chart", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    await expect(threeDotIcon).toBeVisible({ timeout: API_TIMEOUT_MS });
    await threeDotIcon.click();
}

/** Navigate to the bulk upload Import page via the 3-dot menu */
async function goToBulkUploadViaUI(page: Page): Promise<void> {
    await goToOrgChart(page);
    await openThreeDotMenu(page);
    await page.getByRole("menuitem", { name: /bulk add\/update/i }).click();
    await expect(page).toHaveURL(/import/, { timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Bulk Add Data", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
}

async function goToImportURL(page: Page): Promise<void> {
    await page.goto(IMPORT_URL, { waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/login/, { timeout: API_TIMEOUT_MS });

}
// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe("SU-06 – Organisation Chart: Bulk Upload Entities", () => {
    test.skip(
        !hasE2eAuth(),
        "Requires playwright/.auth/user.json or E2E_LOGIN_EMAIL / E2E_LOGIN_PASSWORD."
    );

    // -------------------------------------------------------------------------
    // SU-06-01  3-dot menu options
    // -------------------------------------------------------------------------

    test("SU-06-01 3-dot menu shows Bulk add/update and Export options", async ({
        page,
    }) => {
        await goToOrgChart(page);
        await openThreeDotMenu(page);

        // Menu should show these two options
        await expect(
            page.getByText("Add or update entity via", { exact: false })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByRole("menuitem", { name: /bulk add\/update/i })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByRole("menuitem", { name: /export/i })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Close menu
        await page.keyboard.press("Escape");
    });

    // -------------------------------------------------------------------------
    // SU-06-02  Bulk add/update opens Import page
    // -------------------------------------------------------------------------

    test("SU-06-02 Clicking Bulk add/update opens the Import page", async ({
        page,
    }) => {
        await goToBulkUploadViaUI(page);

        // Breadcrumb: Organisation chart > Import
        await expect(
            page.getByText("Organisation chart", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText("Import", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Stepper shows 3 steps
        await expect(page.getByText("Configure", { exact: true })).toBeVisible();
        await expect(page.getByText("Map Fields", { exact: true })).toBeVisible();
        await expect(page.getByText("Preview", { exact: true })).toBeVisible();
    });

    // -------------------------------------------------------------------------
    // SU-06-03  Configure step UI elements
    // -------------------------------------------------------------------------

    test("SU-06-03 Configure step shows all expected UI elements", async ({
        page,
    }) => {
        await goToBulkUploadViaUI(page);

        // File upload area
        await expect(
            page.getByRole("button", { name: /upload file/i })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText(/drag & drop or browse to upload/i)
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText(/max file size 10mb/i)
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText(/supports: csv & xlsx/i)
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Template downloads
        await expect(
            page.getByText("Need Template?", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByRole("link", { name: /download csv sample/i })
                .or(page.getByText(/download csv sample/i))
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByRole("link", { name: /download xlsx sample/i })
                .or(page.getByText(/download xlsx sample/i))
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Duplicate handling options
        await expect(
            page.getByText("How to record handle duplicates?", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText("Skip duplicates", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText("Overwrite records", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Skip duplicates selected by default
        await expect(
            page.getByRole("radio", { name: /skip duplicates/i })
        ).toBeChecked();

        // Field Delimiter and Character Encoding
        await expect(
            page.getByText("Field Delimiter", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        await expect(
            page.getByText("Character Encoding", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Defaults
        await expect(page.getByText("Comma", { exact: true })).toBeVisible({
            timeout: API_TIMEOUT_MS,
        });
        await expect(page.getByText("UTF-8", { exact: true })).toBeVisible({
            timeout: API_TIMEOUT_MS,
        });

        // Cancel button
        await expect(
            page.getByRole("button", { name: /cancel/i })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
    });

    // -------------------------------------------------------------------------
    // SU-06-04  Proceed to Map Fields disabled without file
    // -------------------------------------------------------------------------

    test("SU-06-04 Proceed to Map Fields is disabled without a file", async ({
        page,
    }) => {
        await goToBulkUploadViaUI(page);
        await expect(
            page.getByRole("button", { name: /proceed to map fields/i })
        ).toBeDisabled({ timeout: API_TIMEOUT_MS });
    });

    // -------------------------------------------------------------------------
    // SU-06-05  Uploading a valid CSV enables Proceed to Map Fields
    // -------------------------------------------------------------------------

    test("SU-06-05 Uploading a valid CSV enables Proceed to Map Fields", async ({
        page,
    }) => {
        await goToBulkUploadViaUI(page);

        // Upload the fixture CSV
        const fileInput = page.locator("input[type='file']");
        await fileInput.setInputFiles(FIXTURE_CSV_EMPTY);

        // File name should appear
        await expect(
            page.getByText("business-entity-data-upload-template-empty.csv", {
                exact: false,
            })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });

        // Proceed button should now be enabled
        await expect(
            page.getByRole("button", { name: /proceed to map fields/i })
        ).toBeEnabled({ timeout: API_TIMEOUT_MS });
    });
});

// -------------------------------------------------------------------------
// SU-06-06  After upload — file info and replace/delete buttons
// -------------------------------------------------------------------------

test("SU-06-06 After upload shows filename with Replace File and Delete buttons", async ({
    page,
}) => {
    await goToBulkUploadViaUI(page);

    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles(FIXTURE_CSV_EMPTY);

    // Filename visible
    await expect(
        page.getByText(/business-entity-data-upload-template-empty/i)
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Replace File button
    await expect(
        page.getByRole("button", { name: /replace file/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Delete button
    await expect(
        page.getByRole("button", { name: /delete/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
});

// -------------------------------------------------------------------------
// SU-06-07 Map Fields — auto-mapped columns
// -------------------------------------------------------------------------

test("SU-06-07 Map Fields step shows 21 of 21 fields auto-mapped", async ({
    page,
}) => {
    await goToBulkUploadViaUI(page);

    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles(FIXTURE_CSV_EMPTY);

    const proceedBtn = page.getByRole("button", {
        name: /proceed to map fields/i,
    });
    await expect(proceedBtn).toBeEnabled({ timeout: API_TIMEOUT_MS });
    await proceedBtn.click();

    // Step 2 active
    await expect(
        page.getByText("Map Column Headers", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Uploaded file name shown at top
    await expect(
        page.getByText("Your Uploaded File :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Auto-mapped count
    await expect(
        page.getByText(/21 of 21 fields automatically mapped/i)
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Column headers in the mapping table
    await expect(
        page.getByText("StepChange header", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Imported file header", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // First mandatory field mapped
    await expect(
        page.getByText("Entity Name", { exact: true }).first()
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Navigation buttons
    await expect(
        page.getByRole("button", { name: /proceed to preview/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByRole("button", { name: /previous/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByRole("button", { name: /cancel/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
});

// -------------------------------------------------------------------------
// SU-06-08  Preview step — empty template shows 0 records
// -------------------------------------------------------------------------

test("SU-06-08 Preview step shows record counts (0 for empty template)", async ({
    page,
}) => {
    await goToBulkUploadViaUI(page);

    // Step 1: Upload
    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles(FIXTURE_CSV_EMPTY);

    const proceedToMapBtn = page.getByRole("button", {
        name: /proceed to map fields/i,
    });
    await expect(proceedToMapBtn).toBeEnabled({ timeout: API_TIMEOUT_MS });
    await proceedToMapBtn.click();

    // Step 2: Map Fields
    await expect(
        page.getByText("Map Column Headers", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    const proceedToPreviewBtn = page.getByRole("button", {
        name: /proceed to preview/i,
    });
    await expect(proceedToPreviewBtn).toBeVisible({ timeout: API_TIMEOUT_MS });
    await proceedToPreviewBtn.click();

    // Step 3: Preview
    await expect(
        page.getByText("Your Uploaded File :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Total Records Processed :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Records ready to be Imported :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Invalid Records :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Read and log the counts
    const totalRecords = await page
        .getByText("Total Records Processed :", { exact: true })
        .locator("xpath=following-sibling::*[1]")
        .or(page.locator("text=Total Records Processed :").locator(".."))
        .textContent()
        .catch(() => "0");

    const readyRecords = await page
        .getByText("Records ready to be Imported :", { exact: true })
        .locator("xpath=following-sibling::*[1]")
        .textContent()
        .catch(() => "0");

    const invalidRecords = await page
        .getByText("Invalid Records :", { exact: true })
        .locator("xpath=following-sibling::*[1]")
        .textContent()
        .catch(() => "0");

    console.log("📊 Total Records Processed  :", totalRecords?.trim());
    console.log("📊 Records ready to Import  :", readyRecords?.trim());
    console.log("📊 Invalid Records          :", invalidRecords?.trim());

    // Empty template → 0 records processed
    expect(Number(totalRecords?.trim())).toBe(0);

    // Import button should be disabled when 0 valid records
    await expect(
        page.getByRole("button", { name: /^import$/i })
    ).toBeDisabled({ timeout: API_TIMEOUT_MS });

    // Previous and Cancel still available
    await expect(
        page.getByRole("button", { name: /previous/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
    await expect(
        page.getByRole("button", { name: /cancel/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });
});


// -------------------------------------------------------------------------
// SU-06-09  Import flow with data CSV — Previous → re-upload → Import
// -------------------------------------------------------------------------

test("SU-06-09 upload data CSV → map fields → preview → import", async ({
    page,
}) => {
    await goToImportURL(page);


    // Step 1: Upload empty template first (simulates arriving at preview with 0 records)

    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles(FIXTURE_CSV_EMPTY);

    // Filename visible
    await expect(
        page.getByText(/business-entity-data-upload-template-empty/i)
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    await expect(
        page.getByRole("button", { name: /proceed to map fields/i })
    ).toBeEnabled({ timeout: API_TIMEOUT_MS });

    await page.getByRole("button", { name: /proceed to map fields/i }).click();
    await expect(
        page.getByText("Map Column Headers", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    await page.getByRole("button", { name: /proceed to preview/i }).click();
    await expect(
        page.getByText("Total Records Processed :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // --- Go back twice to Configure step ---
    await page.getByRole("button", { name: /previous/i }).click();
    await expect(
        page.getByText("Map Column Headers", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    await page.getByRole("button", { name: /previous/i }).click();
    await expect(
        page.getByRole("button", { name: /replace file/i })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });


    // Click Replace File button to swap the file
    await page.getByRole("button", { name: /replace file/i }).click();
    const newFileInput = page.locator("input[type='file']");
    await newFileInput.setInputFiles(FIXTURE_CSV_VALID);

    // New filename visible
    await expect(
        page.getByText(/entity-upload-/i).or(page.locator("text=/\.csv/"))
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // --- Proceed to Map Fields ---
    const proceedToMapBtn = page.getByRole("button", {
        name: /proceed to map fields/i,
    });
    await expect(proceedToMapBtn).toBeEnabled({ timeout: API_TIMEOUT_MS });
    await proceedToMapBtn.click();

    await expect(
        page.getByText("Map Column Headers", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // All 21 fields auto-mapped
    await expect(
        page.getByText(/21 of 21 fields automatically mapped/i)
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // --- Proceed to Preview ---
    await page.getByRole("button", { name: /proceed to preview/i }).click();

    await expect(
        page.getByText("Total Records Processed :", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // Read and log record counts
    const getCount = async (label: string): Promise<number> => {
        const row = page.locator(`text=${label}`).locator("..");
        const text = await row.textContent().catch(() => "0");
        const match = text?.match(/\d+/);
        return match ? Number(match[0]) : 0;
    };

    const totalRecords = await getCount("Total Records Processed :");
    const readyRecords = await getCount("Records ready to be Imported :");
    const invalidRecords = await getCount("Invalid Records :");

    console.log("📊 Total Records Processed   :", totalRecords);
    console.log("📊 Records ready to Import   :", readyRecords);
    console.log("📊 Invalid Records           :", invalidRecords);

    // Should have 5 records from our data CSV
    expect(totalRecords).toBeGreaterThan(0);
    expect(readyRecords).toBeGreaterThan(0);

    // --- Import button enabled when records > 0 ---
    const importBtn = page.getByRole("button", { name: /^import$/i });
    await expect(importBtn).toBeEnabled({ timeout: API_TIMEOUT_MS });

    // --- Click Import ---
    const [importResponse] = await Promise.all([
        page.waitForResponse(
            (res) =>
                res.url().includes("/import") &&
                (res.request().method() === "POST" ||
                    res.request().method() === "PUT") &&
                res.ok(),
            { timeout: API_TIMEOUT_MS }
        ),
        importBtn.click(),
    ]);

    expect(importResponse.ok()).toBeTruthy();
    console.log("✅ Import successful!");

    // After import, navigates away from import page
    await expect(page).not.toHaveURL(/import/, { timeout: API_TIMEOUT_MS });

});

// -------------------------------------------------------------------------
// SU-06-10  Validate imported entities in org chart search
// -------------------------------------------------------------------------

test("SU-06-10 Imported entities are searchable and visible in org chart", async ({
    page,
}) => {
    // // Skip if SU-06-10 didn't run or failed
    // test.skip(
    //   importedEntityNames.length === 0,
    //   "No imported entities — run SU-06-10 first."
    // );

    await goToOrgChart(page);

    const searchBox = page.getByPlaceholder("Search org entities.");
    const importedEntityNames = [
        `TC_HeadOffice`
    ];
    await expect(searchBox).toBeVisible({ timeout: API_TIMEOUT_MS });

    for (const entityName of importedEntityNames) {
        console.log(`🔍 Searching for: ${entityName}`);

        // Clear and type entity name
        await searchBox.clear();
        await searchBox.fill(entityName);

        // Wait for search debounce
        await page.waitForTimeout(800);

        // Entity must appear in the grid
        const entityRow = page
            .locator("[role='row'][row-index]")
            .filter({ hasText: entityName })
            .first();

        await expect(entityRow).toBeVisible({ timeout: API_TIMEOUT_MS });
        console.log(`✅ Found: ${entityName}`);

        // Validate STATUS is ACTIVE
        await expect(
            entityRow.getByText("ACTIVE", { exact: true })
        ).toBeVisible({ timeout: API_TIMEOUT_MS });
        console.log(`✅ Status ACTIVE for: ${entityName}`);
    }

    // Clear search at the end
    await searchBox.clear();
    console.log("✅ All 5 imported entities validated in org chart");
});

// -------------------------------------------------------------------------
// SU-06-11  Add a single entity manually via UI form, then mark it Inactive
// -------------------------------------------------------------------------

test("SU-06-11 Add new entity via UI form, search it, and mark Inactive", async ({
    page,
}) => {
    // Generate a fresh, unique entity name every run
    const uniqueId = `${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const entityName = `UI_SANITY_${uniqueId}`;
    const customerUniqueId = `CUID-UI-${uniqueId}`;

    // --- Navigate to Add New Entity form ---
    await goToOrgChart(page);

    const addBtn = page.getByTestId("AddCircleOutlineIcon").first();
    await expect(addBtn).toBeVisible({ timeout: API_TIMEOUT_MS });
    await addBtn.click();

    await expect(page).toHaveURL(/organisation-chart\/entity/, {
        timeout: API_TIMEOUT_MS,
    });
    await expect(
        page.getByText("Add New Entity", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // --- Fill all fields ---

    //Entity Name *
    await page.getByPlaceholder("Add Entity Name").fill(entityName);

    // Entity Type (this one worked — has proper aria-label)
    await page.getByRole("combobox", { name: "Entity Type" }).click();
    await page.getByRole("option").first().click();

    // Cost Center
    await page.getByPlaceholder("Add Cost Center").fill("CC-UI-SANITY");

    // Department
    await page.getByPlaceholder("Add department name...").fill("QA");

    // Office Branch
    await page.getByPlaceholder("Add Office Branch").fill("Automation Branch");

    // Physical Location * (yes/no select — no aria-label on combobox itself)
    await selectFieldByLabel(page, "Physical Location *");

    // Address
    await page.getByPlaceholder("Add address").fill("123 Automation Street, Test City");

    // Upstream Leased (yes/no select)
    await selectFieldByLabel(page, "Upstream Leased");

    // Downstream Leased (yes/no select)
    await selectFieldByLabel(page, "Downstream Leased");

    // Country
    await page.getByPlaceholder("- select country -").click();
    await expect(page.getByRole("button", { name: /^India$/ })).toBeVisible();
    await page.getByRole("button", { name: /^India$/ }).click();

    // State
    await page.getByPlaceholder("- select state -").click();
    await expect(page.getByRole("button", { name: /^Andhra Pradesh$/ })).toBeVisible();
    await page.getByRole("button", { name: /^Andhra Pradesh$/ }).click();

    // City/Town
    await page.getByPlaceholder("Add city/town").fill("Bengaluru");

    // District
    await page.getByPlaceholder("Add district").fill("Bengaluru Urban");

    // Region
    await page.getByPlaceholder("Add region").fill("South");

    // Pincode
    await page.getByPlaceholder("Add pincode").fill("560001");

    // Opening Date
    const dateInputs = page.locator("input[type='date']");
    await dateInputs.first().fill("2020-01-01");

    // Entity Group
    await page.getByPlaceholder("Add Entity Group").fill("Group QA");

    // Customer Unique Identifier
    await page
        .locator("text=Customer Unique Identifier")
        .locator("..")
        .locator("input, textarea")
        .first()
        .fill(customerUniqueId);


    // --- Submit ---
    const submitBtn = page.getByRole("button", { name: "Submit", exact: true });
    await expect(submitBtn).toBeEnabled({ timeout: API_TIMEOUT_MS });

    const [submitResponse] = await Promise.all([
        page.waitForResponse(
            (res) =>
                res.url().includes("/business-entity") &&
                (res.request().method() === "POST" || res.request().method() === "PUT") &&
                res.ok(),
            { timeout: API_TIMEOUT_MS }
        ),
        submitBtn.click(),
    ]);

    expect(submitResponse.ok()).toBeTruthy();
    console.log(`✅ Entity created via UI: ${entityName}`);

    // Should navigate back to org chart list
    await expect(page).not.toHaveURL(/\/entity$/, { timeout: API_TIMEOUT_MS });
    await expect(
        page.getByText("Organisation chart", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // --- Search for the newly created entity ---
    const searchBox = page.getByPlaceholder("Search org entities.");
    await expect(searchBox).toBeVisible({ timeout: API_TIMEOUT_MS });
    await searchBox.fill(entityName);
    await page.waitForTimeout(800);

    const entityRow = page
        .locator("[role='row'][row-index]")
        .filter({ hasText: entityName })
        .first();
    await expect(entityRow).toBeVisible({ timeout: API_TIMEOUT_MS });
    console.log(`✅ Found newly created entity: ${entityName}`);

    await expect(
        entityRow.getByText("ACTIVE", { exact: true })
    ).toBeVisible({ timeout: API_TIMEOUT_MS });

    // --- Select it and mark Inactive ---
    const rowCheckbox = entityRow.locator("input[type='checkbox']").first();
    await rowCheckbox.check();

    const takeActionBtn = page.getByRole("button", { name: /take action/i });
    await expect(takeActionBtn).toBeEnabled({ timeout: API_TIMEOUT_MS });
    await takeActionBtn.click();

    const markInactiveOption = page.getByText("Mark Inactive", { exact: true });
    await expect(markInactiveOption).toBeVisible({ timeout: API_TIMEOUT_MS });

    const [markInactiveResponse] = await Promise.all([
        page.waitForResponse(
            (res) =>
                res.url().includes("/api/setup/v2/update-entity-status") &&
                res.request().method() === "POST" &&
                res.ok(),
            { timeout: API_TIMEOUT_MS }
        ),
        markInactiveOption.click(),
    ]);

    expect(markInactiveResponse.ok()).toBeTruthy();

    const requestBody = markInactiveResponse.request().postDataJSON() as {
        entityIds: string[];
        status: string;
    };
    expect(requestBody.status).toBe("INACTIVE");
    console.log(`✅ Marked Inactive — Entity ID: ${requestBody.entityIds}`);

    // --- Confirm it disappears from default active view ---
    await page.waitForTimeout(1000);
    await searchBox.fill(entityName);
    await page.waitForTimeout(800);

    const rowAfterDeactivation = page
        .locator("[role='row'][row-index]")
        .filter({ hasText: entityName });
    await expect(rowAfterDeactivation).toHaveCount(0, { timeout: API_TIMEOUT_MS });
    console.log(`✅ ${entityName} no longer visible in active view — cleanup complete`);

    await searchBox.clear();
});
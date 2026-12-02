// Backend API endpoints
const BACKEND_HEALTH_URL = "http://localhost:8080/api/health";
const DOCUMENT_EXTRACT_URL = "http://localhost:8080/api/documents/extract";
const GENERATE_APP_URL = "http://localhost:8080/api/applications/generate";

// localStorage keys for restoring the last generated application across refreshes
const LAST_BLUEPRINT_KEY = "ai_app_gen_last_blueprint";
const LAST_ACTIVE_SCREEN_KEY = "ai_app_gen_last_screen";

// DOM elements
const requirementsInput = document.getElementById("requirementsInput");
const documentUpload = document.getElementById("documentUpload");
const selectedFileName = document.getElementById("selectedFileName");
const extractBtn = document.getElementById("extractBtn");
const clearFilesBtn = document.getElementById("clearFilesBtn");
const formMessage = document.getElementById("formMessage");
const generateBtn = document.getElementById("generateBtn");
const generatedAppArea = document.getElementById("generatedAppArea");
const toggleViewBtn = document.getElementById("toggleViewBtn");
const clearOutputBtn = document.getElementById("clearOutputBtn");
const extractedTextArea = document.getElementById("extractedTextArea");
const clearExtractedBtn = document.getElementById("clearExtractedBtn");

const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const checkBackendBtn = document.getElementById("checkBackendBtn");

// Application state
let latestExtractedDocuments = [];
let latestCombinedDocumentText = "";
let latestGeneratedBlueprint = null;
let isShowingJsonView = false;

// Tracks an active record being edited: { appKey, bucketKey, record }
let activeEditState = null;
// Tracks a record currently inspected via "View": { bucketKey, record }
let activeViewedRecord = null;

/**
 * Calls the Spring Boot health endpoint to check whether the backend is running.
 */
async function checkBackendStatus() {
    statusText.textContent = "Backend: Checking...";

    try {
        const response = await fetch(BACKEND_HEALTH_URL);

        if (!response.ok) {
            throw new Error("Unexpected response status: " + response.status);
        }

        const data = await response.json();
        statusDot.classList.remove("offline");
        statusDot.classList.add("online");
        statusText.textContent = "Backend: " + data.message;
    } catch (error) {
        statusDot.classList.remove("online");
        statusDot.classList.add("offline");
        statusText.textContent = "Backend: Not Running";
    }
}

/**
 * Validates selected files (.pdf or .docx and non-empty) before sending to backend.
 */
function validateSelectedFiles(files) {
    if (!files || files.length === 0) {
        return "Please select at least one PDF or DOCX file.";
    }

    for (const file of files) {
        const fileNameLower = file.name.toLowerCase();
        const isValidType = fileNameLower.endsWith(".pdf") || fileNameLower.endsWith(".docx");

        if (!isValidType) {
            return "Unsupported format: '" + file.name + "'. Only PDF and DOCX files are allowed.";
        }

        if (file.size === 0) {
            return "File '" + file.name + "' is empty.";
        }
    }

    return null;
}

/**
 * Handles file selection changes, validates file types, and triggers extraction.
 */
function handleFileSelection() {
    const files = Array.from(documentUpload.files);
    formMessage.textContent = "";

    if (files.length === 0) {
        selectedFileName.textContent = "No files selected (.pdf or .docx only, multiple allowed)";
        return;
    }

    const validationError = validateSelectedFiles(files);
    if (validationError) {
        documentUpload.value = "";
        latestExtractedDocuments = [];
        latestCombinedDocumentText = "";
        selectedFileName.textContent = "No files selected (.pdf or .docx only, multiple allowed)";
        showMessage(validationError, false);
        return;
    }

    const fileNames = files.map((file) => file.name).join(", ");
    selectedFileName.textContent = "Selected (" + files.length + "): " + fileNames;

    uploadAndExtractFiles();
}

/**
 * Sends selected PDF/DOCX files to Spring Boot using Fetch API and FormData.
 */
async function uploadAndExtractFiles() {
    const files = Array.from(documentUpload.files);
    const validationError = validateSelectedFiles(files);

    if (validationError) {
        showMessage(validationError, false);
        return;
    }

    const formData = new FormData();
    for (const file of files) {
        formData.append("files", file);
    }

    extractBtn.disabled = true;
    showMessage("Extracting text from uploaded document(s)...", true);

    try {
        const response = await fetch(DOCUMENT_EXTRACT_URL, {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Document text extraction failed.");
        }

        latestExtractedDocuments = data.files || [];
        latestCombinedDocumentText = data.combinedText || "";
        renderExtractedDocuments(latestExtractedDocuments);
        showMessage("Text extracted successfully from " + latestExtractedDocuments.length + " file(s).", true);
    } catch (error) {
        latestExtractedDocuments = [];
        latestCombinedDocumentText = "";
        renderExtractedError(error.message || "Could not connect to backend for extraction.");
        showMessage(error.message || "Failed to extract text from document(s).", false);
    } finally {
        extractBtn.disabled = false;
    }
}

/**
 * Renders extracted text cards safely into the webpage.
 */
function renderExtractedDocuments(documents) {
    extractedTextArea.replaceChildren();

    if (!documents || documents.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "No extracted text to display.";
        extractedTextArea.appendChild(hint);
        return;
    }

    for (const doc of documents) {
        const card = document.createElement("div");
        card.className = "extracted-doc-card";

        const header = document.createElement("div");
        header.className = "extracted-doc-header";

        const title = document.createElement("span");
        title.textContent = doc.fileName;

        const badge = document.createElement("span");
        badge.className = "file-type-badge";
        badge.textContent = doc.fileType;

        header.appendChild(title);
        header.appendChild(badge);

        const content = document.createElement("pre");
        content.className = "extracted-doc-content";
        content.textContent = doc.extractedText;

        card.appendChild(header);
        card.appendChild(content);
        extractedTextArea.appendChild(card);
    }
}

/**
 * Displays a clear error message inside the extracted text section.
 */
function renderExtractedError(errorMessage) {
    extractedTextArea.replaceChildren();
    const errorEl = document.createElement("p");
    errorEl.style.color = "#dc2626";
    errorEl.textContent = "Error: " + errorMessage;
    extractedTextArea.appendChild(errorEl);
}

/**
 * Clears the file input and stored extracted documents.
 */
function clearSelectedFiles() {
    documentUpload.value = "";
    latestExtractedDocuments = [];
    latestCombinedDocumentText = "";
    selectedFileName.textContent = "No files selected (.pdf or .docx only, multiple allowed)";
    formMessage.textContent = "";
    clearExtractedArea();
}

/**
 * Clears the extracted document text display area.
 */
function clearExtractedArea() {
    latestExtractedDocuments = [];
    latestCombinedDocumentText = "";
    extractedTextArea.replaceChildren();
    const hint = document.createElement("p");
    hint.className = "empty-hint";
    hint.textContent = "Upload PDF or DOCX files above to view extracted text here.";
    extractedTextArea.appendChild(hint);
}

/**
 * Sends business requirements and extracted document text to the backend,
 * saves the blueprint in localStorage, and renders the interactive application.
 */
async function handleGenerateClick() {
    const businessRequirement = requirementsInput.value.trim();
    const documentText = latestCombinedDocumentText.trim();

    if (!businessRequirement && !documentText) {
        showMessage("Please enter business requirements or upload and extract a PDF/DOCX file.", false);
        return;
    }

    generateBtn.disabled = true;
    generateBtn.textContent = "Generating...";
    showMessage("Generating application blueprint with Groq AI...", true);

    try {
        const response = await fetch(GENERATE_APP_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                businessRequirement: businessRequirement,
                documentText: documentText
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to generate application blueprint.");
        }

        latestGeneratedBlueprint = data;
        activeEditState = null;
        activeViewedRecord = null;
        isShowingJsonView = false;

        saveBlueprintToStorage(data, null);
        toggleViewBtn.hidden = false;
        toggleViewBtn.textContent = "View JSON";

        renderApplicationBlueprint(latestGeneratedBlueprint, generatedAppArea);
        showMessage("Application generated successfully.", true);
    } catch (error) {
        latestGeneratedBlueprint = null;
        toggleViewBtn.hidden = true;
        generatedAppArea.replaceChildren();

        const errorEl = document.createElement("p");
        errorEl.style.color = "#dc2626";
        errorEl.textContent = "Error: " + (error.message || "Could not connect to backend.");
        generatedAppArea.appendChild(errorEl);

        showMessage(error.message || "Application generation failed.", false);
    } finally {
        generateBtn.disabled = false;
        generateBtn.textContent = "Generate Application";
    }
}

/**
 * Restores the last generated application and its saved data after page refresh.
 */
function restoreSavedApplication() {
    try {
        const savedJson = localStorage.getItem(LAST_BLUEPRINT_KEY);
        if (!savedJson) {
            return;
        }

        const blueprint = JSON.parse(savedJson);
        if (!blueprint || typeof blueprint !== "object") {
            return;
        }

        latestGeneratedBlueprint = blueprint;
        isShowingJsonView = false;
        toggleViewBtn.hidden = false;
        toggleViewBtn.textContent = "View JSON";

        const savedScreenId = localStorage.getItem(LAST_ACTIVE_SCREEN_KEY);
        renderApplicationBlueprint(latestGeneratedBlueprint, generatedAppArea, savedScreenId);
        showMessage("Restored your last generated application from browser storage.", true);
    } catch (error) {
        // Ignore corrupted localStorage blueprint data safely
    }
}

/**
 * Switches between the dynamically rendered UI and the raw JSON blueprint view.
 */
function toggleBlueprintView() {
    if (!latestGeneratedBlueprint) {
        return;
    }

    isShowingJsonView = !isShowingJsonView;

    if (isShowingJsonView) {
        toggleViewBtn.textContent = "View App";
        generatedAppArea.replaceChildren();
        const pre = document.createElement("pre");
        pre.className = "json-output";
        pre.textContent = JSON.stringify(latestGeneratedBlueprint, null, 2);
        generatedAppArea.appendChild(pre);
    } else {
        toggleViewBtn.textContent = "View JSON";
        const savedScreenId = localStorage.getItem(LAST_ACTIVE_SCREEN_KEY);
        renderApplicationBlueprint(latestGeneratedBlueprint, generatedAppArea, savedScreenId);
    }
}

// ============================================================================
// localStorage Persistence Helpers (Isolated Per Application & Screen/Table)
// ============================================================================

/**
 * Creates a unique localStorage key per generated application so data stays separate.
 */
function getAppStorageKey(blueprint) {
    const appName = getSafeText(blueprint && blueprint.appName, "generated_app");
    const slug = appName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return "ai_app_data_" + (slug || "default_app");
}

/**
 * Saves the active blueprint (and optional active screen ID) in localStorage.
 */
function saveBlueprintToStorage(blueprint, activeScreenId) {
    try {
        localStorage.setItem(LAST_BLUEPRINT_KEY, JSON.stringify(blueprint));
        if (activeScreenId) {
            localStorage.setItem(LAST_ACTIVE_SCREEN_KEY, activeScreenId);
        } else {
            localStorage.removeItem(LAST_ACTIVE_SCREEN_KEY);
        }
    } catch (error) {
        // Ignore quota errors gracefully
    }
}

/**
 * Reads all saved table buckets for a specific generated application.
 */
function loadAppData(appKey) {
    try {
        const raw = localStorage.getItem(appKey);
        if (!raw) {
            return {};
        }
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
        return {};
    }
}

/**
 * Writes all table buckets for a specific generated application to localStorage.
 */
function saveAppData(appKey, appData) {
    try {
        localStorage.setItem(appKey, JSON.stringify(appData));
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Returns the unique storage bucket key for a table inside a screen.
 */
function getTableBucketKey(screen, table, tableIndex) {
    const screenId = getSafeText(screen && screen.id, "screen");
    const tableId = getSafeText(table && table.id, "table_" + tableIndex);
    return screenId + ":" + tableId;
}

/**
 * Gets all records stored in a specific screen/table bucket.
 */
function getBucketRecords(appKey, bucketKey) {
    const appData = loadAppData(appKey);
    const list = appData[bucketKey];
    return Array.isArray(list) ? list : [];
}

/**
 * Saves records into a specific screen/table bucket.
 */
function saveBucketRecords(appKey, bucketKey, records) {
    const appData = loadAppData(appKey);
    appData[bucketKey] = records;
    return saveAppData(appKey, appData);
}

/**
 * Generates a unique ID for each newly created record.
 */
function createRecordId() {
    return "rec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
}

// ============================================================================
// Reusable Dynamic UI Blueprint Renderer (Pure DOM APIs + Interactive CRUD)
// ============================================================================

/**
 * Main entry point: renders an interactive application from blueprint JSON.
 */
function renderApplicationBlueprint(blueprint, targetContainer, preferredScreenId) {
    targetContainer.replaceChildren();

    if (!blueprint || typeof blueprint !== "object") {
        const fallback = document.createElement("p");
        fallback.className = "empty-hint";
        fallback.textContent = "Invalid or empty application blueprint.";
        targetContainer.appendChild(fallback);
        return;
    }

    const appKey = getAppStorageKey(blueprint);
    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];
    const navigation = buildNavigationItems(blueprint.navigation, screens);

    // Create app shell and apply safe theme colors
    const appShell = document.createElement("div");
    appShell.className = "generated-app-shell";
    applyBlueprintTheme(appShell, blueprint.theme);

    // Header with app name and description
    const header = document.createElement("div");
    header.className = "app-shell-header";

    const appTitle = document.createElement("h4");
    appTitle.textContent = getSafeText(blueprint.appName, "Generated Application");
    header.appendChild(appTitle);

    if (typeof blueprint.description === "string" && blueprint.description.trim()) {
        const appDesc = document.createElement("p");
        appDesc.textContent = blueprint.description.trim();
        header.appendChild(appDesc);
    }

    // Body containing sidebar + active screen area
    const body = document.createElement("div");
    body.className = "app-shell-body";

    const sidebar = document.createElement("aside");
    sidebar.className = "app-sidebar";

    const screenContainer = document.createElement("div");
    screenContainer.className = "app-screen-container";

    body.appendChild(sidebar);
    body.appendChild(screenContainer);
    appShell.appendChild(header);
    appShell.appendChild(body);
    targetContainer.appendChild(appShell);

    if (screens.length === 0) {
        const emptyMsg = document.createElement("p");
        emptyMsg.className = "empty-hint";
        emptyMsg.textContent = "No screens defined in this blueprint.";
        screenContainer.appendChild(emptyMsg);
        return;
    }

    // Pick initial screen (restored screen if valid, otherwise first nav/screen)
    const defaultScreenId = navigation.length > 0 ? navigation[0].screenId : screens[0].id;
    let activeScreenId = screens.some((s) => s && s.id === preferredScreenId)
        ? preferredScreenId
        : defaultScreenId;

    function navigateToScreen(targetScreenId, statusTextMessage, bannerType) {
        const matchedScreen = screens.find((s) => s && s.id === targetScreenId);
        if (!matchedScreen) {
            renderScreen(
                findScreenOrFirst(screens, activeScreenId),
                blueprint,
                appKey,
                screenContainer,
                navigateToScreen,
                "Screen '" + getSafeText(targetScreenId, "unknown") + "' was not found in the blueprint.",
                "error"
            );
            return;
        }

        activeScreenId = matchedScreen.id;
        saveBlueprintToStorage(blueprint, activeScreenId);
        renderSidebar(sidebar, navigation, activeScreenId, navigateToScreen);
        renderScreen(
            matchedScreen,
            blueprint,
            appKey,
            screenContainer,
            navigateToScreen,
            statusTextMessage,
            bannerType
        );
    }

    // Initial render
    saveBlueprintToStorage(blueprint, activeScreenId);
    renderSidebar(sidebar, navigation, activeScreenId, navigateToScreen);
    renderScreen(
        findScreenOrFirst(screens, activeScreenId),
        blueprint,
        appKey,
        screenContainer,
        navigateToScreen
    );
}

/**
 * Applies theme colors safely via CSS variables after validating hex color values.
 */
function applyBlueprintTheme(appShell, theme) {
    if (!theme || typeof theme !== "object") {
        return;
    }

    appShell.style.setProperty("--app-primary", sanitizeHexColor(theme.primaryColor, "#4f46e5"));
    appShell.style.setProperty("--app-secondary", sanitizeHexColor(theme.secondaryColor, "#0ea5e9"));
    appShell.style.setProperty("--app-bg", sanitizeHexColor(theme.backgroundColor, "#f8fafc"));
}

/**
 * Ensures only safe hex color strings are used for CSS styles.
 */
function sanitizeHexColor(value, fallbackColor) {
    if (typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/.test(value.trim())) {
        return value.trim();
    }
    return fallbackColor;
}

/**
 * Uses blueprint.navigation if available, or falls back to blueprint.screens.
 */
function buildNavigationItems(navigation, screens) {
    if (Array.isArray(navigation) && navigation.length > 0) {
        return navigation
            .filter((item) => item && typeof item === "object")
            .map((item, index) => ({
                label: getSafeText(item.label, "Screen " + (index + 1)),
                screenId: getSafeText(item.screenId, "")
            }));
    }

    return screens
        .filter((screen) => screen && typeof screen === "object")
        .map((screen, index) => ({
            label: getSafeText(screen.title, getSafeText(screen.id, "Screen " + (index + 1))),
            screenId: getSafeText(screen.id, "")
        }));
}

/**
 * Finds a screen by ID or falls back to the first valid screen.
 */
function findScreenOrFirst(screens, screenId) {
    return screens.find((s) => s && s.id === screenId) || screens[0];
}

/**
 * Renders the navigation sidebar buttons and highlights the active screen.
 */
function renderSidebar(sidebarEl, navigationItems, activeScreenId, onNavigate) {
    sidebarEl.replaceChildren();

    if (navigationItems.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "No navigation items";
        sidebarEl.appendChild(hint);
        return;
    }

    for (const item of navigationItems) {
        const navBtn = document.createElement("button");
        navBtn.type = "button";
        navBtn.className = "app-nav-btn";
        if (item.screenId === activeScreenId) {
            navBtn.classList.add("active");
        }
        navBtn.textContent = item.label;
        navBtn.addEventListener("click", () => {
            activeViewedRecord = null;
            onNavigate(item.screenId);
        });
        sidebarEl.appendChild(navBtn);
    }
}

/**
 * Renders a single screen: title, banner, dashboard counts, actions, forms, and tables.
 */
function renderScreen(screen, blueprint, appKey, container, onNavigate, statusMessage, bannerType) {
    container.replaceChildren();

    if (!screen || typeof screen !== "object") {
        const err = document.createElement("p");
        err.className = "empty-hint";
        err.textContent = "Screen definition is missing.";
        container.appendChild(err);
        return;
    }

    // Screen title and type badge
    const titleRow = document.createElement("div");
    titleRow.className = "screen-title-row";

    const titleEl = document.createElement("h4");
    titleEl.textContent = getSafeText(screen.title, getSafeText(screen.id, "Untitled Screen"));

    const typeBadge = document.createElement("span");
    typeBadge.className = "screen-type-badge";
    typeBadge.textContent = getSafeText(screen.type, "screen");

    titleRow.appendChild(titleEl);
    titleRow.appendChild(typeBadge);
    container.appendChild(titleRow);

    // Feedback banner inside the screen
    const bannerArea = document.createElement("div");
    container.appendChild(bannerArea);
    if (statusMessage) {
        showScreenBanner(bannerArea, statusMessage, bannerType || "info");
    }

    // Dashboard summary with live record counts from localStorage
    const screenType = getSafeText(screen.type, "").toLowerCase();
    if (screenType === "dashboard") {
        container.appendChild(createDashboardSummary(blueprint, appKey));
    }

    // Screen-level action buttons
    if (Array.isArray(screen.actions) && screen.actions.length > 0) {
        const actionBar = createActionButtons(screen.actions, onNavigate, (msg, type) => {
            showScreenBanner(bannerArea, msg, type);
        });
        container.appendChild(actionBar);
    }

    // Render forms defined on this screen
    const forms = Array.isArray(screen.forms) ? screen.forms : [];
    for (const formDef of forms) {
        container.appendChild(
            createFormSection(formDef, screen, blueprint, appKey, onNavigate, bannerArea)
        );
    }

    // Render tables defined on this screen
    const tables = Array.isArray(screen.tables) ? screen.tables : [];
    for (let i = 0; i < tables.length; i++) {
        container.appendChild(
            createTableSection(tables[i], i, screen, blueprint, appKey, onNavigate, bannerArea)
        );
    }

    if (screenType !== "dashboard" && forms.length === 0 && tables.length === 0) {
        const emptyHint = document.createElement("p");
        emptyHint.className = "empty-hint";
        emptyHint.textContent = "This screen has no forms or tables configured.";
        container.appendChild(emptyHint);
    }
}

/**
 * Builds live dashboard count cards using saved records in localStorage.
 */
function createDashboardSummary(blueprint, appKey) {
    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];
    const appData = loadAppData(appKey);

    let totalRecords = 0;
    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    const tableStats = [];

    for (const screen of screens) {
        const tables = screen && Array.isArray(screen.tables) ? screen.tables : [];
        for (let i = 0; i < tables.length; i++) {
            const table = tables[i];
            const bucketKey = getTableBucketKey(screen, table, i);
            const records = Array.isArray(appData[bucketKey]) ? appData[bucketKey] : [];
            totalRecords += records.length;

            tableStats.push({
                label: getSafeText(table && table.title, "Table"),
                value: String(records.length)
            });

            for (const rec of records) {
                const statusVal = findStatusValue(rec).toLowerCase();
                if (statusVal === "pending") {
                    pendingCount++;
                } else if (statusVal === "approved") {
                    approvedCount++;
                } else if (statusVal === "rejected") {
                    rejectedCount++;
                }
            }
        }
    }

    const stats = [
        { label: "Total Screens", value: String(screens.length) },
        { label: "Total Records", value: String(totalRecords) },
        ...tableStats
    ];

    if (pendingCount > 0 || approvedCount > 0 || rejectedCount > 0) {
        stats.push({ label: "Pending", value: String(pendingCount) });
        stats.push({ label: "Approved", value: String(approvedCount) });
        stats.push({ label: "Rejected", value: String(rejectedCount) });
    }

    const grid = document.createElement("div");
    grid.className = "dashboard-summary-grid";

    for (const stat of stats) {
        const card = document.createElement("div");
        card.className = "dashboard-stat-card";

        const valEl = document.createElement("div");
        valEl.className = "dashboard-stat-value";
        valEl.textContent = stat.value;

        const labelEl = document.createElement("div");
        labelEl.className = "dashboard-stat-label";
        labelEl.textContent = stat.label;

        card.appendChild(valEl);
        card.appendChild(labelEl);
        grid.appendChild(card);
    }

    return grid;
}

/**
 * Resolves which screen/table bucket a form saves its records into.
 */
function resolveFormTarget(blueprint, currentScreen, formDef) {
    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];
    const actions = Array.isArray(formDef && formDef.actions) ? formDef.actions : [];

    // 1. Check if the form's submit action targets a screen with a table
    for (const action of actions) {
        if (action && getSafeText(action.type, "").toLowerCase() === "submit" && action.target) {
            const targetScreen = screens.find((s) => s && s.id === action.target);
            if (targetScreen && Array.isArray(targetScreen.tables) && targetScreen.tables.length > 0) {
                return {
                    bucketKey: getTableBucketKey(targetScreen, targetScreen.tables[0], 0),
                    targetScreenId: targetScreen.id,
                    targetTable: targetScreen.tables[0]
                };
            }
        }
    }

    // 2. Otherwise check if the current screen has a table
    if (currentScreen && Array.isArray(currentScreen.tables) && currentScreen.tables.length > 0) {
        return {
            bucketKey: getTableBucketKey(currentScreen, currentScreen.tables[0], 0),
            targetScreenId: currentScreen.id,
            targetTable: currentScreen.tables[0]
        };
    }

    // 3. Otherwise find the table in the blueprint whose columns best match the form fields
    const fieldKeys = new Set(
        (Array.isArray(formDef && formDef.fields) ? formDef.fields : [])
            .map((f) => normalizeKey(getSafeText(f && f.name, "")))
            .filter(Boolean)
    );

    let bestMatch = null;
    let bestScore = 0;

    for (const screen of screens) {
        const tables = screen && Array.isArray(screen.tables) ? screen.tables : [];
        for (let i = 0; i < tables.length; i++) {
            const table = tables[i];
            const cols = Array.isArray(table && table.columns) ? table.columns : [];
            let score = 0;
            for (const col of cols) {
                if (fieldKeys.has(normalizeKey(getSafeText(col && col.key, "")))) {
                    score++;
                }
            }
            if (score > bestScore) {
                bestScore = score;
                bestMatch = {
                    bucketKey: getTableBucketKey(screen, table, i),
                    targetScreenId: screen.id,
                    targetTable: table
                };
            }
        }
    }

    if (bestMatch) {
        return bestMatch;
    }

    // 4. Fallback: use the first table in the blueprint if any, or form-specific bucket
    for (const screen of screens) {
        if (screen && Array.isArray(screen.tables) && screen.tables.length > 0) {
            return {
                bucketKey: getTableBucketKey(screen, screen.tables[0], 0),
                targetScreenId: screen.id,
                targetTable: screen.tables[0]
            };
        }
    }

    const fallbackId = getSafeText(formDef && formDef.id, "records");
    return {
        bucketKey: getSafeText(currentScreen && currentScreen.id, "screen") + ":" + fallbackId,
        targetScreenId: getSafeText(currentScreen && currentScreen.id, ""),
        targetTable: null
    };
}

/**
 * Creates a form card supporting both creating new records and editing existing ones.
 */
function createFormSection(formDef, currentScreen, blueprint, appKey, onNavigate, bannerArea) {
    const card = document.createElement("div");
    card.className = "dynamic-section-card";

    if (!formDef || typeof formDef !== "object") {
        card.textContent = "Invalid form configuration.";
        return card;
    }

    const targetInfo = resolveFormTarget(blueprint, currentScreen, formDef);
    const isEditingThisTarget = Boolean(
        activeEditState
        && activeEditState.appKey === appKey
        && activeEditState.bucketKey === targetInfo.bucketKey
    );

    const heading = document.createElement("h5");
    const baseTitle = getSafeText(formDef.title, "Form");
    heading.textContent = isEditingThisTarget ? "Edit Record - " + baseTitle : baseTitle;
    card.appendChild(heading);

    const formEl = document.createElement("form");
    formEl.noValidate = true;

    const fields = Array.isArray(formDef.fields) ? formDef.fields : [];
    if (fields.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "No fields defined for this form.";
        formEl.appendChild(hint);
    } else {
        for (const fieldDef of fields) {
            const initialValue = isEditingThisTarget
                ? getRecordValue(activeEditState.record, fieldDef.name)
                : undefined;
            formEl.appendChild(createFormField(fieldDef, initialValue));
        }
    }

    const actions = Array.isArray(formDef.actions) && formDef.actions.length > 0
        ? formDef.actions
        : [{ label: "Submit", type: "submit" }];

    const actionBar = document.createElement("div");
    actionBar.className = "app-action-bar";

    for (const action of actions) {
        if (!action || typeof action !== "object") {
            continue;
        }
        const actionType = getSafeText(action.type, "submit").toLowerCase();
        const btn = document.createElement("button");
        btn.className = actionType === "submit" ? "app-btn" : "app-btn secondary";

        if (actionType === "submit") {
            btn.type = "submit";
            btn.textContent = isEditingThisTarget ? "Update Record" : getSafeText(action.label, "Submit");
        } else if (actionType === "reset") {
            btn.type = "button";
            btn.textContent = getSafeText(action.label, "Reset");
            btn.addEventListener("click", () => {
                formEl.reset();
                clearFormErrors(formEl);
                showScreenBanner(bannerArea, "Form inputs cleared.", "info");
            });
        } else if (actionType === "navigate") {
            btn.type = "button";
            btn.textContent = getSafeText(action.label, "Back");
            btn.addEventListener("click", () => {
                activeEditState = null;
                onNavigate(action.target);
            });
        } else {
            btn.type = "button";
            btn.textContent = getSafeText(action.label, "Action");
            btn.addEventListener("click", () => {
                showScreenBanner(bannerArea, "Action '" + btn.textContent + "' triggered.", "info");
            });
        }

        actionBar.appendChild(btn);
    }

    if (isEditingThisTarget) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "app-btn secondary";
        cancelBtn.textContent = "Cancel Edit";
        cancelBtn.addEventListener("click", () => {
            activeEditState = null;
            onNavigate(currentScreen.id, "Edit cancelled.", "info");
        });
        actionBar.appendChild(cancelBtn);
    }

    formEl.appendChild(actionBar);

    // Handle form submission: validate, save to localStorage, and update UI
    formEl.addEventListener("submit", (event) => {
        event.preventDefault();

        if (!validateDynamicForm(formEl)) {
            showScreenBanner(bannerArea, "Please fix the required fields highlighted below.", "error");
            return;
        }

        const submittedValues = collectFormValues(formEl);
        const existingRecords = getBucketRecords(appKey, targetInfo.bucketKey);

        if (isEditingThisTarget && activeEditState) {
            const updatedRecords = existingRecords.map((rec) => {
                if (rec._id === activeEditState.record._id) {
                    return { ...rec, ...submittedValues };
                }
                return rec;
            });

            if (!saveBucketRecords(appKey, targetInfo.bucketKey, updatedRecords)) {
                showScreenBanner(bannerArea, "Could not save changes to browser storage.", "error");
                return;
            }

            activeEditState = null;
            const destinationScreenId = targetInfo.targetScreenId || currentScreen.id;
            onNavigate(destinationScreenId, "Record updated successfully.", "success");
            return;
        }

        // Create a new record and initialize "status" to "Pending" if the target table has a status column
        const newRecord = {
            _id: createRecordId(),
            ...submittedValues
        };
        if (tableHasStatusColumn(targetInfo.targetTable) && !findStatusValue(newRecord)) {
            newRecord.status = "Pending";
        }

        existingRecords.push(newRecord);
        if (!saveBucketRecords(appKey, targetInfo.bucketKey, existingRecords)) {
            showScreenBanner(bannerArea, "Could not save record to browser storage.", "error");
            return;
        }

        formEl.reset();
        const destinationScreenId = targetInfo.targetScreenId || currentScreen.id;
        onNavigate(destinationScreenId, "Record added successfully.", "success");
    });

    card.appendChild(formEl);
    return card;
}

/**
 * Creates a single form field based on field.type and field.validationRules.
 */
function createFormField(fieldDef, initialValue) {
    const wrapper = document.createElement("div");
    wrapper.className = "dynamic-field";

    if (!fieldDef || typeof fieldDef !== "object") {
        return wrapper;
    }

    const fieldName = getSafeText(fieldDef.name, "field");
    const fieldLabelText = getSafeText(fieldDef.label, fieldName);
    const fieldType = getSafeText(fieldDef.type, "text").toLowerCase();
    const rules = fieldDef.validationRules && typeof fieldDef.validationRules === "object"
        ? fieldDef.validationRules
        : {};
    const isRequired = Boolean(rules.required);

    const label = document.createElement("label");
    label.textContent = isRequired ? fieldLabelText + " *" : fieldLabelText;

    let inputEl;
    const supportedInputTypes = ["text", "number", "date", "email", "password", "tel", "url"];

    if (fieldType === "textarea") {
        inputEl = document.createElement("textarea");
        inputEl.rows = 3;
    } else if (fieldType === "select") {
        inputEl = document.createElement("select");
        const defaultOpt = document.createElement("option");
        defaultOpt.value = "";
        defaultOpt.textContent = "-- Select " + fieldLabelText + " --";
        inputEl.appendChild(defaultOpt);

        const options = Array.isArray(fieldDef.options) ? fieldDef.options : [];
        for (const optValue of options) {
            const opt = document.createElement("option");
            const optText = getSafeText(optValue, "");
            opt.value = optText;
            opt.textContent = optText;
            inputEl.appendChild(opt);
        }
    } else if (fieldType === "checkbox") {
        inputEl = document.createElement("input");
        inputEl.type = "checkbox";
    } else {
        inputEl = document.createElement("input");
        inputEl.type = supportedInputTypes.includes(fieldType) ? fieldType : "text";
    }

    inputEl.name = fieldName;
    inputEl.dataset.label = fieldLabelText;
    if (isRequired) {
        inputEl.dataset.required = "true";
        inputEl.required = true;
    }
    if (typeof fieldDef.placeholder === "string" && fieldType !== "select" && fieldType !== "checkbox") {
        inputEl.placeholder = fieldDef.placeholder;
    }
    if (typeof rules.minLength === "number" && rules.minLength > 0) {
        inputEl.dataset.minLength = String(rules.minLength);
    }

    // Pre-fill value when editing an existing record
    if (initialValue !== undefined && initialValue !== null) {
        if (fieldType === "checkbox") {
            inputEl.checked = initialValue === true || initialValue === "Yes" || initialValue === "true";
        } else {
            if (fieldType === "select" && !Array.from(inputEl.options).some((o) => o.value === String(initialValue))) {
                const extraOpt = document.createElement("option");
                extraOpt.value = String(initialValue);
                extraOpt.textContent = String(initialValue);
                inputEl.appendChild(extraOpt);
            }
            inputEl.value = String(initialValue);
        }
    }

    const errorSpan = document.createElement("span");
    errorSpan.className = "field-error-text";

    if (fieldType === "checkbox") {
        const inlineRow = document.createElement("div");
        inlineRow.appendChild(inputEl);
        inlineRow.appendChild(label);
        label.style.display = "inline";
        wrapper.appendChild(inlineRow);
    } else {
        wrapper.appendChild(label);
        wrapper.appendChild(inputEl);
    }

    wrapper.appendChild(errorSpan);
    return wrapper;
}

/**
 * Collects all field values from a dynamic form into a plain object.
 */
function collectFormValues(formEl) {
    const values = {};
    const inputs = formEl.querySelectorAll("input, select, textarea");

    for (const input of inputs) {
        if (!input.name) {
            continue;
        }
        if (input.type === "checkbox") {
            values[input.name] = input.checked ? "Yes" : "No";
        } else {
            values[input.name] = input.value.trim();
        }
    }

    return values;
}

/**
 * Validates required fields, minLength, and basic email format.
 */
function validateDynamicForm(formEl) {
    clearFormErrors(formEl);
    let isFormValid = true;

    const fieldWrappers = formEl.querySelectorAll(".dynamic-field");
    for (const wrapper of fieldWrappers) {
        const input = wrapper.querySelector("input, select, textarea");
        const errorSpan = wrapper.querySelector(".field-error-text");
        if (!input || !errorSpan) {
            continue;
        }

        const label = input.dataset.label || input.name || "This field";
        const isRequired = input.dataset.required === "true";

        if (isRequired) {
            const isEmpty = input.type === "checkbox" ? !input.checked : input.value.trim() === "";
            if (isEmpty) {
                wrapper.classList.add("invalid");
                errorSpan.textContent = label + " is required.";
                isFormValid = false;
                continue;
            }
        }

        const trimmedVal = input.type === "checkbox" ? "" : input.value.trim();
        const minLen = Number(input.dataset.minLength || 0);

        if (minLen > 0 && trimmedVal.length > 0 && trimmedVal.length < minLen) {
            wrapper.classList.add("invalid");
            errorSpan.textContent = label + " must be at least " + minLen + " characters.";
            isFormValid = false;
            continue;
        }

        if (input.type === "email" && trimmedVal.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedVal)) {
            wrapper.classList.add("invalid");
            errorSpan.textContent = "Please enter a valid email address.";
            isFormValid = false;
        }
    }

    return isFormValid;
}

/**
 * Clears previous validation highlights and messages on a form.
 */
function clearFormErrors(formEl) {
    const wrappers = formEl.querySelectorAll(".dynamic-field");
    for (const wrapper of wrappers) {
        wrapper.classList.remove("invalid");
        const errorSpan = wrapper.querySelector(".field-error-text");
        if (errorSpan) {
            errorSpan.textContent = "";
        }
    }
}

/**
 * Creates an interactive table section backed by localStorage records,
 * supporting Add, Edit, Delete, View, Approve, Reject, and custom actions.
 */
function createTableSection(tableDef, tableIndex, currentScreen, blueprint, appKey, onNavigate, bannerArea) {
    const card = document.createElement("div");
    card.className = "dynamic-section-card";

    if (!tableDef || typeof tableDef !== "object") {
        card.textContent = "Invalid table configuration.";
        return card;
    }

    const heading = document.createElement("h5");
    heading.textContent = getSafeText(tableDef.title, "Table");
    card.appendChild(heading);

    const columns = Array.isArray(tableDef.columns) ? tableDef.columns : [];
    if (columns.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "No columns defined for this table.";
        card.appendChild(hint);
        return card;
    }

    const bucketKey = getTableBucketKey(currentScreen, tableDef, tableIndex);
    const records = getBucketRecords(appKey, bucketKey);

    // Show selected record details when "View" was clicked for this table
    if (activeViewedRecord && activeViewedRecord.bucketKey === bucketKey) {
        card.appendChild(createRecordDetailsBox(activeViewedRecord.record, columns, () => {
            activeViewedRecord = null;
            onNavigate(currentScreen.id);
        }));
    }

    // Show inline fallback editor if editing a record belonging to a table without a blueprint form
    if (activeEditState
            && activeEditState.appKey === appKey
            && activeEditState.bucketKey === bucketKey
            && activeEditState.useInlineFallback) {
        card.appendChild(createInlineFallbackEditForm(tableDef, bucketKey, currentScreen, appKey, onNavigate, bannerArea));
    }

    if (records.length === 0) {
        const emptyState = document.createElement("div");
        emptyState.className = "table-empty-state";
        emptyState.textContent = "No records saved yet. Submit the form to add your first record.";
        card.appendChild(emptyState);
        return card;
    }

    // Ensure Edit and Delete are always available alongside any blueprint-configured actions
    const rowActions = buildTableRowActions(tableDef.actions);

    const wrapper = document.createElement("div");
    wrapper.className = "dynamic-table-wrapper";

    const tableEl = document.createElement("table");
    tableEl.className = "dynamic-table";

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    for (const col of columns) {
        const th = document.createElement("th");
        th.textContent = getSafeText(col && col.label, getSafeText(col && col.key, "Column"));
        headerRow.appendChild(th);
    }

    const actionTh = document.createElement("th");
    actionTh.textContent = "Actions";
    headerRow.appendChild(actionTh);

    thead.appendChild(headerRow);
    tableEl.appendChild(thead);

    const tbody = document.createElement("tbody");

    for (const record of records) {
        const row = document.createElement("tr");

        for (const col of columns) {
            const td = document.createElement("td");
            td.textContent = getCellValueForColumn(record, col);
            row.appendChild(td);
        }

        const actionTd = document.createElement("td");
        const group = document.createElement("div");
        group.className = "table-action-group";

        for (const action of rowActions) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "table-action-btn";

            const label = getSafeText(action.label, "Action");
            const actionKind = classifyAction(action);

            if (actionKind === "delete") {
                btn.classList.add("danger");
            } else if (actionKind === "approve") {
                btn.classList.add("approve");
            } else if (actionKind === "reject") {
                btn.classList.add("reject");
            }

            btn.textContent = label;
            btn.addEventListener("click", () => {
                handleTableRowAction(
                    action,
                    actionKind,
                    record,
                    tableDef,
                    bucketKey,
                    currentScreen,
                    blueprint,
                    appKey,
                    onNavigate,
                    bannerArea
                );
            });

            group.appendChild(btn);
        }

        actionTd.appendChild(group);
        row.appendChild(actionTd);
        tbody.appendChild(row);
    }

    tableEl.appendChild(tbody);
    wrapper.appendChild(tableEl);
    card.appendChild(wrapper);

    return card;
}

/**
 * Combines configured table actions with guaranteed Edit and Delete operations.
 */
function buildTableRowActions(configuredActions) {
    const actions = Array.isArray(configuredActions)
        ? configuredActions.filter((a) => a && typeof a === "object")
        : [];

    const hasEdit = actions.some((a) => classifyAction(a) === "edit");
    const hasDelete = actions.some((a) => classifyAction(a) === "delete");

    const result = [...actions];
    if (!hasEdit) {
        result.push({ label: "Edit", type: "edit" });
    }
    if (!hasDelete) {
        result.push({ label: "Delete", type: "delete" });
    }

    return result;
}

/**
 * Maps a configured action's type or label to a standard interactive behavior.
 */
function classifyAction(action) {
    const type = getSafeText(action && action.type, "").toLowerCase();
    const label = getSafeText(action && action.label, "").toLowerCase();

    if (type === "delete" || label.includes("delete") || label.includes("remove")) {
        return "delete";
    }
    if (type === "edit" || label.includes("edit") || label.includes("update")) {
        return "edit";
    }
    if (type === "approve" || label.includes("approve")) {
        return "approve";
    }
    if (type === "reject" || label.includes("reject") || label.includes("decline")) {
        return "reject";
    }
    if (type === "view" || label.includes("view") || label.includes("detail")) {
        return "view";
    }
    if (type === "navigate" && action && action.target) {
        return "navigate";
    }
    return "custom";
}

/**
 * Executes a table row action (Edit, Delete, Approve, Reject, View, Navigate, or custom).
 */
function handleTableRowAction(
        action,
        actionKind,
        record,
        tableDef,
        bucketKey,
        currentScreen,
        blueprint,
        appKey,
        onNavigate,
        bannerArea) {
    if (actionKind === "delete") {
        const records = getBucketRecords(appKey, bucketKey);
        const remaining = records.filter((r) => r._id !== record._id);
        saveBucketRecords(appKey, bucketKey, remaining);

        if (activeViewedRecord && activeViewedRecord.record._id === record._id) {
            activeViewedRecord = null;
        }
        if (activeEditState && activeEditState.record._id === record._id) {
            activeEditState = null;
        }

        onNavigate(currentScreen.id, "Record deleted successfully.", "success");
        return;
    }

    if (actionKind === "edit") {
        const matchingFormScreen = findScreenWithMatchingForm(blueprint, currentScreen, bucketKey);
        activeViewedRecord = null;
        activeEditState = {
            appKey: appKey,
            bucketKey: bucketKey,
            record: record,
            useInlineFallback: !matchingFormScreen
        };

        const targetScreenId = matchingFormScreen ? matchingFormScreen.id : currentScreen.id;
        onNavigate(targetScreenId, "Editing record. Update fields and click Update Record.", "info");
        return;
    }

    if (actionKind === "approve" || actionKind === "reject") {
        const newStatus = actionKind === "approve" ? "Approved" : "Rejected";
        const statusKey = getStatusFieldKey(record, tableDef);
        const records = getBucketRecords(appKey, bucketKey);
        const updated = records.map((r) => {
            if (r._id === record._id) {
                return { ...r, [statusKey]: newStatus };
            }
            return r;
        });
        saveBucketRecords(appKey, bucketKey, updated);

        if (activeViewedRecord && activeViewedRecord.record._id === record._id) {
            activeViewedRecord = {
                bucketKey: bucketKey,
                record: { ...record, [statusKey]: newStatus }
            };
        }

        onNavigate(currentScreen.id, "Record marked as " + newStatus + ".", "success");
        return;
    }

    if (actionKind === "view") {
        activeViewedRecord = { bucketKey: bucketKey, record: record };
        onNavigate(currentScreen.id, "Showing record details.", "info");
        return;
    }

    if (actionKind === "navigate") {
        onNavigate(action.target);
        return;
    }

    // Generic custom configured action: update status column if present, or report action
    const label = getSafeText(action.label, "Completed");
    if (tableHasStatusColumn(tableDef)) {
        const statusKey = getStatusFieldKey(record, tableDef);
        const records = getBucketRecords(appKey, bucketKey);
        const updated = records.map((r) => (r._id === record._id ? { ...r, [statusKey]: label } : r));
        saveBucketRecords(appKey, bucketKey, updated);
        onNavigate(currentScreen.id, "Action '" + label + "' applied.", "success");
    } else {
        showScreenBanner(bannerArea, "Action '" + label + "' triggered.", "info");
    }
}

/**
 * Finds which screen in the blueprint contains the form targeting a given table bucket.
 */
function findScreenWithMatchingForm(blueprint, currentScreen, bucketKey) {
    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];

    for (const screen of screens) {
        const forms = screen && Array.isArray(screen.forms) ? screen.forms : [];
        for (const formDef of forms) {
            const resolved = resolveFormTarget(blueprint, screen, formDef);
            if (resolved.bucketKey === bucketKey) {
                return screen;
            }
        }
    }

    if (currentScreen && Array.isArray(currentScreen.forms) && currentScreen.forms.length > 0) {
        return currentScreen;
    }

    return null;
}

/**
 * Fallback editor rendered inside the table card only when no form exists in the blueprint.
 */
function createInlineFallbackEditForm(tableDef, bucketKey, currentScreen, appKey, onNavigate, bannerArea) {
    const cols = Array.isArray(tableDef.columns) ? tableDef.columns : [];
    const fallbackFormDef = {
        title: getSafeText(tableDef.title, "Record"),
        fields: cols.map((col) => ({
            name: getSafeText(col.key, "field"),
            label: getSafeText(col.label, getSafeText(col.key, "Field")),
            type: "text",
            validationRules: { required: true }
        }))
    };

    const card = document.createElement("div");
    card.className = "dynamic-section-card";

    const heading = document.createElement("h5");
    heading.textContent = "Edit Record";
    card.appendChild(heading);

    const formEl = document.createElement("form");
    formEl.noValidate = true;

    for (const fieldDef of fallbackFormDef.fields) {
        formEl.appendChild(createFormField(fieldDef, getRecordValue(activeEditState.record, fieldDef.name)));
    }

    const bar = document.createElement("div");
    bar.className = "app-action-bar";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "app-btn";
    saveBtn.textContent = "Update Record";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "app-btn secondary";
    cancelBtn.textContent = "Cancel Edit";
    cancelBtn.addEventListener("click", () => {
        activeEditState = null;
        onNavigate(currentScreen.id, "Edit cancelled.", "info");
    });

    bar.appendChild(saveBtn);
    bar.appendChild(cancelBtn);
    formEl.appendChild(bar);

    formEl.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!validateDynamicForm(formEl)) {
            showScreenBanner(bannerArea, "Please fix the required fields highlighted below.", "error");
            return;
        }
        const values = collectFormValues(formEl);
        const records = getBucketRecords(appKey, bucketKey);
        const updated = records.map((r) => (r._id === activeEditState.record._id ? { ...r, ...values } : r));
        saveBucketRecords(appKey, bucketKey, updated);
        activeEditState = null;
        onNavigate(currentScreen.id, "Record updated successfully.", "success");
    });

    card.appendChild(formEl);
    return card;
}

/**
 * Displays a read-only detail box when a user clicks View on a table row.
 */
function createRecordDetailsBox(record, columns, onClose) {
    const box = document.createElement("div");
    box.className = "record-details-box";

    const title = document.createElement("strong");
    title.textContent = "Record Details";
    box.appendChild(title);

    const list = document.createElement("ul");
    list.style.paddingLeft = "18px";
    list.style.marginBottom = "8px";

    for (const col of columns) {
        const li = document.createElement("li");
        const label = getSafeText(col && col.label, getSafeText(col && col.key, "Field"));
        li.textContent = label + ": " + getCellValueForColumn(record, col);
        list.appendChild(li);
    }

    box.appendChild(list);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "table-action-btn";
    closeBtn.textContent = "Close Details";
    closeBtn.addEventListener("click", onClose);
    box.appendChild(closeBtn);

    return box;
}

/**
 * Renders screen-level action buttons.
 */
function createActionButtons(actions, onNavigate, onFeedback) {
    const bar = document.createElement("div");
    bar.className = "app-action-bar";

    for (const action of actions) {
        if (!action || typeof action !== "object") {
            continue;
        }

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "app-btn secondary";
        btn.textContent = getSafeText(action.label, "Action");

        btn.addEventListener("click", () => {
            const actionType = getSafeText(action.type, "").toLowerCase();
            if (actionType === "navigate" && action.target) {
                onNavigate(action.target);
            } else {
                onFeedback("Action '" + btn.textContent + "' clicked.", "info");
            }
        });

        bar.appendChild(btn);
    }

    return bar;
}

/**
 * Displays a status banner inside the currently active generated screen.
 */
function showScreenBanner(bannerContainer, message, type) {
    bannerContainer.replaceChildren();
    const banner = document.createElement("div");
    banner.className = "app-status-banner";
    if (type === "error") {
        banner.classList.add("error");
    } else if (type === "success") {
        banner.classList.add("success");
    }
    banner.textContent = message;
    bannerContainer.appendChild(banner);
}

/**
 * Finds the matching cell value on a record for a given column definition.
 */
function getCellValueForColumn(record, col) {
    if (!record || !col) {
        return "—";
    }
    const rawKey = getSafeText(col.key, "");
    const val = getRecordValue(record, rawKey);
    return val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : "—";
}

/**
 * Looks up a field value on a record by exact or normalized key name.
 */
function getRecordValue(record, key) {
    if (!record || typeof record !== "object" || !key) {
        return undefined;
    }
    if (Object.prototype.hasOwnProperty.call(record, key)) {
        return record[key];
    }
    const targetNorm = normalizeKey(key);
    for (const existingKey of Object.keys(record)) {
        if (normalizeKey(existingKey) === targetNorm) {
            return record[existingKey];
        }
    }
    return undefined;
}

function normalizeKey(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function tableHasStatusColumn(tableDef) {
    if (!tableDef || !Array.isArray(tableDef.columns)) {
        return false;
    }
    return tableDef.columns.some((col) => {
        const key = normalizeKey(getSafeText(col && col.key, ""));
        return key === "status" || key === "state" || key === "approvalstatus";
    });
}

function getStatusFieldKey(record, tableDef) {
    if (tableDef && Array.isArray(tableDef.columns)) {
        for (const col of tableDef.columns) {
            const rawKey = getSafeText(col && col.key, "");
            const norm = normalizeKey(rawKey);
            if (norm === "status" || norm === "state" || norm === "approvalstatus") {
                return rawKey;
            }
        }
    }
    if (record && typeof record === "object") {
        for (const k of Object.keys(record)) {
            const norm = normalizeKey(k);
            if (norm === "status" || norm === "state" || norm === "approvalstatus") {
                return k;
            }
        }
    }
    return "status";
}

function findStatusValue(record) {
    if (!record || typeof record !== "object") {
        return "";
    }
    for (const key of Object.keys(record)) {
        const norm = normalizeKey(key);
        if (norm === "status" || norm === "state" || norm === "approvalstatus") {
            return String(record[key] || "");
        }
    }
    return "";
}

/**
 * Returns a trimmed non-empty string or a safe fallback value.
 */
function getSafeText(value, fallback) {
    if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
    }
    return fallback;
}

/**
 * Clears the generated application display area and removes the last active blueprint reference.
 */
function clearOutputArea() {
    latestGeneratedBlueprint = null;
    activeEditState = null;
    activeViewedRecord = null;
    isShowingJsonView = false;
    toggleViewBtn.hidden = true;
    localStorage.removeItem(LAST_BLUEPRINT_KEY);
    localStorage.removeItem(LAST_ACTIVE_SCREEN_KEY);
    generatedAppArea.replaceChildren();
    formMessage.textContent = "";
}

/**
 * Displays a status or validation message below the form.
 */
function showMessage(message, isSuccess) {
    formMessage.textContent = message;
    formMessage.classList.toggle("success", isSuccess);
}

// Register event listeners
documentUpload.addEventListener("change", handleFileSelection);
extractBtn.addEventListener("click", uploadAndExtractFiles);
clearFilesBtn.addEventListener("click", clearSelectedFiles);
clearExtractedBtn.addEventListener("click", clearExtractedArea);
generateBtn.addEventListener("click", handleGenerateClick);
toggleViewBtn.addEventListener("click", toggleBlueprintView);
clearOutputBtn.addEventListener("click", clearOutputArea);
checkBackendBtn.addEventListener("click", checkBackendStatus);

// On page load, check backend status and restore any saved generated application
window.addEventListener("DOMContentLoaded", () => {
    checkBackendStatus();
    restoreSavedApplication();
});

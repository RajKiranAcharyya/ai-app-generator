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
// localStorage Persistence & Seed Data Helpers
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

function saveAppData(appKey, appData) {
    try {
        localStorage.setItem(appKey, JSON.stringify(appData));
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Seeds initial entity records once per generated application if not already stored.
 */
function ensureSeedData(blueprint, appKey) {
    if (!blueprint || !blueprint.seedData || typeof blueprint.seedData !== "object") {
        return;
    }

    const appData = loadAppData(appKey);
    let changed = false;

    for (const entityName of Object.keys(blueprint.seedData)) {
        const bucketKey = "entity:" + entityName;
        if (Array.isArray(appData[bucketKey])) {
            continue;
        }

        const rawList = blueprint.seedData[entityName];
        if (!Array.isArray(rawList)) {
            continue;
        }

        appData[bucketKey] = rawList
            .filter((item) => item && typeof item === "object")
            .map((item) => {
                const record = { _id: item._id || createRecordId(), ...item };
                initializeOwnerQuotaFields(record, entityName, blueprint.quotaTracking);
                return record;
            });
        changed = true;
    }

    if (changed) {
        saveAppData(appKey, appData);
    }
}

/**
 * Ensures an owner record (e.g., an employee) has allocated/used/remaining fields initialized.
 */
function initializeOwnerQuotaFields(record, entityName, quotaTracking) {
    if (!quotaTracking || quotaTracking.ownerEntity !== entityName || !Array.isArray(quotaTracking.categories)) {
        return;
    }

    for (const cat of quotaTracking.categories) {
        if (!cat || typeof cat !== "object") {
            continue;
        }
        const allocatedKey = getSafeText(cat.allocatedField, "");
        const usedKey = getSafeText(cat.usedField, "");
        const remainingKey = getSafeText(cat.remainingField, "");
        if (!allocatedKey || !usedKey || !remainingKey) {
            continue;
        }

        const defaultAlloc = Number(cat.defaultAllocated || 0);
        const allocated = record[allocatedKey] !== undefined && record[allocatedKey] !== ""
            ? Number(record[allocatedKey])
            : defaultAlloc;
        const used = record[usedKey] !== undefined && record[usedKey] !== ""
            ? Number(record[usedKey])
            : 0;
        const remaining = record[remainingKey] !== undefined && record[remainingKey] !== ""
            ? Number(record[remainingKey])
            : Math.max(0, allocated - used);

        record[allocatedKey] = Number.isNaN(allocated) ? defaultAlloc : allocated;
        record[usedKey] = Number.isNaN(used) ? 0 : used;
        record[remainingKey] = Number.isNaN(remaining) ? Math.max(0, record[allocatedKey] - record[usedKey]) : remaining;
    }
}

/**
 * Returns the storage bucket key for a table (shared by entity if configured, else per screen).
 */
function getTableBucketKey(screen, table, tableIndex) {
    if (table && typeof table.entity === "string" && table.entity.trim().length > 0) {
        return "entity:" + table.entity.trim();
    }
    const screenId = getSafeText(screen && screen.id, "screen");
    const tableId = getSafeText(table && table.id, "table_" + tableIndex);
    return screenId + ":" + tableId;
}

function getBucketRecords(appKey, bucketKey) {
    const appData = loadAppData(appKey);
    const list = appData[bucketKey];
    return Array.isArray(list) ? list : [];
}

function saveBucketRecords(appKey, bucketKey, records) {
    const appData = loadAppData(appKey);
    appData[bucketKey] = records;
    return saveAppData(appKey, appData);
}

function createRecordId() {
    return "rec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
}

// ============================================================================
// Active User Context & Quota Helpers (Blueprint-Driven)
// ============================================================================

function getActiveUserContext(blueprint, appKey) {
    const uc = blueprint && blueprint.userContext;
    if (!uc || !uc.enabled || !uc.userEntity) {
        return null;
    }

    const users = getBucketRecords(appKey, "entity:" + uc.userEntity);
    if (users.length === 0) {
        return null;
    }

    const appData = loadAppData(appKey);
    const idField = getSafeText(uc.idField, "id");
    const savedUserId = appData.__activeUserId || uc.defaultUserId;

    const activeUser = users.find((u) => String(getRecordValue(u, idField) || "") === String(savedUserId || ""))
        || users[0];

    return {
        config: uc,
        users: users,
        activeUser: activeUser
    };
}

function setActiveUserId(appKey, userId) {
    const appData = loadAppData(appKey);
    appData.__activeUserId = userId;
    saveAppData(appKey, appData);
}

/**
 * Finds an owner record in quotaTracking.ownerEntity by ID or Name.
 */
function findQuotaOwnerRecord(blueprint, appKey, ownerIdentifier, activeUserCtx) {
    const qt = blueprint && blueprint.quotaTracking;
    if (!qt || !qt.ownerEntity) {
        return null;
    }

    const owners = getBucketRecords(appKey, "entity:" + qt.ownerEntity);
    if (owners.length === 0) {
        return null;
    }

    const keyField = getSafeText(qt.ownerKeyField, "id");
    const nameField = getSafeText(qt.ownerNameField, "name");

    if (ownerIdentifier !== undefined && ownerIdentifier !== null && String(ownerIdentifier).trim() !== "") {
        const needle = normalizeKey(ownerIdentifier);
        const found = owners.find((owner) => {
            const idMatch = normalizeKey(getRecordValue(owner, keyField)) === needle;
            const nameMatch = normalizeKey(getRecordValue(owner, nameField)) === needle;
            return idMatch || nameMatch;
        });
        if (found) {
            return found;
        }
    }

    if (activeUserCtx && activeUserCtx.activeUser) {
        const activeId = getRecordValue(activeUserCtx.activeUser, keyField);
        return owners.find((o) => String(getRecordValue(o, keyField)) === String(activeId))
            || activeUserCtx.activeUser;
    }

    return owners[0];
}

/**
 * Matches a category string (e.g. "Sick" or "Sick Leave") to a category definition.
 */
function findQuotaCategory(quotaTracking, categoryValue) {
    if (!quotaTracking || !Array.isArray(quotaTracking.categories) || !categoryValue) {
        return null;
    }

    const targetNorm = normalizeKey(categoryValue);
    if (!targetNorm) {
        return null;
    }

    return quotaTracking.categories.find((cat) => {
        const keyNorm = normalizeKey(cat.key);
        const labelNorm = normalizeKey(cat.label);
        return keyNorm === targetNorm
            || labelNorm === targetNorm
            || keyNorm.startsWith(targetNorm)
            || targetNorm.startsWith(keyNorm);
    }) || null;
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
    ensureSeedData(blueprint, appKey);

    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];
    const navigation = buildNavigationItems(blueprint.navigation, screens);

    // Create app shell and apply safe theme colors
    const appShell = document.createElement("div");
    appShell.className = "generated-app-shell";
    applyBlueprintTheme(appShell, blueprint.theme);

    // Header with app name, description, and optional active user switcher
    const header = document.createElement("div");
    header.className = "app-shell-header";

    const headerTitleBox = document.createElement("div");
    const appTitle = document.createElement("h4");
    appTitle.textContent = getSafeText(blueprint.appName, "Generated Application");
    headerTitleBox.appendChild(appTitle);

    if (typeof blueprint.description === "string" && blueprint.description.trim()) {
        const appDesc = document.createElement("p");
        appDesc.textContent = blueprint.description.trim();
        headerTitleBox.appendChild(appDesc);
    }
    header.appendChild(headerTitleBox);

    const userSwitcherContainer = document.createElement("div");
    header.appendChild(userSwitcherContainer);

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

    const defaultScreenId = navigation.length > 0 ? navigation[0].screenId : screens[0].id;
    let activeScreenId = screens.some((s) => s && s.id === preferredScreenId)
        ? preferredScreenId
        : defaultScreenId;

    function refreshUserSwitcher() {
        userSwitcherContainer.replaceChildren();
        const ctx = getActiveUserContext(blueprint, appKey);
        if (!ctx) {
            return;
        }

        const wrapper = document.createElement("div");
        wrapper.className = "app-header-user";

        const label = document.createElement("span");
        label.textContent = "Acting as:";

        const select = document.createElement("select");
        const idField = getSafeText(ctx.config.idField, "id");
        const nameField = getSafeText(ctx.config.nameField, "name");
        const roleField = getSafeText(ctx.config.roleField, "role");
        const activeId = String(getRecordValue(ctx.activeUser, idField) || "");

        for (const u of ctx.users) {
            const opt = document.createElement("option");
            const uid = String(getRecordValue(u, idField) || "");
            const uname = String(getRecordValue(u, nameField) || uid);
            const urole = String(getRecordValue(u, roleField) || "");
            opt.value = uid;
            opt.textContent = urole ? uname + " (" + urole + ")" : uname;
            if (uid === activeId) {
                opt.selected = true;
            }
            select.appendChild(opt);
        }

        select.addEventListener("change", () => {
            setActiveUserId(appKey, select.value);
            activeEditState = null;
            activeViewedRecord = null;
            navigateToScreen(activeScreenId, "Switched active user.", "info");
        });

        wrapper.appendChild(label);
        wrapper.appendChild(select);
        userSwitcherContainer.appendChild(wrapper);
    }

    function navigateToScreen(targetScreenId, statusTextMessage, bannerType) {
        refreshUserSwitcher();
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
    refreshUserSwitcher();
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

function applyBlueprintTheme(appShell, theme) {
    if (!theme || typeof theme !== "object") {
        return;
    }

    appShell.style.setProperty("--app-primary", sanitizeHexColor(theme.primaryColor, "#4f46e5"));
    appShell.style.setProperty("--app-secondary", sanitizeHexColor(theme.secondaryColor, "#0ea5e9"));
    appShell.style.setProperty("--app-bg", sanitizeHexColor(theme.backgroundColor, "#f8fafc"));
}

function sanitizeHexColor(value, fallbackColor) {
    if (typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/.test(value.trim())) {
        return value.trim();
    }
    return fallbackColor;
}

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

function findScreenOrFirst(screens, screenId) {
    return screens.find((s) => s && s.id === screenId) || screens[0];
}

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
 * Renders a single screen: title, banner, quota balances, dashboard counts, actions, forms, and tables.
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

    const activeUserCtx = getActiveUserContext(blueprint, appKey);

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

    const bannerArea = document.createElement("div");
    container.appendChild(bannerArea);
    if (statusMessage) {
        showScreenBanner(bannerArea, statusMessage, bannerType || "info");
    }

    // Render quota balance cards when configured on the screen (e.g. Employee Dashboard)
    const screenType = getSafeText(screen.type, "").toLowerCase();
    const shouldShowQuota = Boolean(
        blueprint.quotaTracking
        && (
            (screen.quotaDisplay && screen.quotaDisplay.showForActiveUser !== false)
            || (screenType === "dashboard" && !screenHasFilteredQueueTable(screen))
        )
    );
    if (shouldShowQuota) {
        container.appendChild(createQuotaBalanceCards(blueprint, appKey, activeUserCtx));
    }

    // Dashboard summary with deduplicated live counts from localStorage
    if (screenType === "dashboard") {
        container.appendChild(createDashboardSummary(blueprint, appKey));
    }

    if (Array.isArray(screen.actions) && screen.actions.length > 0) {
        const actionBar = createActionButtons(screen.actions, onNavigate, (msg, type) => {
            showScreenBanner(bannerArea, msg, type);
        });
        container.appendChild(actionBar);
    }

    const forms = Array.isArray(screen.forms) ? screen.forms : [];
    for (const formDef of forms) {
        container.appendChild(
            createFormSection(formDef, screen, blueprint, appKey, activeUserCtx, onNavigate, bannerArea)
        );
    }

    const tables = Array.isArray(screen.tables) ? screen.tables : [];
    for (let i = 0; i < tables.length; i++) {
        container.appendChild(
            createTableSection(tables[i], i, screen, blueprint, appKey, activeUserCtx, onNavigate, bannerArea)
        );
    }

    if (screenType !== "dashboard" && !shouldShowQuota && forms.length === 0 && tables.length === 0) {
        const emptyHint = document.createElement("p");
        emptyHint.className = "empty-hint";
        emptyHint.textContent = "This screen has no forms or tables configured.";
        container.appendChild(emptyHint);
    }
}

function screenHasFilteredQueueTable(screen) {
    const tables = Array.isArray(screen && screen.tables) ? screen.tables : [];
    return tables.some((t) => t && t.filter && typeof t.filter === "object" && Object.keys(t.filter).length > 0);
}

/**
 * Renders generic quota/balance cards (allocated, used, remaining) for the active user.
 */
function createQuotaBalanceCards(blueprint, appKey, activeUserCtx) {
    const qt = blueprint.quotaTracking;
    const owner = findQuotaOwnerRecord(blueprint, appKey, null, activeUserCtx);

    const wrapper = document.createElement("div");

    if (owner) {
        const ownerLabel = document.createElement("p");
        ownerLabel.className = "empty-hint";
        ownerLabel.style.marginBottom = "8px";
        const ownerName = getRecordValue(owner, getSafeText(qt.ownerNameField, "name")) || "Current User";
        ownerLabel.textContent = "Balances for: " + ownerName;
        wrapper.appendChild(ownerLabel);
    }

    const grid = document.createElement("div");
    grid.className = "quota-cards-grid";

    const categories = Array.isArray(qt.categories) ? qt.categories : [];
    for (const cat of categories) {
        const card = document.createElement("div");
        card.className = "quota-card";

        const title = document.createElement("div");
        title.className = "quota-card-title";
        title.textContent = getSafeText(cat.label, getSafeText(cat.key, "Balance"));
        card.appendChild(title);

        const defaultAlloc = Number(cat.defaultAllocated || 0);
        const allocated = owner && cat.allocatedField ? Number(getRecordValue(owner, cat.allocatedField) ?? defaultAlloc) : defaultAlloc;
        const used = owner && cat.usedField ? Number(getRecordValue(owner, cat.usedField) ?? 0) : 0;
        const remaining = owner && cat.remainingField
            ? Number(getRecordValue(owner, cat.remainingField) ?? Math.max(0, allocated - used))
            : Math.max(0, allocated - used);

        const metrics = document.createElement("div");
        metrics.className = "quota-metrics";

        metrics.appendChild(createQuotaMetric("Allocated", allocated));
        metrics.appendChild(createQuotaMetric("Used", used));
        metrics.appendChild(createQuotaMetric("Remaining", remaining, true));

        card.appendChild(metrics);
        grid.appendChild(card);
    }

    wrapper.appendChild(grid);
    return wrapper;
}

function createQuotaMetric(label, value, highlight) {
    const span = document.createElement("span");
    if (highlight) {
        span.className = "quota-remaining";
    }
    const strong = document.createElement("strong");
    strong.textContent = String(Number.isNaN(value) ? 0 : value);
    span.appendChild(strong);
    span.appendChild(document.createTextNode(label));
    return span;
}

/**
 * Builds live dashboard count cards using deduplicated saved entity/table buckets.
 */
function createDashboardSummary(blueprint, appKey) {
    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];
    const appData = loadAppData(appKey);

    let totalRecords = 0;
    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    const seenBuckets = new Set();
    const tableStats = [];

    for (const screen of screens) {
        const tables = screen && Array.isArray(screen.tables) ? screen.tables : [];
        for (let i = 0; i < tables.length; i++) {
            const table = tables[i];
            const bucketKey = getTableBucketKey(screen, table, i);
            if (seenBuckets.has(bucketKey)) {
                continue;
            }
            seenBuckets.add(bucketKey);

            const records = Array.isArray(appData[bucketKey]) ? appData[bucketKey] : [];
            totalRecords += records.length;

            tableStats.push({
                label: getSafeText(table && table.title, "Records"),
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
 * Resolves which entity/table bucket a form saves its records into.
 */
function resolveFormTarget(blueprint, currentScreen, formDef) {
    const screens = Array.isArray(blueprint.screens) ? blueprint.screens : [];
    const actions = Array.isArray(formDef && formDef.actions) ? formDef.actions : [];

    // 0. If form declares an explicit entity, bind directly to "entity:<name>"
    if (formDef && typeof formDef.entity === "string" && formDef.entity.trim().length > 0) {
        const entityName = formDef.entity.trim();
        const bucketKey = "entity:" + entityName;

        let targetScreenId = getSafeText(currentScreen && currentScreen.id, "");
        let targetTable = null;

        for (const action of actions) {
            if (action && getSafeText(action.type, "").toLowerCase() === "submit" && action.target) {
                const candidate = screens.find((s) => s && s.id === action.target);
                if (candidate) {
                    targetScreenId = candidate.id;
                    const tables = Array.isArray(candidate.tables) ? candidate.tables : [];
                    targetTable = tables.find((t) => t && t.entity === entityName) || tables[0] || null;
                    break;
                }
            }
        }

        if (!targetTable) {
            for (const screen of screens) {
                const tables = screen && Array.isArray(screen.tables) ? screen.tables : [];
                const found = tables.find((t) => t && t.entity === entityName);
                if (found) {
                    targetTable = found;
                    break;
                }
            }
        }

        return { bucketKey, targetScreenId, targetTable, entityName };
    }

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
 * Creates a form card supporting calculations, quota checks, creating, and editing.
 */
function createFormSection(formDef, currentScreen, blueprint, appKey, activeUserCtx, onNavigate, bannerArea) {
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

    // Optional live quota hint box inside forms with quotaCheck
    let quotaHintBox = null;
    if (formDef.quotaCheck && blueprint.quotaTracking) {
        quotaHintBox = document.createElement("div");
        quotaHintBox.className = "quota-hint-box";
        formEl.appendChild(quotaHintBox);
    }

    const rawFields = Array.isArray(formDef.fields) ? formDef.fields : [];
    const fields = [...rawFields];

    // Ensure every calculated targetField (e.g. "days" or "total") has a visible readonly field
    if (Array.isArray(formDef.calculations)) {
        for (const calc of formDef.calculations) {
            if (calc && calc.targetField) {
                const targetNorm = normalizeKey(calc.targetField);
                const exists = fields.some((f) => f && normalizeKey(f.name) === targetNorm);
                if (!exists) {
                    const rawName = String(calc.targetField);
                    const prettyLabel = rawName.charAt(0).toUpperCase() + rawName.slice(1).replace(/([A-Z])/g, " $1");
                    fields.push({
                        name: rawName,
                        label: prettyLabel,
                        type: "number",
                        readonly: true,
                        placeholder: "Auto-calculated",
                        validationRules: { required: false }
                    });
                }
            }
        }
    }

    if (fields.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "No fields defined for this form.";
        formEl.appendChild(hint);
    } else {
        for (const fieldDef of fields) {
            let initialValue;
            if (isEditingThisTarget) {
                initialValue = getRecordValue(activeEditState.record, fieldDef.name);
            } else {
                initialValue = getDefaultValueFromActiveUser(fieldDef, activeUserCtx, targetInfo);
            }
            formEl.appendChild(createFormField(fieldDef, initialValue));
        }
    }

    // Wire up live calculated fields (e.g., inclusive date difference) & quota balance hint
    function updateCalculationsAndQuotaHint() {
        applyFormCalculations(formEl, formDef.calculations);
        if (quotaHintBox) {
            evaluateQuotaHint(formEl, formDef.quotaCheck, blueprint, appKey, activeUserCtx, quotaHintBox);
        }
    }

    formEl.addEventListener("input", updateCalculationsAndQuotaHint);
    formEl.addEventListener("change", updateCalculationsAndQuotaHint);
    updateCalculationsAndQuotaHint();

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
                updateCalculationsAndQuotaHint();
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

    // Handle form submission: calculate, validate required fields & business rules, save
    formEl.addEventListener("submit", (event) => {
        event.preventDefault();
        clearFormErrors(formEl);

        const calcError = applyFormCalculations(formEl, formDef.calculations);
        if (calcError) {
            showScreenBanner(bannerArea, calcError, "error");
            return;
        }

        if (!validateDynamicForm(formEl)) {
            showScreenBanner(bannerArea, "Please fix the required fields highlighted below.", "error");
            return;
        }

        if (formDef.quotaCheck && blueprint.quotaTracking) {
            const quotaError = evaluateQuotaHint(
                formEl,
                formDef.quotaCheck,
                blueprint,
                appKey,
                activeUserCtx,
                quotaHintBox
            );
            if (quotaError) {
                showScreenBanner(bannerArea, quotaError, "error");
                return;
            }
        }

        const submittedValues = collectFormValues(formEl);

        // Attach active user identity fields if the form omits them on a user-scoped entity
        if (activeUserCtx && activeUserCtx.activeUser && targetInfo.entityName !== activeUserCtx.config.userEntity) {
            const idField = getSafeText(activeUserCtx.config.idField, "employeeId");
            const nameField = getSafeText(activeUserCtx.config.nameField, "name");
            if (!submittedValues[idField]) {
                submittedValues[idField] = getRecordValue(activeUserCtx.activeUser, idField) || "";
            }
            if (!submittedValues.employeeName && getRecordValue(activeUserCtx.activeUser, nameField)) {
                submittedValues.employeeName = getRecordValue(activeUserCtx.activeUser, nameField);
            }
        }

        const existingRecords = getBucketRecords(appKey, targetInfo.bucketKey);

        if (isEditingThisTarget && activeEditState) {
            const updatedRecords = existingRecords.map((rec) => {
                if (rec._id === activeEditState.record._id) {
                    const merged = { ...rec, ...submittedValues };
                    if (targetInfo.entityName) {
                        initializeOwnerQuotaFields(merged, targetInfo.entityName, blueprint.quotaTracking);
                    }
                    return merged;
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

        const newRecord = {
            _id: createRecordId(),
            ...submittedValues
        };

        if (targetInfo.entityName) {
            initializeOwnerQuotaFields(newRecord, targetInfo.entityName, blueprint.quotaTracking);
        }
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

function getDefaultValueFromActiveUser(fieldDef, activeUserCtx, targetInfo) {
    if (!activeUserCtx || !activeUserCtx.activeUser || !fieldDef || !fieldDef.name) {
        return undefined;
    }
    if (targetInfo.entityName && targetInfo.entityName === activeUserCtx.config.userEntity) {
        return undefined;
    }

    const fieldNorm = normalizeKey(fieldDef.name);
    const idField = getSafeText(activeUserCtx.config.idField, "employeeId");
    const nameField = getSafeText(activeUserCtx.config.nameField, "name");

    if (fieldNorm === normalizeKey(idField)) {
        return getRecordValue(activeUserCtx.activeUser, idField);
    }
    if (fieldNorm === "employeename" || fieldNorm === "requester" || fieldNorm === normalizeKey(nameField)) {
        return getRecordValue(activeUserCtx.activeUser, nameField);
    }
    return undefined;
}

/**
 * Evaluates declarative form calculations (such as dateDiffDays or multiply).
 */
function applyFormCalculations(formEl, calculations) {
    if (!Array.isArray(calculations) || calculations.length === 0) {
        return null;
    }

    for (const calc of calculations) {
        if (!calc || typeof calc !== "object") {
            continue;
        }
        const op = getSafeText(calc.operation, "").toLowerCase();
        const targetInput = findFormInputByName(formEl, calc.targetField);

        if (op === "datediffdays") {
            const startInput = findFormInputByName(formEl, calc.startField);
            const endInput = findFormInputByName(formEl, calc.endField);
            if (!startInput || !endInput || !targetInput) {
                continue;
            }

            if (!startInput.value || !endInput.value) {
                targetInput.value = "";
                continue;
            }

            const startUtc = parseUtcDate(startInput.value);
            const endUtc = parseUtcDate(endInput.value);
            if (startUtc === null || endUtc === null) {
                targetInput.value = "";
                continue;
            }

            if (endUtc < startUtc) {
                targetInput.value = "";
                markFieldInvalid(endInput, "End date cannot be earlier than start date.");
                return "End date cannot be earlier than start date.";
            }

            const diffDays = Math.round((endUtc - startUtc) / 86400000) + (calc.inclusive === false ? 0 : 1);
            targetInput.value = String(diffDays);
        } else if (op === "multiply") {
            const leftInput = findFormInputByName(formEl, calc.leftField);
            const rightInput = findFormInputByName(formEl, calc.rightField);
            if (!leftInput || !rightInput || !targetInput) {
                continue;
            }
            const a = Number(leftInput.value || 0);
            const b = Number(rightInput.value || 0);
            targetInput.value = !Number.isNaN(a) && !Number.isNaN(b) ? String(a * b) : "";
        }
    }

    return null;
}

function parseUtcDate(dateStr) {
    const parts = String(dateStr).split("-");
    if (parts.length !== 3) {
        return null;
    }
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
        return null;
    }
    return Date.UTC(year, month - 1, day);
}

/**
 * Checks available balance for the selected category and updates the live hint box.
 * Returns an error string if the requested amount exceeds the remaining balance.
 */
function evaluateQuotaHint(formEl, quotaCheck, blueprint, appKey, activeUserCtx, hintBox) {
    const qt = blueprint.quotaTracking;
    if (!qt || !quotaCheck) {
        return null;
    }

    const ownerInput = findFormInputByName(formEl, quotaCheck.ownerField);
    const categoryInput = findFormInputByName(formEl, quotaCheck.categoryField);
    const amountInput = findFormInputByName(formEl, quotaCheck.amountField);

    const ownerIdentifier = ownerInput ? ownerInput.value : null;
    const owner = findQuotaOwnerRecord(blueprint, appKey, ownerIdentifier, activeUserCtx);
    const categoryValue = categoryInput ? categoryInput.value : "";
    const category = findQuotaCategory(qt, categoryValue);

    if (!owner || !category) {
        if (hintBox) {
            hintBox.classList.remove("insufficient");
            hintBox.textContent = "Select a leave type and dates to see your available balance.";
        }
        return null;
    }

    const remaining = Number(getRecordValue(owner, category.remainingField) ?? 0);
    const ownerName = getRecordValue(owner, getSafeText(qt.ownerNameField, "name")) || "Employee";
    const requested = amountInput && amountInput.value !== "" ? Number(amountInput.value) : 0;

    if (requested > remaining) {
        const msg = "Insufficient " + category.label + " balance for " + ownerName
            + ": requested " + requested + " days, but only " + remaining + " days available.";
        if (hintBox) {
            hintBox.classList.add("insufficient");
            hintBox.textContent = msg;
        }
        if (amountInput) {
            markFieldInvalid(amountInput, msg);
        }
        return msg;
    }

    if (hintBox) {
        hintBox.classList.remove("insufficient");
        hintBox.textContent = "Available " + category.label + " balance for " + ownerName + ": "
            + remaining + " days" + (requested > 0 ? " (Requesting: " + requested + " days)" : "");
    }
    return null;
}

function findFormInputByName(formEl, fieldName) {
    if (!fieldName) {
        return null;
    }
    const targetNorm = normalizeKey(fieldName);
    const inputs = formEl.querySelectorAll("input, select, textarea");
    for (const input of inputs) {
        if (normalizeKey(input.name) === targetNorm) {
            return input;
        }
    }
    return null;
}

function markFieldInvalid(inputEl, message) {
    const wrapper = inputEl.closest(".dynamic-field");
    if (!wrapper) {
        return;
    }
    wrapper.classList.add("invalid");
    const errSpan = wrapper.querySelector(".field-error-text");
    if (errSpan) {
        errSpan.textContent = message;
    }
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
    if (fieldDef.readonly === true) {
        inputEl.readOnly = true;
    }
    if (typeof fieldDef.placeholder === "string" && fieldType !== "select" && fieldType !== "checkbox") {
        inputEl.placeholder = fieldDef.placeholder;
    }
    if (typeof rules.minLength === "number" && rules.minLength > 0) {
        inputEl.dataset.minLength = String(rules.minLength);
    }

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

function validateDynamicForm(formEl) {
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
 * supporting filtering, CRUD, and guarded approval/rejection actions.
 */
function createTableSection(tableDef, tableIndex, currentScreen, blueprint, appKey, activeUserCtx, onNavigate, bannerArea) {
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
    const allRecords = getBucketRecords(appKey, bucketKey);
    const records = filterTableRecords(allRecords, tableDef.filter, activeUserCtx);

    if (activeViewedRecord && activeViewedRecord.bucketKey === bucketKey) {
        card.appendChild(createRecordDetailsBox(activeViewedRecord.record, columns, () => {
            activeViewedRecord = null;
            onNavigate(currentScreen.id);
        }));
    }

    if (activeEditState
            && activeEditState.appKey === appKey
            && activeEditState.bucketKey === bucketKey
            && activeEditState.useInlineFallback) {
        card.appendChild(createInlineFallbackEditForm(tableDef, bucketKey, currentScreen, appKey, onNavigate, bannerArea));
    }

    if (records.length === 0) {
        const emptyState = document.createElement("div");
        emptyState.className = "table-empty-state";
        const hasFilter = tableDef.filter && Object.keys(tableDef.filter).length > 0;
        emptyState.textContent = hasFilter
            ? "No matching records right now."
            : "No records saved yet. Submit the form to add your first record.";
        card.appendChild(emptyState);
        return card;
    }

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
                    activeUserCtx,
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

function filterTableRecords(records, filter, activeUserCtx) {
    if (!filter || typeof filter !== "object" || Object.keys(filter).length === 0) {
        return records;
    }

    return records.filter((record) => {
        for (const key of Object.keys(filter)) {
            let expected = filter[key];
            if (expected === "$activeUser" && activeUserCtx && activeUserCtx.activeUser) {
                const idField = getSafeText(activeUserCtx.config.idField, "id");
                expected = getRecordValue(activeUserCtx.activeUser, idField);
            }
            const actual = getRecordValue(record, key);
            if (normalizeKey(actual) !== normalizeKey(expected)) {
                return false;
            }
        }
        return true;
    });
}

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
 * Executes a table row action with declarative guards (requireStatus, preventSelfAction)
 * and quota deduction effects on approval.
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
        activeUserCtx,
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
        const rules = action && action.rules && typeof action.rules === "object" ? action.rules : {};
        const currentStatus = findStatusValue(record) || "Pending";
        const requiredStatus = getSafeText(rules.requireStatus, "Pending");

        // Guard 1: Prevent duplicate approval or rejection
        if (normalizeKey(currentStatus) !== normalizeKey(requiredStatus)) {
            showScreenBanner(
                bannerArea,
                "Action blocked: request is already " + currentStatus + " and cannot be modified again.",
                "error"
            );
            return;
        }

        // Guard 2: Prevent managers from approving or rejecting their own requests
        const shouldBlockSelf = rules.preventSelfAction === true
            || (blueprint.userContext && blueprint.userContext.enabled);
        if (shouldBlockSelf && activeUserCtx && activeUserCtx.activeUser) {
            const ownerField = getSafeText(rules.ownerField, getSafeText(activeUserCtx.config.idField, "employeeId"));
            const recordOwnerId = getRecordValue(record, ownerField);
            const recordOwnerName = getRecordValue(record, "employeeName") || getRecordValue(record, "name");
            const activeId = getRecordValue(activeUserCtx.activeUser, getSafeText(activeUserCtx.config.idField, "employeeId"));
            const activeName = getRecordValue(activeUserCtx.activeUser, getSafeText(activeUserCtx.config.nameField, "name"));

            const matchesById = recordOwnerId && activeId && normalizeKey(recordOwnerId) === normalizeKey(activeId);
            const matchesByName = recordOwnerName && activeName && normalizeKey(recordOwnerName) === normalizeKey(activeName);

            if (matchesById || matchesByName) {
                showScreenBanner(
                    bannerArea,
                    "Action blocked: managers cannot approve or reject their own requests.",
                    "error"
                );
                return;
            }
        }

        // Effect on Approve: Deduct requested quota/days from the employee's balance
        let deductionMessage = "";
        if (actionKind === "approve" && (rules.deductQuota || blueprint.quotaTracking)) {
            const deductResult = applyQuotaDeduction(blueprint, appKey, record, rules.deductQuota, activeUserCtx);
            if (deductResult.error) {
                showScreenBanner(bannerArea, deductResult.error, "error");
                return;
            }
            deductionMessage = deductResult.message || "";
        }

        const newStatus = actionKind === "approve" ? "Approved" : "Rejected";
        const statusKey = getStatusFieldKey(record, tableDef);
        const records = getBucketRecords(appKey, bucketKey);
        const updated = records.map((r) => (r._id === record._id ? { ...r, [statusKey]: newStatus } : r));
        saveBucketRecords(appKey, bucketKey, updated);

        if (activeViewedRecord && activeViewedRecord.record._id === record._id) {
            activeViewedRecord = {
                bucketKey: bucketKey,
                record: { ...record, [statusKey]: newStatus }
            };
        }

        const successMsg = actionKind === "approve"
            ? ("Request approved." + (deductionMessage ? " " + deductionMessage : ""))
            : "Request rejected. Leave balance remains unchanged.";

        onNavigate(currentScreen.id, successMsg, "success");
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
 * Deducts the requested amount from the matching owner's quota balance in localStorage.
 */
function applyQuotaDeduction(blueprint, appKey, record, deductCfg, activeUserCtx) {
    const qt = blueprint.quotaTracking;
    if (!qt || !qt.ownerEntity) {
        return { message: "" };
    }

    const cfg = deductCfg && typeof deductCfg === "object" ? deductCfg : {};
    const ownerField = getSafeText(cfg.ownerField, getSafeText(qt.ownerKeyField, "employeeId"));
    const categoryField = getSafeText(cfg.categoryField, "leaveType");
    const amountField = getSafeText(cfg.amountField, "days");

    const ownerIdentifier = getRecordValue(record, ownerField)
        || getRecordValue(record, "employeeName")
        || getRecordValue(record, "name");
    const owner = findQuotaOwnerRecord(blueprint, appKey, ownerIdentifier, activeUserCtx);

    const categoryVal = getRecordValue(record, categoryField);
    const category = findQuotaCategory(qt, categoryVal);
    const requestedAmount = Number(getRecordValue(record, amountField) || 0);

    if (!owner || !category || Number.isNaN(requestedAmount) || requestedAmount <= 0) {
        return { message: "" };
    }

    const allocated = Number(getRecordValue(owner, category.allocatedField) ?? category.defaultAllocated ?? 0);
    const currentUsed = Number(getRecordValue(owner, category.usedField) ?? 0);
    const currentRemaining = Number(getRecordValue(owner, category.remainingField) ?? Math.max(0, allocated - currentUsed));

    if (requestedAmount > currentRemaining) {
        return {
            error: "Cannot approve: insufficient " + category.label + " balance (" + currentRemaining + " days remaining)."
        };
    }

    const newUsed = currentUsed + requestedAmount;
    const newRemaining = Math.max(0, allocated - newUsed);

    const ownerBucket = "entity:" + qt.ownerEntity;
    const owners = getBucketRecords(appKey, ownerBucket);
    const updatedOwners = owners.map((o) => {
        if (o._id === owner._id) {
            return {
                ...o,
                [category.usedField]: newUsed,
                [category.remainingField]: newRemaining
            };
        }
        return o;
    });

    saveBucketRecords(appKey, ownerBucket, updatedOwners);

    return {
        message: "Deducted " + requestedAmount + " days from " + category.label + " (" + newRemaining + " days remaining)."
    };
}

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
        clearFormErrors(formEl);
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

function getCellValueForColumn(record, col) {
    if (!record || !col) {
        return "—";
    }
    const rawKey = getSafeText(col.key, "");
    const val = getRecordValue(record, rawKey);
    return val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : "—";
}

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

function getSafeText(value, fallback) {
    if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
    }
    return fallback;
}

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

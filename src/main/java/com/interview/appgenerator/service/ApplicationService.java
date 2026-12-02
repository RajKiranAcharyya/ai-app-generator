package com.interview.appgenerator.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Service;

/**
 * Service that generates and validates a structured JSON application blueprint using Groq.
 */
@Service
public class ApplicationService {

    private static final String SYSTEM_PROMPT = """
        You are an expert software architect. Generate a structured JSON application blueprint
        based ONLY on the user's business requirements and optional document text.
        Do not assume or hardcode any unrelated domain.
        Return ONLY valid JSON with no markdown, no code fences, and no extra explanation.

        Use this exact top-level JSON structure:
        {
          "appName": "Short application name",
          "description": "Clear 1-2 sentence summary of the application",
          "theme": {
            "primaryColor": "#4f46e5",
            "secondaryColor": "#0ea5e9",
            "backgroundColor": "#f8fafc",
            "layout": "sidebar"
          },
          "userContext": {
            "enabled": true,
            "userEntity": "employees",
            "idField": "employeeId",
            "nameField": "name",
            "roleField": "role",
            "defaultUserId": "EMP001"
          },
          "quotaTracking": {
            "ownerEntity": "employees",
            "ownerKeyField": "employeeId",
            "ownerNameField": "name",
            "categories": [
              {
                "key": "Casual Leave",
                "label": "Casual Leave",
                "allocatedField": "casualAllocated",
                "usedField": "casualUsed",
                "remainingField": "casualRemaining",
                "defaultAllocated": 12
              }
            ]
          },
          "seedData": {
            "employees": [
              {
                "employeeId": "EMP001",
                "name": "Alice Johnson",
                "role": "Employee",
                "casualAllocated": 12,
                "casualUsed": 0,
                "casualRemaining": 12
              }
            ]
          },
          "navigation": [
            { "label": "Menu Label", "screenId": "screen_id" }
          ],
          "screens": [
            {
              "id": "screen_id",
              "title": "Screen Title",
              "type": "dashboard | form | list",
              "quotaDisplay": {
                "showForActiveUser": true
              },
              "forms": [
                {
                  "id": "form_id",
                  "title": "Form Title",
                  "entity": "entity_name",
                  "calculations": [
                    {
                      "targetField": "days",
                      "operation": "dateDiffDays",
                      "startField": "startDate",
                      "endField": "endDate",
                      "inclusive": true
                    }
                  ],
                  "quotaCheck": {
                    "ownerField": "employeeId",
                    "categoryField": "leaveType",
                    "amountField": "days",
                    "showAvailableHint": true
                  },
                  "fields": [
                    {
                      "name": "fieldName",
                      "label": "Field Label",
                      "type": "text | number | date | email | select | textarea | checkbox",
                      "placeholder": "Helpful placeholder",
                      "readonly": false,
                      "options": [],
                      "validationRules": {
                        "required": true,
                        "minLength": 2,
                        "maxLength": 100
                      }
                    }
                  ],
                  "actions": [
                    { "label": "Submit", "type": "submit", "target": "next_screen_id" }
                  ]
                }
              ],
              "tables": [
                {
                  "id": "table_id",
                  "title": "Table Title",
                  "entity": "entity_name",
                  "filter": {},
                  "columns": [
                    { "key": "fieldName", "label": "Column Label", "type": "text" }
                  ],
                  "actions": [
                    {
                      "label": "View",
                      "type": "view",
                      "rules": {}
                    }
                  ]
                }
              ],
              "actions": [
                { "label": "Action Label", "type": "navigate", "target": "screen_id" }
              ]
            }
          ]
        }

        Rules:
        - Every screen must include "id", "title", "forms" (array), "tables" (array), and "actions" (array).
        - Across the screens, include at least one form with fields (each field having "validationRules") and at least one table with columns.
        - Every navigation "screenId" must match a screen "id".
        - Only include "userContext", "quotaTracking", "seedData", "quotaDisplay", "calculations", "quotaCheck", "filter", and "rules" when the requirements need user roles, quotas/balances, date/number calculations, or approval workflows.
        - When multiple screens view or update the same data (e.g. a dashboard queue, history table, and submission form), give them the same "entity" name and use "filter" (such as {"status": "Pending"}) on queue tables.
        - Every "targetField" referenced in "calculations" MUST also be included inside that form's "fields" array with "readonly": true.
        - Whenever a requirement mentions both Employee Dashboard and Manager Dashboard, create separate screens for them (Employee Dashboard with "quotaDisplay": {"showForActiveUser": true}, and Manager Dashboard with the pending approval table).
        - On the general requests/history table (unfiltered) as well as the Manager Dashboard queue, include "Approve" and "Reject" actions with their "rules" so status guards prevent duplicate approval/rejection.
        - When approval actions must prevent self-approval, prevent duplicate decisions, or deduct a quota/balance on approval, attach "rules" on the Approve/Reject action:
          - Approve: {"requireStatus": "Pending", "preventSelfAction": true, "ownerField": "employeeId", "deductQuota": {"ownerField": "employeeId", "categoryField": "leaveType", "amountField": "days"}}
          - Reject: {"requireStatus": "Pending", "preventSelfAction": true, "ownerField": "employeeId"}
        - When seedData defines users/employees with roles (e.g. Employee and Manager), include at least one Employee and one Manager with non-zero initial allocated/remaining balances matching all quotaTracking categories.
        """;

    private final GroqService groqService;
    private final ObjectMapper objectMapper;

    public ApplicationService(GroqService groqService, ObjectMapper objectMapper) {
        this.groqService = groqService;
        this.objectMapper = objectMapper;
    }

    /**
     * Combines user inputs, requests a JSON blueprint from Groq, and parses/validates it with Jackson.
     */
    public JsonNode generateBlueprint(String businessRequirement, String documentText) {
        String cleanRequirement = businessRequirement == null ? "" : businessRequirement.trim();
        String cleanDocumentText = documentText == null ? "" : documentText.trim();

        if (cleanRequirement.isEmpty() && cleanDocumentText.isEmpty()) {
            throw new IllegalArgumentException(
                "Please provide businessRequirement or extracted documentText."
            );
        }

        String userPrompt = buildUserPrompt(cleanRequirement, cleanDocumentText);
        String rawAiResponse = groqService.sendPrompt(SYSTEM_PROMPT, userPrompt, true);
        String cleanedJson = stripMarkdownCodeFences(rawAiResponse);

        JsonNode blueprint;
        try {
            blueprint = objectMapper.readTree(cleanedJson);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Groq returned invalid JSON that could not be parsed.");
        }

        validateBlueprint(blueprint);
        return blueprint;
    }

    /**
     * Builds the user prompt from whichever inputs were supplied.
     */
    private String buildUserPrompt(String businessRequirement, String documentText) {
        StringBuilder prompt = new StringBuilder("Generate the JSON application blueprint for:\n");

        if (!businessRequirement.isEmpty()) {
            prompt.append("\nBusiness Requirements:\n").append(businessRequirement).append("\n");
        }
        if (!documentText.isEmpty()) {
            prompt.append("\nExtracted Document Text:\n").append(documentText).append("\n");
        }

        return prompt.toString();
    }

    /**
     * Removes accidental ```json ... ``` wrappers if the model includes them.
     */
    private String stripMarkdownCodeFences(String text) {
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline != -1) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
        }
        return trimmed.trim();
    }

    /**
     * Validates that the parsed Jackson JsonNode contains every required blueprint section.
     */
    private void validateBlueprint(JsonNode root) {
        if (root == null || !root.isObject()) {
            throw new IllegalStateException("Generated blueprint must be a JSON object.");
        }

        requireNonEmptyText(root, "appName", "appName");
        requireNonEmptyText(root, "description", "description");

        JsonNode theme = root.get("theme");
        if (theme == null || !theme.isObject() || theme.isEmpty()) {
            throw new IllegalStateException("Generated blueprint is missing a valid 'theme' object.");
        }

        JsonNode navigation = requireNonEmptyArray(root, "navigation", "navigation");
        for (int i = 0; i < navigation.size(); i++) {
            JsonNode navItem = navigation.get(i);
            requireNonEmptyText(navItem, "label", "navigation[" + i + "].label");
            requireNonEmptyText(navItem, "screenId", "navigation[" + i + "].screenId");
        }

        JsonNode screens = requireNonEmptyArray(root, "screens", "screens");
        int totalForms = 0;
        int totalTables = 0;

        for (int i = 0; i < screens.size(); i++) {
            JsonNode screen = screens.get(i);
            String prefix = "screens[" + i + "]";

            requireNonEmptyText(screen, "id", prefix + ".id");
            requireNonEmptyText(screen, "title", prefix + ".title");

            JsonNode forms = getOrInitArray(screen, "forms", prefix + ".forms");
            JsonNode tables = getOrInitArray(screen, "tables", prefix + ".tables");
            getOrInitArray(screen, "actions", prefix + ".actions");

            totalForms += forms.size();
            totalTables += tables.size();

            validateForms(forms, prefix);
            validateTables(tables, prefix);
        }

        if (totalForms == 0) {
            throw new IllegalStateException("Generated blueprint must include at least one form.");
        }
        if (totalTables == 0) {
            throw new IllegalStateException("Generated blueprint must include at least one table.");
        }
    }

    private void validateForms(JsonNode forms, String screenPrefix) {
        for (int j = 0; j < forms.size(); j++) {
            JsonNode form = forms.get(j);
            String formPath = screenPrefix + ".forms[" + j + "]";
            JsonNode fields = requireNonEmptyArray(form, "fields", formPath + ".fields");
            getOrInitArray(form, "actions", formPath + ".actions");

            for (int k = 0; k < fields.size(); k++) {
                JsonNode field = fields.get(k);
                String fieldPath = formPath + ".fields[" + k + "]";
                requireNonEmptyText(field, "name", fieldPath + ".name");
                requireNonEmptyText(field, "label", fieldPath + ".label");
                requireNonEmptyText(field, "type", fieldPath + ".type");

                JsonNode rules = field.get("validationRules");
                if (rules == null && field instanceof ObjectNode objNode) {
                    objNode.set("validationRules", objectMapper.createObjectNode());
                } else if (rules != null && !rules.isObject()) {
                    throw new IllegalStateException(
                        "Generated blueprint is missing object '" + fieldPath + ".validationRules'."
                    );
                }
            }
        }
    }

    private void validateTables(JsonNode tables, String screenPrefix) {
        for (int j = 0; j < tables.size(); j++) {
            JsonNode table = tables.get(j);
            String tablePath = screenPrefix + ".tables[" + j + "]";
            JsonNode columns = requireNonEmptyArray(table, "columns", tablePath + ".columns");
            getOrInitArray(table, "actions", tablePath + ".actions");

            for (int k = 0; k < columns.size(); k++) {
                JsonNode column = columns.get(k);
                String colPath = tablePath + ".columns[" + k + "]";
                requireNonEmptyText(column, "key", colPath + ".key");
                requireNonEmptyText(column, "label", colPath + ".label");
            }
        }
    }

    private JsonNode getOrInitArray(JsonNode parent, String fieldName, String pathLabel) {
        JsonNode node = parent != null ? parent.get(fieldName) : null;
        if (node == null && parent instanceof ObjectNode objNode) {
            ArrayNode empty = objectMapper.createArrayNode();
            objNode.set(fieldName, empty);
            return empty;
        }
        return requireArray(parent, fieldName, pathLabel);
    }

    private void requireNonEmptyText(JsonNode parent, String fieldName, String pathLabel) {
        JsonNode node = parent != null ? parent.get(fieldName) : null;
        if (node == null || !node.isTextual() || node.asText().trim().isEmpty()) {
            throw new IllegalStateException(
                "Generated blueprint is missing required field '" + pathLabel + "'."
            );
        }
    }

    private JsonNode requireArray(JsonNode parent, String fieldName, String pathLabel) {
        JsonNode node = parent != null ? parent.get(fieldName) : null;
        if (node == null || !node.isArray()) {
            throw new IllegalStateException(
                "Generated blueprint is missing required array '" + pathLabel + "'."
            );
        }
        return node;
    }

    private JsonNode requireNonEmptyArray(JsonNode parent, String fieldName, String pathLabel) {
        JsonNode array = requireArray(parent, fieldName, pathLabel);
        if (array.isEmpty()) {
            throw new IllegalStateException(
                "Generated blueprint array '" + pathLabel + "' must not be empty."
            );
        }
        return array;
    }
}

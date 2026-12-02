package com.interview.appgenerator.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.interview.appgenerator.service.ApplicationService;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;

/**
 * REST controller that generates structured application blueprints using Groq.
 */
@RestController
@RequestMapping("/api/applications")
@CrossOrigin(origins = "*")
public class ApplicationController {

    private final ApplicationService applicationService;

    public ApplicationController(ApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    /**
     * Accepts businessRequirement and extracted documentText, and returns a validated
     * JSON application blueprint.
     * Endpoint: POST http://localhost:8080/api/applications/generate
     */
    @PostMapping("/generate")
    public ResponseEntity<?> generateApplication(
            @RequestBody(required = false) Map<String, String> requestBody) {
        String businessRequirement = requestBody != null ? requestBody.get("businessRequirement") : null;
        String documentText = requestBody != null ? requestBody.get("documentText") : null;

        try {
            JsonNode blueprint = applicationService.generateBlueprint(businessRequirement, documentText);
            return ResponseEntity.ok(blueprint);
        } catch (IllegalArgumentException ex) {
            // Missing both businessRequirement and documentText
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (IllegalStateException ex) {
            // Missing env config, invalid JSON from AI, or missing required blueprint fields
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                .body(Map.of("error", ex.getMessage()));
        } catch (RestClientException ex) {
            return AiController.handleGroqError(ex);
        }
    }
}

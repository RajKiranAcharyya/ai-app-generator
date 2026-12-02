package com.interview.appgenerator.controller;

import com.interview.appgenerator.service.GroqService;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * REST controller for testing the Groq AI integration.
 */
@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "*")
public class AiController {

    private final GroqService groqService;

    public AiController(GroqService groqService) {
        this.groqService = groqService;
    }

    /**
     * Accepts a JSON body like {"message": "Hello"} and returns the Groq AI response.
     * Endpoint: POST http://localhost:8080/api/ai/test
     */
    @PostMapping("/test")
    public ResponseEntity<Map<String, String>> testGroqChat(
            @RequestBody(required = false) Map<String, String> requestBody) {
        String message = requestBody != null ? requestBody.get("message") : null;

        try {
            String reply = groqService.sendMessage(message);

            Map<String, String> response = new LinkedHashMap<>();
            response.put("model", groqService.getModel());
            response.put("reply", reply);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", ex.getMessage()));
        } catch (RestClientException ex) {
            return handleGroqError(ex);
        }
    }

    /**
     * Shared helper that converts Groq client/HTTP exceptions into safe HTTP responses
     * without leaking API keys or internal details.
     */
    static ResponseEntity<Map<String, String>> handleGroqError(RestClientException ex) {
        if (ex instanceof RestClientResponseException responseEx) {
            int statusCode = responseEx.getStatusCode().value();

            if (statusCode == 401 || statusCode == 403) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid Groq API credentials. Check GROQ_API_KEY."));
            }
            if (statusCode == 429) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "Groq API rate limit exceeded. Please try again later."));
            }

            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                .body(Map.of("error", "Groq API request failed with HTTP status " + statusCode + "."));
        }

        return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
            .body(Map.of("error", "Could not connect to Groq API. Please try again later."));
    }
}

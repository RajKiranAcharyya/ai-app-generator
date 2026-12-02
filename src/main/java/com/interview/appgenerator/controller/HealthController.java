package com.interview.appgenerator.controller;

import java.util.Map;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Simple REST controller to verify that the backend server is running.
 */
@RestController
@CrossOrigin(origins = "*") // Allows the standalone frontend to call this API
public class HealthController {

    /**
     * Health check endpoint.
     * Example: GET http://localhost:8080/api/health
     */
    @GetMapping("/api/health")
    public Map<String, String> checkHealth() {
        return Map.of(
            "status", "UP",
            "message", "Backend is running"
        );
    }
}

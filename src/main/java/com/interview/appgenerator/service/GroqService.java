package com.interview.appgenerator.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/**
 * Service that sends chat completion requests to the Groq API using Spring RestClient.
 */
@Service
public class GroqService {

    private static final String GROQ_CHAT_COMPLETIONS_URL =
        "https://api.groq.com/openai/v1/chat/completions";

    private final RestClient restClient;
    private final String apiKey;
    private final String model;

    public GroqService(
            RestClient.Builder restClientBuilder,
            @Value("${groq.api.key:}") String apiKey,
            @Value("${groq.model:}") String model) {
        this.restClient = restClientBuilder.baseUrl(GROQ_CHAT_COMPLETIONS_URL).build();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = model == null ? "" : model.trim();
    }

    /**
     * Sends a single user message to Groq Chat Completions API and returns the reply text.
     */
    public String sendMessage(String userMessage) {
        return sendPrompt(null, userMessage, false);
    }

    /**
     * Sends an optional system prompt and user prompt to Groq.
     * When jsonMode is true, requests a valid JSON object response from Groq.
     */
    public String sendPrompt(String systemPrompt, String userPrompt, boolean jsonMode) {
        if (userPrompt == null || userPrompt.isBlank()) {
            throw new IllegalArgumentException("Message must not be empty.");
        }
        if (apiKey.isEmpty()) {
            throw new IllegalStateException("GROQ_API_KEY environment variable is not set.");
        }
        if (model.isEmpty()) {
            throw new IllegalStateException("GROQ_MODEL environment variable is not set.");
        }

        List<Map<String, String>> messages = new ArrayList<>();
        if (systemPrompt != null && !systemPrompt.isBlank()) {
            messages.add(Map.of("role", "system", "content", systemPrompt.trim()));
        }
        messages.add(Map.of("role", "user", "content", userPrompt.trim()));

        // Build OpenAI-compatible Chat Completions payload
        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("model", model);
        requestBody.put("messages", messages);

        if (jsonMode) {
            requestBody.put("response_format", Map.of("type", "json_object"));
            requestBody.put("temperature", 0.2);
        }

        Map<?, ?> responseBody = restClient.post()
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey)
            .contentType(MediaType.APPLICATION_JSON)
            .body(requestBody)
            .retrieve()
            .body(Map.class);

        return extractReplyText(responseBody);
    }

    /**
     * Returns the configured Groq model ID (safe to expose; never exposes the API key).
     */
    public String getModel() {
        return model;
    }

    /**
     * Extracts choices[0].message.content from the Groq JSON response.
     */
    private String extractReplyText(Map<?, ?> responseBody) {
        if (responseBody == null
                || !(responseBody.get("choices") instanceof List<?> choices)
                || choices.isEmpty()) {
            throw new IllegalStateException("Groq API returned an empty response.");
        }

        Object firstChoice = choices.get(0);
        if (!(firstChoice instanceof Map<?, ?> choiceMap)
                || !(choiceMap.get("message") instanceof Map<?, ?> messageMap)
                || !(messageMap.get("content") instanceof String content)) {
            throw new IllegalStateException("Unexpected response format from Groq API.");
        }

        return content.trim();
    }
}

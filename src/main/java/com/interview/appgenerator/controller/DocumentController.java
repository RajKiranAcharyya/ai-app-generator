package com.interview.appgenerator.controller;

import com.interview.appgenerator.service.DocumentService;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST controller for uploading PDF and DOCX files and returning extracted text.
 */
@RestController
@RequestMapping("/api/documents")
@CrossOrigin(origins = "*") // Allows the standalone frontend to call this endpoint
public class DocumentController {

    private final DocumentService documentService;

    public DocumentController(DocumentService documentService) {
        this.documentService = documentService;
    }

    /**
     * Accepts multiple PDF/DOCX files via multipart/form-data and returns extracted text.
     * Endpoint: POST http://localhost:8080/api/documents/extract
     */
    @PostMapping("/extract")
    public ResponseEntity<Map<String, Object>> extractDocuments(
            @RequestParam(value = "files", required = false) MultipartFile[] files) {
        try {
            List<Map<String, String>> extractedFiles = documentService.extractTextFromFiles(files);

            // Combine all extracted text into one readable block for convenience
            String combinedText = extractedFiles.stream()
                .map(doc -> "--- " + doc.get("fileName") + " (" + doc.get("fileType") + ") ---\n"
                    + doc.get("extractedText"))
                .collect(Collectors.joining("\n\n"));

            Map<String, Object> responseBody = new LinkedHashMap<>();
            responseBody.put("files", extractedFiles);
            responseBody.put("combinedText", combinedText);

            return ResponseEntity.ok(responseBody);
        } catch (IllegalArgumentException ex) {
            // Validation errors such as unsupported format or empty file
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (IOException ex) {
            // File parsing errors (return safe message without exposing internal stack traces)
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(Map.of("error", ex.getMessage()));
        }
    }
}

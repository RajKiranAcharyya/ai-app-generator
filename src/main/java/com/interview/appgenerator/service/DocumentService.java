package com.interview.appgenerator.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Service responsible for validating uploaded documents and extracting text
 * from PDF (Apache PDFBox) and DOCX (Apache POI) files.
 */
@Service
public class DocumentService {

    /**
     * Extracts text from one or more uploaded PDF/DOCX files.
     */
    public List<Map<String, String>> extractTextFromFiles(MultipartFile[] files) throws IOException {
        if (files == null || files.length == 0) {
            throw new IllegalArgumentException("Please select at least one PDF or DOCX file.");
        }

        List<Map<String, String>> extractedDocuments = new ArrayList<>();

        for (MultipartFile file : files) {
            extractedDocuments.add(extractTextFromSingleFile(file));
        }

        return extractedDocuments;
    }

    /**
     * Validates a single file and delegates extraction based on file extension.
     */
    private Map<String, String> extractTextFromSingleFile(MultipartFile file) throws IOException {
        String safeFileName = getSafeFileName(file.getOriginalFilename());

        if (file.isEmpty()) {
            throw new IllegalArgumentException("File '" + safeFileName + "' is empty.");
        }

        String lowerCaseName = safeFileName.toLowerCase(Locale.ROOT);
        String fileType;
        String extractedText;

        if (lowerCaseName.endsWith(".pdf")) {
            fileType = "PDF";
            extractedText = extractPdfText(file, safeFileName);
        } else if (lowerCaseName.endsWith(".docx")) {
            fileType = "DOCX";
            extractedText = extractDocxText(file, safeFileName);
        } else {
            throw new IllegalArgumentException(
                "Unsupported file format for '" + safeFileName + "'. Only PDF and DOCX files are allowed."
            );
        }

        if (extractedText.isBlank()) {
            throw new IllegalArgumentException(
                "No readable text was found in '" + safeFileName + "'. The file may be empty or scanned."
            );
        }

        Map<String, String> result = new LinkedHashMap<>();
        result.put("fileName", safeFileName);
        result.put("fileType", fileType);
        result.put("extractedText", extractedText);
        return result;
    }

    /**
     * Uses Apache PDFBox to load a PDF and strip its text content.
     */
    private String extractPdfText(MultipartFile file, String fileName) throws IOException {
        try (PDDocument pdfDocument = Loader.loadPDF(file.getBytes())) {
            PDFTextStripper textStripper = new PDFTextStripper();
            return textStripper.getText(pdfDocument).trim();
        } catch (IOException ex) {
            throw new IOException(
                "Could not read PDF file '" + fileName + "'. Please make sure it is a valid, unencrypted PDF.",
                ex
            );
        }
    }

    /**
     * Uses Apache POI (XWPF) to read paragraphs and tables from a DOCX file.
     */
    private String extractDocxText(MultipartFile file, String fileName) throws IOException {
        try (InputStream inputStream = file.getInputStream();
             XWPFDocument docxDocument = new XWPFDocument(inputStream);
             XWPFWordExtractor wordExtractor = new XWPFWordExtractor(docxDocument)) {
            return wordExtractor.getText().trim();
        } catch (Exception ex) {
            // Catch runtime exceptions from malformed OOXML archives as well as IO errors
            throw new IOException(
                "Could not read DOCX file '" + fileName + "'. Please make sure it is a valid DOCX document.",
                ex
            );
        }
    }

    /**
     * Strips any directory path from the client-supplied filename.
     */
    private String getSafeFileName(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            return "unknown-file";
        }
        return Paths.get(originalFilename).getFileName().toString();
    }
}

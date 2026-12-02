# AI Application Generator

A full-stack **AI Application Generator** built with **Java 21**, **Spring Boot**, **Groq API**, and **Vanilla HTML/CSS/JavaScript**.  
Users can enter business requirements, upload **PDF** and **DOCX** specification documents, generate a structured JSON application blueprint using AI, and interact with a dynamically rendered application supporting **Add, Edit, Delete, Approve/Reject**, form validation, and `localStorage` persistence.

---

## Features

- **Landing Page & Requirements Input**: Clean UI with a business requirements textarea and multi-file upload.
- **PDF & DOCX Text Extraction**: Extracts text from uploaded `.pdf` (Apache PDFBox) and `.docx` (Apache POI) documents and displays it on the page.
- **Groq AI Blueprint Generation**: Sends requirements and extracted document text to the Groq Chat Completions API (`RestClient`), parses and validates the returned JSON blueprint with Jackson (`ObjectMapper`).
- **Dynamic UI Renderer**: Safely renders the generated application using pure DOM APIs (`document.createElement`, `textContent`)—including app name, theme colors, sidebar navigation, dashboard, forms, tables, and action buttons.
- **Interactive CRUD & Persistence**:
  - **Add, Edit, Delete** table records.
  - **Required-field validation** on dynamic forms.
  - **Configured row actions** such as `Approve`, `Reject`, and `View`.
  - **`localStorage` persistence** across page refreshes, with data isolated per generated application and screen/table.
  - **Live Dashboard counts** updating automatically when records change.

---

## Tech Stack

- **Backend**: Java 21, Spring Boot 3.4.3 (`spring-boot-starter-web`), Spring `RestClient`, Jackson
- **Document Processing**: Apache PDFBox 3.0.3, Apache POI (`poi-ooxml`) 5.3.0
- **AI Provider**: Groq Chat Completions API
- **Frontend**: HTML5, CSS3, Vanilla JavaScript (Fetch API, `FormData`, DOM APIs, `localStorage`)
- **Build Tool**: Apache Maven

---

## Project Structure

```text
INT_Prototype/
├── src/
│   ├── main/
│   │   ├── java/com/interview/appgenerator/
│   │   │   ├── AppGeneratorApplication.java      # Spring Boot entry point
│   │   │   ├── config/
│   │   │   │   └── WebConfig.java                # CORS configuration
│   │   │   ├── controller/
│   │   │   │   ├── HealthController.java         # GET /api/health
│   │   │   │   ├── DocumentController.java       # POST /api/documents/extract
│   │   │   │   ├── AiController.java             # POST /api/ai/test
│   │   │   │   └── ApplicationController.java    # POST /api/applications/generate
│   │   │   └── service/
│   │   │       ├── DocumentService.java          # PDFBox & Apache POI extraction
│   │   │       ├── GroqService.java              # Groq API client via RestClient
│   │   │       └── ApplicationService.java       # Prompting & Jackson validation
│   │   └── resources/
│   │       ├── application.properties            # Gitignored local configuration
│   │       └── static/
│   │           ├── index.html                    # Landing page & workspace UI
│   │           ├── style.css                     # Styling & dynamic app shell styles
│   │           └── app.js                        # Upload, API calls, renderer & CRUD
│   └── test/
│       └── java/com/interview/appgenerator/
│           └── AppGeneratorApplicationTests.java # Spring Boot context test
├── sample-docs/
│   ├── employee-leave-requirements.pdf           # Sample PDF for testing
│   └── leave-approval-rules.docx                 # Sample DOCX for testing
├── .gitignore
├── pom.xml
└── README.md
```

---

## Setup & Running Locally

### Prerequisites
- **Java 21**
- **Apache Maven 3.9+**
- A **Groq API Key**

### 1. Configure Groq Credentials
`src/main/resources/application.properties` is gitignored so secrets are never committed.  
Create `src/main/resources/application.properties` (or set environment variables):

```properties
server.port=8080
spring.application.name=ai-app-generator
spring.servlet.multipart.max-file-size=10MB
spring.servlet.multipart.max-request-size=25MB

groq.api.key=${GROQ_API_KEY:}
groq.model=${GROQ_MODEL:openai/gpt-oss-120b}
```

Or set environment variables in PowerShell before starting:
```powershell
$env:GROQ_API_KEY="your_groq_api_key"
$env:GROQ_MODEL="openai/gpt-oss-120b"
```

### 2. Run the Application
```powershell
cd C:\Users\rajki\Desktop\INT_Prototype
mvn spring-boot:run
```

Open **`http://localhost:8080/`** in your browser.

### 3. Run Tests
```powershell
mvn clean test
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Checks whether the backend is running. |
| `POST` | `/api/documents/extract` | Accepts `multipart/form-data` (`files`) for `.pdf` and `.docx` and returns extracted text. |
| `POST` | `/api/ai/test` | Accepts `{"message": "..."}` and returns a test response from Groq. |
| `POST` | `/api/applications/generate` | Accepts `{"businessRequirement": "...", "documentText": "..."}` and returns a validated JSON application blueprint. |

---

## Quick Demo

1. **File Upload Demo**: Upload `sample-docs/employee-leave-requirements.pdf` and `sample-docs/leave-approval-rules.docx` in the UI to test multi-file PDF/DOCX extraction.
2. **Generate & Interact**: Click **Generate Application**, then test:
   - Required-field validation by submitting an empty form.
   - **Add**, **Edit**, **Delete**, **Approve**, and **Reject** on table records.
   - Refreshing the browser page to verify `localStorage` persistence and live Dashboard counts.

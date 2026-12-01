# Build a Greenhouse ATS Playwright POC

I already have **one Greenhouse job stored in a JSON file**. I want to build a small Proof of Concept to test whether we can automatically apply to that Greenhouse job using **Playwright + AI**.

Do NOT build a scraper, job matcher, database, job search system, or support for any ATS other than Greenhouse.

## Goal

The system should:

1. Read the Greenhouse job from my existing JSON file.
2. Get the job's application URL from the JSON.
3. Open that URL using Playwright.
4. Detect and understand the Greenhouse application form.
5. Detect all available form fields.
6. Map those fields to candidate information.
7. Fill the fields automatically.
8. Upload the candidate's resume.
9. Handle dropdowns, radio buttons, checkboxes, text inputs, textareas, and file uploads.
10. Use AI to understand custom application questions.
11. Never invent candidate information.
12. Detect missing information.
13. Validate the completed form.
14. Take screenshots and generate a result report.
15. By default, STOP before clicking the final Submit button.

## Input

Use my existing job JSON file.

The JSON will contain information similar to:

```json
{
  "title": "Frontend Engineer",
  "company": "Example Company",
  "location": "Remote",
  "description": "Job description...",
  "application_url": "https://boards.greenhouse.io/example/jobs/123456"
}
```

Do not assume the exact JSON structure. First inspect the existing JSON file and adapt the code to its actual structure.

Also create a separate `candidate.json` containing the candidate information.

Example:

```json
{
  "firstName": "Aman",
  "lastName": "Gupta",
  "email": "example@email.com",
  "phone": "+91XXXXXXXXXX",
  "location": "Delhi, India",
  "linkedin": "https://linkedin.com/in/example",
  "portfolio": "https://example.com",
  "github": "https://github.com/example",
  "resumePath": "./resume.pdf"
}
```

For this POC, the candidate information can be hardcoded in `candidate.json`. Do not hardcode it inside the Playwright automation logic.

## Playwright

Use Playwright with Chromium.

Run the browser in **headed mode by default** so I can watch what the automation is doing.

```text
headless: false
```

The automation should open the actual Greenhouse application URL from the job JSON.

## Greenhouse Only

This POC is strictly for **Greenhouse ATS**.

Do not implement:

* LinkedIn
* Lever
* Workday
* Ashby
* Indeed
* Any other ATS
* Job scraping
* Job searching
* Job matching

If the supplied URL does not appear to be a Greenhouse application page, stop and report:

```text
unsupported_page
```

## Form Detection

Do not rely on one fixed set of CSS selectors.

Inspect the Greenhouse page and discover the form dynamically.

For each field, determine:

* Label
* Input type
* Name
* ID
* Required/optional
* Available options
* Associated element
* Whether it has already been filled

Prefer semantic information such as labels, accessible names, input types, and associated elements instead of brittle selectors or screen coordinates.

## Candidate Mapping

Automatically map Greenhouse fields to the candidate JSON.

For example:

```text
First Name → candidate.firstName
Last Name → candidate.lastName
Email → candidate.email
Phone → candidate.phone
LinkedIn → candidate.linkedin
Website → candidate.portfolio
Resume → candidate.resumePath
```

The mapping should handle variations in field labels.

For example:

```text
First Name
First name
Given Name
Given name
```

should all be recognized as the same conceptual field where appropriate.

Do not depend exclusively on exact label matching.

## Custom Questions

Greenhouse may contain questions that are not standard fields.

Use AI to understand these questions.

For example:

```text
"Why do you want to work here?"
```

The AI can generate a concise answer using:

* Job title
* Job description
* Candidate information

But the AI must NEVER fabricate information.

Do not invent:

* Experience
* Education
* Companies worked for
* Certifications
* Skills
* Salary
* Work authorization
* Sponsorship status
* Legal information
* Any other personal facts

If the answer cannot be determined from the provided information, mark the question as:

```text
needs_review
```

and do not submit the application.

## Resume

Use:

```text
candidate.resumePath
```

to locate the resume.

Before uploading:

1. Verify the file exists.
2. Detect the Greenhouse file input.
3. Upload the resume.
4. Verify that the upload succeeded.

If the resume does not exist, return:

```text
resume_missing
```

## Validation

After filling the form:

1. Check all required fields.
2. Check for visible validation errors.
3. Check that the resume was uploaded.
4. Check that fields contain the expected values.
5. Detect unanswered custom questions.
6. Detect missing candidate information.

If anything important is missing, do not submit.

Return:

```text
needs_review
```

## Dry Run

The default mode MUST be dry-run.

```text
DRY_RUN=true
```

In dry-run mode:

```text
Open Greenhouse
↓
Detect form
↓
Discover fields
↓
Map candidate data
↓
Fill fields
↓
Upload resume
↓
Answer safe questions
↓
Validate
↓
Take screenshot
↓
STOP
```

**Never click the final Submit button in dry-run mode.**

## Submit Mode

Add an explicit option:

```text
DRY_RUN=false
```

Only when this is explicitly enabled should the system be allowed to click the final Greenhouse Submit button.

Before submitting, verify:

* All required fields are completed.
* No unresolved questions exist.
* No validation errors exist.
* Resume is uploaded.
* Candidate information is known and valid.

Then:

```text
Click Submit
↓
Wait for response
↓
Detect success/failure
↓
Take screenshot
↓
Generate report
```

## Screenshots

Save screenshots during the run:

```text
artifacts/
  initial.png
  form-detected.png
  form-filled.png
  validation.png
  final.png
```

## Result

Generate a JSON result after every run.

Example:

```json
{
  "status": "ready_for_review",
  "jobUrl": "...",
  "fieldsDetected": 15,
  "fieldsFilled": 14,
  "missingFields": [],
  "unresolvedQuestions": [],
  "resumeUploaded": true,
  "validationErrors": [],
  "submitted": false
}
```

Possible statuses:

```text
success
ready_for_review
needs_review
navigation_failed
unsupported_page
form_detection_failed
resume_missing
resume_upload_failed
validation_failed
submission_failed
unknown_error
```

## Project Requirements

First inspect my existing project.

Do not unnecessarily rewrite the project.

Use the existing framework and package manager if possible.

Create only the files necessary for this POC.

A simple structure is enough:

```text
src/
  browser/
  greenhouse/
  ai/
  candidate/
  validation/
  reporting/

job.json
candidate.json
resume.pdf

artifacts/

package.json
playwright.config.ts
README.md
```

## Running the POC

Create a simple command such as:

```bash
npm run apply
```

It should:

1. Read `job.json`.
2. Extract the Greenhouse application URL.
3. Read `candidate.json`.
4. Start Playwright.
5. Open the Greenhouse application.
6. Automatically fill the form.
7. Upload the resume.
8. Handle supported questions.
9. Validate everything.
10. Save screenshots.
11. Generate the result JSON.
12. Stop before submission unless submit mode is explicitly enabled.

## Important

This is a **POC**, so prioritize making one complete Greenhouse application flow work reliably rather than building a large architecture.

The main thing I want to prove is:

```text
Existing Greenhouse Job JSON
        ↓
Greenhouse Application URL
        ↓
Playwright
        ↓
Detect Form
        ↓
Understand Fields
        ↓
Candidate JSON
        ↓
Fill Application
        ↓
Upload Resume
        ↓
Understand Custom Questions
        ↓
Validate
        ↓
Generate Result
```

Start by inspecting the existing JSON file and repository, then implement the POC and test it against that single Greenhouse job.

Do not implement scraping, job matching, other ATS platforms, or unrelated features.

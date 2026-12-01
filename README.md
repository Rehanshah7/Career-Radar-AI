# CareerRadar AI

**AI-powered Job Discovery & Recruitment Intelligence Platform**

CareerRadar AI is a database-free job discovery and application management application built with Next.js. It helps developers discover companies, identify relevant job openings, analyze resume compatibility, find publicly available recruiter contacts, and manage their job applications.

## Overview

The application combines AI-powered analysis with web search to simplify the job search process.

It supports:
- Company discovery based on industry, location, and employee count.
- Job vacancy discovery and verification.
- Resume parsing and job compatibility analysis.
- Public recruiter and HR contact discovery.
- Personalized recruiter outreach and email generation.
- Job application tracking.
- Excel report exports.

## Core Features

### 1. Dashboard
- Overview of discovered companies and vacancies.
- Verified vacancy statistics.
- Public recruiter contact statistics.
- Resume match statistics.
- Application tracking metrics.

### 2. Job & Company Discovery
- Search by job title, description, skills, and experience.
- Filter companies by industry and employee size.
- Search across multiple cities and locations.
- Filter by employment type, seniority, and work mode.
- Support live web search and manual URL import.

### 3. Search Results & Company Intelligence
- Company information and career page links.
- Job listings and application URLs.
- Vacancy status and verification information.
- Resume match scores.
- Search history and filtering.
- Excel export.

### 4. Recruiter & HR Contacts
- Store publicly available recruiter details.
- Record published HR email addresses.
- Maintain source URLs and verification information.
- Export contact information.

### 5. Resume Manager
- Upload PDF, DOCX, and TXT resumes.
- Extract resume information locally in the browser.
- Manage multiple resume versions.
- Extract skills and professional experience.
- Support optional AI-powered resume matching with explicit consent.

### 6. Outreach & Email Generator
- Generate personalized job application emails.
- Create recruiter outreach messages.
- Generate LinkedIn messages and follow-ups.
- Edit, copy, and save generated drafts.
- Open email drafts using the user's email client.

Emails are never sent automatically.

### 7. Application Tracker
- Track job applications and their statuses.
- Store company and job information.
- Record application and follow-up dates.
- Associate resumes and email templates.
- Maintain application notes.

### 8. Settings & AI Providers
- Configure Google Gemini.
- Configure Anthropic Claude.
- Configure OpenAI.
- **Strict Single-Provider Mode (ON by default):** Ensures only one selected AI provider is called per task, preventing extra credit usage.
- **Per-Task Provider Assignment:** Optionally assign a different single provider to individual tasks (Search Structuring, Company Analysis, Job Extraction, Resume Matching, Email Drafting).
- Select a primary AI provider and optional fallback provider.
- Select preferred AI models.
- Test API connections and refresh key status.

## Technology Stack

| Category | Technology |
|---|---|
| Framework | Next.js |
| Frontend | React |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui |
| AI Providers | Gemini, Claude, OpenAI |
| Web Search | Tavily |
| Data Validation | Zod |
| Local Persistence | Browser localStorage |
| Export | ExcelJS |

## Architecture

CareerRadar AI follows a database-free architecture.

- **Frontend:** Next.js application with React components.
- **API Layer:** Next.js Route Handlers for server-side API communication.
- **AI Integration:** Configurable AI provider integration.
- **Web Search:** External search API for discovering public information.
- **Persistence:** Browser localStorage for searches, resumes, contacts, templates, and application records.
- **Export:** Client-side Excel file generation.

No separate backend server, database, ORM, or authentication system is required.

## Environment Configuration

Create a `.env.local` file in the project root.

```env
# AI Providers
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
OPENAI_API_KEY=

# Web Search
TAVILY_API_KEY=
```

Add the relevant API keys to their corresponding variables.

API keys must remain server-side and must never be exposed through `NEXT_PUBLIC_` environment variables or stored in browser localStorage.

Only one configured AI provider is required to perform AI-powered analysis. Tavily is used for live web discovery.

## Installation & Setup

### 1. Clone the repository

```bash
git clone <repository-url>
cd career-radar-ai
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create `.env.local` and configure the required API keys.

### 4. Start the development server

```bash
npm run dev
```

### 5. Open the application

```text
http://localhost:3000
```

## Job Search Workflow

1. Configure and test API connections.
2. Upload a resume.
3. Enter job requirements and target locations.
4. Discover relevant companies and job vacancies.
5. Review company information and original job sources.
6. Analyze resume compatibility.
7. Discover publicly listed recruiter contacts.
8. Generate personalized outreach messages.
9. Track job applications and follow-ups.
10. Export research into Excel.

## Data Privacy & Security

- No application database is required.
- User records are maintained in browser localStorage.
- API keys are accessed through server-side environment variables.
- Resume parsing takes place locally in the browser.
- Resume text is shared with an external AI provider only after explicit user consent.
- Recruiter emails must be publicly available and supported by source information.
- Vacancy verification should prioritize official company career pages.

**Storage limitation:** Browser data may be lost if site storage is cleared. Regularly export important records and keep backups.

## Important Notes

- AI-generated company and vacancy information must be independently verified.
- A discovered vacancy is not automatically a confirmed active vacancy.
- Public search results do not guarantee exhaustive coverage of job portals.
- Automated access to restricted job platforms must not bypass their access controls.
- API usage may incur charges depending on provider, model, and available free-tier allowances.

---

**CareerRadar AI**  
*Discover Opportunities. Analyze Companies. Build Your Career.*
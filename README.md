# SDE Prep Tracker

A modern, Notion/Linear-inspired personal preparation management web application built with **React.js + Vite**, transforming `SDE_Interview_Master_Syllabus_and_Progress_Tracker.xlsx` into an interactive workspace with local **IndexedDB** persistence.

## Features

- **Complete Syllabus Seed**: Preserves all **29 subjects**, **1,988 topic-description records**, **12-week plan**, and **Settings** definitions (including original Topic IDs, module hierarchy, priorities, and L0–L5 assessment meanings).
- **Dashboard**: Summary metrics (subjects, topics, assessed, interview-ready, pending incl. unassessed, revisions due today/overdue), overall & critical readiness progress, today's due/overdue revision queue, current week focus tasks, and a sortable 3-column subject card grid.
- **Subject Management (`All Subjects`)**: Add, rename, edit, reorder, archive, and delete subjects. New subjects automatically appear on the Dashboard.
- **Individual Subject View**:
  - **Checklist View (Default)**: Responsive 3-column module cards with expand/collapse, readiness checkboxes (clicking an incomplete checkbox opens assessment controls rather than falsely marking a topic ready), compact learning-level indicators, and quick topic additions.
  - **Table View (Advanced)**: Spreadsheet-style table with sorting, filtering, inline editing, configurable column visibility, bulk updates, and pagination.
  - **30-Day Consistency Tracker**: Independent 10×3 (Days 1–30) calendar-backed consistency grid at the bottom of every subject page.
- **Topic Details Drawer**: Right-side slide-over editor for assessment levels, theory/practical/interview status, study/revision dates, confidence, planned week, multiline/Markdown-friendly personal notes, quick actions (`Mark Theory/Practical/Interview Done`, `Record Study Today`, `Record Revision Today`), duplicate, move, and delete with undo support.
- **Automatic Spaced Revision Scheduling**: Implements all 8 workbook revision states (`Overdue`, `Due today`, `Due within 7 days`, `Scheduled`, `Unassessed`, `No study date`, `Missing first study`, `Check dates`), date validation, and a dedicated **Revision Queue** page.
- **12-Week Preparation Planner**: Expandable weekly cards tracking assigned topics, ready/pending counts, start/end dates from Settings, target/actual hours, DSA/SQL counts, mock interviews, and weekly notes.
- **Consistency Tracker Page**: Last-30-days activity chart, current/longest streaks, and clickable subject-by-30-day matrix.
- **IndexedDB Persistence + Excel & JSON I/O**: Auto-saves all changes locally via Dexie.js, supports Excel import with preview & duplicate ID conflict handling, updated `.xlsx` export, and full JSON backup/restore.

## Tech Stack

- **React 18** + **Vite** + **React Router**
- **Tailwind CSS** + **Lucide React**
- **Zustand** (state management + undo history)
- **Dexie.js** (IndexedDB persistence behind `src/db/storage.js` storage abstraction)
- **SheetJS (`xlsx`)** (Excel `.xlsx` import/export)
- **date-fns** (date math & formatting)
- **Recharts** (daily consistency chart)
- **Vitest** + **React Testing Library**

## Installation & Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start development server
npm run dev

# 3. Run automated test suite
npm test

# 4. Build production bundle
npm run build
```

### Study Workspace — Focus Mode

Open **Focus Mode** from Today’s Study or a subject card. Files, notebooks, annotations, open tabs, and PDF page positions are saved in the current browser. The tracker’s existing Excel and JSON exports do not include workspace files. Save Google Drive items through **Add link** and open them using your existing Drive access. PDF, common image formats, DOCX text, and plain text have built-in previews. Other uploaded documents can be downloaded and opened in their own apps.

**Workspace Settings** at the bottom of File Explorer has the focus duration, workspace theme, and device folder. In desktop Chrome or Edge, **Choose folder** can connect a directory on your device. Focus Mode copies existing and future uploads under an **SDE Prep Workspace** subfolder, using the subjects and folders in File Explorer. Previous device copies stay in place when you rename, move, or delete a resource in the browser. Use **Grant access** if the browser asks you to reconnect, and **Copy files** to retry missing copies. Notebooks, PDF annotations, and links stay in the browser.

The workspace opens without an API key. To enable its AI Study Assistant, add a server-side key to `.env.local` in the project root and restart the local Vite server.

```dotenv
OPENAI_API_KEY=your_openai_api_key
# Optional, choose a Responses API model that supports PDF and image input.
# OPENAI_STUDY_MODEL=gpt-5-mini
```

Keep the key out of `VITE_` variables and source control. The endpoint is available on localhost through `npm run dev` or `npm run preview`. Questions and the study material you include are sent to OpenAI. **Open ChatGPT** opens your ChatGPT account in a separate tab.

## Project Structure

- `src/data/seedWorkbook.json` — Extracted baseline syllabus from `SDE_Interview_Master_Syllabus_and_Progress_Tracker.xlsx`
- `src/domain/constants.js` — Learning levels, statuses, priority rules, and badge styles
- `src/domain/calculations.js` — Excel-equivalent readiness, revision scheduling, dashboard, and weekly plan calculations
- `src/domain/filters.js` — Search and multi-field topic filtering logic
- `src/db/storage.js` — IndexedDB persistence adapter via Dexie.js
- `src/store/usePrepStore.js` — Zustand state store with CRUD, bulk operations, and undo stack
- `src/store/useDerivedData.js` — Memoized derived state selectors
- `src/utils/excelIO.js` — Excel parsing, import preview/conflict resolution, `.xlsx` export, and JSON backup/restore
- `src/pages/` — `DashboardPage`, `SubjectsPage`, `SubjectDetailPage`, `RevisionQueuePage`, `WeeklyPlannerPage`, `TodaysStudyPage`, `ConsistencyTrackerPage`, `AnalyticsPage`, `SettingsPage`
- `src/components/` — `Sidebar`, `Topbar` with inline topic search, `DailyGoalsDialog` for Today's Study, `SubjectCard`, `ModuleCard`, `TopicTable`, `TopicDetailsDrawer`, `AddTopicModal`, `ConsistencyGrid`, `ImportExportDialog`, `LearningLevelSelector`, `ProgressBar`

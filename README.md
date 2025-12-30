# Standard Linguist

Standard Linguist is a specialized bilingual analysis tool for technical standards. Leveraging Google's **Gemini 3 Pro** model, it analyzes English original standards alongside their Chinese translations to extract glossaries, assess translation quality, and analyze linguistic style.

## Key Features

### 📄 Document Handling
- **Bilingual PDF Support**: Accepts multiple PDF files for both the source (English) and target (Chinese) languages.
- **Drag & Drop Interface**: Intuitive file upload area with drag-and-drop capabilities.
- **Project Persistence**: 
  - **Save & Resume**: Download your work as a JSON file (timestamped for versioning) and reload it later to continue your analysis.
  - **Secure**: All processing happens via API; project files are stored locally on your device.
- **Smart File Validation**: Client-side validation ensures file sizes remain within optimized limits.

### 🧠 AI-Powered Analysis (Dual-Pass Pipeline)
- **Step 1: Alignment & Extraction**: The AI reads the full documents to understand the global tone and scope. It then performs a strict extraction of terms and their *exact* found translations, prioritizing "Terms and Definitions" sections.
- **Step 2: Smart Critique**: A dedicated "Editor" pass reviews the extracted glossary against the identified tone. It provides suggestions *only* when the existing translation is awkward, incorrect, or a "false friend".
- **Tone & Style Analysis**: Evaluates the English standard's register (e.g., use of modals, passive voice).

### 📚 Glossary & Terminology (Iterative Workflow)
- **Priority Extraction**: Prioritizes defined terms.
- **Domain-Specific Extraction**: Filters for relevant technical terms.
- **Translation Verification**: Retrieves exact Chinese terms from the translation.
- **Interactive Refinement**:
  - Review glossary terms in pages (batches).
  - **Learn & Refine**: After you correct/approve terms on a page, the AI learns your preferences and *re-generates* suggestions for the remaining unreviewed terms to match your style.
- **User Corrections**: Manually edit terms or accept AI suggestions with a single click.

### 💬 Phrase Pattern Matching
- Identifies common sentence structures used to define requirements.
- Maps English phrases to their Chinese equivalents found in the text.

### 💾 Reporting
- **Excel Export**: Generates a comprehensive `.xlsx` report with dedicated sheets for Glossary (including user corrections), Key Phrases, and Tone & Style.

## Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS
- **AI Integration**: Google Gemini API (`gemini-3-pro-preview`)
- **Icons**: Lucide React
- **Utilities**: SheetJS (`xlsx`) for file generation

## Usage Guide

1. **Upload**: Drag and drop English and Chinese PDFs.
2. **Analyze**: Click **Analyze Standard**.
3. **Review**: 
   - Use the paginated table to review terms.
   - Click **Refine Next Terms** to update future suggestions based on your current edits.
4. **Save/Export**: 
   - Click the **Download** FAB to save a project file (`.json`).
   - Click **Export to Excel** for the final report.
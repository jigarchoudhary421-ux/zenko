# FolioInk — Python Edition (Streamlit)

This folder contains a complete, standalone Python port of **FolioInk** using:
- **Streamlit** for the interactive web interface
- **google-genai** (`gemini-4-hydrogen`) for PDF-to-handwritten-notes conversion, plain-language summaries, and concept explanations
- **ReportLab** for multi-page A4 notebook PDF export
- **Firebase Admin SDK** (optional) for Firestore cloud sync, with automatic local JSON fallback (`folioink_data.json`)

## Quick Start

1. Install dependencies (Python 3.10+):
   ```bash
   pip install -r requirements.txt
   ```

2. Set your Gemini API key (via environment variable or a `.env` file in this folder):
   ```bash
   export GEMINI_API_KEY="your_api_key_here"
   ```

3. Run the app:
   ```bash
   streamlit run app.py
   ```

## Optional: Cloud Sync & Custom PDF Fonts
- **Firestore Sync**: Set `GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccount.json` and optionally `FIRESTORE_DATABASE_ID` in `.env`. Without it, folders and notebooks automatically save to `folioink_data.json`.
- **Handwriting TTF Fonts in Exported PDFs**: The browser canvas loads all 6 Google Fonts automatically. To embed the exact same `.ttf` files inside downloaded PDFs, place them in `python_version/fonts/` (`Caveat-Regular.ttf`, `Kalam-Regular.ttf`, `PatrickHand-Regular.ttf`, `IndieFlower-Regular.ttf`, `ShadowsIntoLight-Regular.ttf`, `ArchitectsDaughter-Regular.ttf`).

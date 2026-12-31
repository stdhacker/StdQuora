# STD QUORA — User Guide

## 1. Getting Started (BYOK Mode)

1. Open **Connections** in the navigation bar.
2. Click **Add connection** and choose **Google Gemini**.
3. Follow the official link (`https://aistudio.google.com/apikey`) to create a personal API key.
4. Paste your key, optionally add a Project/Account label, click **Validate key**, and click **Save connection**.
   - Keys are masked (`••••XXXX`) immediately after saving and are never displayed again.
   - **Desktop:** Encrypted using Windows DPAPI (`safeStorage`).
   - **Android:** Encrypted using Android Keystore (`AES-256-GCM`).
   - **Web:** Stored in browser IndexedDB (avoid using unrestricted production keys in shared browsers).

## 2. Chat, Modes & Model Switching

- **Manual Mode:** Uses the exact model you pick. Never silently switches models unless you opt into **Allow explicit fallback in Manual mode** in **Settings**.
- **Auto Mode:** Chooses an eligible healthy model/connection based on your quality vs. speed preference.
- **Smart Mode:** Classifies each prompt (simple Q&A, coding, reasoning, vision, document, long-context) and displays the routing reason.
- **Switch Model Mid-Chat:** Use the model dropdown at the top of any chat before your next message.
- **Regenerate with Another Model:** Click **Regenerate with another model** beneath any assistant reply.
- **Compatibility Guard:** If you switch to a model that cannot read attached images/files or has a smaller context window than your conversation, STD QUORA warns you and **never silently drops content**.

## 3. Image Studio & Document Mode

- **Image Studio:** Separated into **Generate Image** (text-only models are blocked) and **Ask About Image** (PNG/JPEG/WebP up to 10 MB).
- **Documents:** Extracts text locally from TXT, Markdown, CSV, JSON, and uncompressed PDF/DOCX text streams (up to 20 MB / 150 pages). Requires your explicit confirmation checkbox before sending extracted chunks to an external provider.

## 4. Usage & Quota Dashboard

- **Usage observed by this app:** Exact requests and tokens recorded locally (`provider-reported` from API `usageMetadata` when returned, or `estimated` when unavailable).
- **Provider-reported quota:** Displays **Unknown / Not provided by provider** whenever the provider API does not expose remaining balance.
- **Set local estimate:** Optionally enter your known daily token/request limit per connection to track a clearly labelled local estimate.
- **Export / Reset:** Export usage history as CSV or JSON, or reset local observations via confirmed dialog.

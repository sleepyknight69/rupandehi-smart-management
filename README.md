# Rupandehi Smart Management (RSM)
**Smart Accounting & Inventory Management Platform for New Rupandehi Books and Stationers**

---

## 📂 Master Lists & Historical Data Location

All accounts, items, customer bookstores, publishers, groups, and units are located in the repository at:

### 1. Master Files Directory: [`/data/imported_masters/`](./data/imported_masters/)
- **Accounts Master (454 Accounts)**:
  - 📄 **JSON format**: [`data/imported_masters/accounts.json`](./data/imported_masters/accounts.json)
  - 📊 **CSV format**: [`data/imported_masters/accounts.csv`](./data/imported_masters/accounts.csv)
  - *Contains*: 400+ Sundry Debtors (Customer Bookstores & Schools across Rupandehi, Butwal, Bhairahawa, Kapilvastu, Palpa, Gulmi, Arghakhanchi), Sundry Creditors (Publishers), Bank & Cash ledgers, plus restored custom party accounts (`Lumbini Pustak Pasal`, `Tilottama Books`, `Bahumukhi Pustak Pasal`, `Dreamland Publication`, `Nepal Bank`, `Everest Bank`).
- **Items Master (586 Items)**:
  - 📄 **JSON format**: [`data/imported_masters/items.json`](./data/imported_masters/items.json)
  - 📊 **CSV format**: [`data/imported_masters/items.csv`](./data/imported_masters/items.csv)
  - *Contains*: 580+ school textbooks, curriculum publications, and reference titles (Dreamland, Ashish Book House, Airawati, Sikshya Sewa, Heritage, Pioneer), along with restored titles (`Physics Grade 11`, `Pioneer Chemistry`, `pio bio`, `Pioneer Biology - 11`).
- **Account Groups (29 Groups)**: [`account_groups.json`](./data/imported_masters/account_groups.json) | [`account_groups.csv`](./data/imported_masters/account_groups.csv)
- **Item Groups (26 Groups)**: [`item_groups.json`](./data/imported_masters/item_groups.json) | [`item_groups.csv`](./data/imported_masters/item_groups.csv)
- **Units of Measure (8 Units)**: [`units.json`](./data/imported_masters/units.json) | [`units.csv`](./data/imported_masters/units.csv)

### 2. Standalone Database: [`server/data/rsm.db`](./server/data/rsm.db)
The physical SQLite database holding:
- **465 Total Accounts**
- **599 Total Items**
- **Sales Invoices**: 6 posted invoices (`INV-3820`, `INV-2083-0001`, `001`, `INV-2083-0002`, `INV-2083-0003`, `INV-2083-0004`)
- **Purchase Invoices**: `PUR-2082-0001`
- **Vouchers**: Cheque payment voucher `PAY-2083-0001` (Rs. 79,000 to Dreamland Publication via Nepal Bank)
- **Opening Balances**: Cash in Hand (Rs. 70,000), Sales Account (Rs. 70,000), Lumbini Pustak Pasal (Rs. 25,000 DR), Bahumukhi Pustak Pasal (Rs. 26,001 DR), Dreamland Publication (Rs. 790,000 CR).

---

## 🛠 System Architecture & Quick Start

### Prerequisites
- Node.js 20+
- MySQL / MariaDB (or SQLite via `server/data/rsm.db`)

### Starting RSM Locally
Double-click `start-rsm.bat` or run:
```bash
npm run build
npm start
```

Access the system at `http://localhost:5000` (or your local network IP).

### RSM AI Staff (DeepSeek)

The built-in AI Staff answers internal ERP questions from live data — outstanding receivables/payables, stock, top items/customers, cash flow, trial balance, P&L, and the calendar — through business-scoped tools. It can read cheque reminders and upcoming events, flag overdue or near-due dates, and prepare sales, purchases, receipts, payments, returns, accounts, items, calendar events and other changes. Every write is shown as a confirmation card; nothing is posted until you click **Confirm**. Replies use markdown tables and short insights, and mirror English, Nepali (Devanagari), or Roman Nepali.

1. Create a key at <https://platform.deepseek.com/api_keys>.
2. In the app, open the purple sparkle button → **Settings**.
3. Choose **DeepSeek**, keep model `deepseek-flash`, paste the key, tick **Enable AI Staff**, then **Test & Save**.

For deployments, set `AI_PROVIDER=deepseek`, `AI_MODEL=deepseek-flash`, `AI_ENDPOINT=https://api.deepseek.com`, `AI_API_KEY=...`, and `AI_ENABLED=true` as environment variables (Docker/Render/host). The in-app **AI Settings** screen is the easiest way to configure a local install. Writes always require your confirmation; auth, user management, master-admin, backup/restore, email sending and AI configuration changes are blocked.

The assistant is scoped to RSM ERP work only. Obvious non-ERP requests (code generation, essays, general knowledge, weather, politics, etc.) are blocked before any AI credits are spent. After **3 consecutive off-topic requests**, the app asks for the verification password (`AI_OVERRIDE_PASSWORD`, default `RSM@123`) to allow one authorized request. Change this password in production.

### FonePay Dynamic QR

Paste your static FonePay merchant QR string in **Settings → Profile & Tax → FonePay Merchant QR String**. The invoice screen then shows a **FonePay QR** button at the bottom. It embeds the exact invoice total into the QR, switches the EMVCo point-of-initiation tag to dynamic, adds the remark `Paid to bill : <bill number>`, and recalculates the CRC. The printed invoice also includes the QR when the string is configured.

The invoice footer has two payment buttons:

- **FonePay** — the configured FonePay dynamic QR.
- **Other** — a picker for the configured eSewa, Khalti and bank QRs.

In **Settings → Profile & Tax → Dynamic Payment QR**, paste:
- an eSewa JSON/payload such as `{"eSewa_id":"...","name":"..."}`
- a Khalti JSON/URL/payload
- bank QR strings selected from a list of major Nepali banks (plus **Other bank**)

Most Nepali bank QR codes use the NepalPay/EMVCo format, so RSM inserts the amount, adds the `Paid to bill : <bill number>` remark, and recalculates the CRC. Bank strings must be obtained from your bank.

eSewa/Khalti QR payloads vary by merchant. RSM adds `amount` and `remarks` fields to JSON payloads, appends amount parameters to URLs, and supports `{{amount}}`, `{{bill}}` and `{{remarks}}` placeholders. Test one small payment with each provider before going live.

This only generates the payment QR; it does not automatically confirm payment. Staff should verify the payment in the bank/FonePay/eSewa/Khalti app before clearing the invoice.

### Bill Scanning (Gemini Flash-Lite)

RSM can read a photo of a bill and fill the purchase, sales, purchase return or sales return form automatically. It **never saves a transaction by itself** — the scanned values are placed in the form for review, and the user still presses **Post & Save**.

Setup:

1. Get a free key at **https://aistudio.google.com/apikey** (no credit card).
2. Open **Settings → Profile & Tax → Bill Scanner (Gemini Flash-Lite)** and paste the key.
   Alternatively, set these in `server/.env`:

   ```env
   VISION_ENDPOINT=https://generativelanguage.googleapis.com/v1beta/openai
   VISION_MODEL=gemini-3.5-flash-lite
   VISION_API_KEY=AIza...
   ```

3. Open any entry form and press **Scan Bill**, then take a photo or choose an image.

Behaviour:

- The photo is resized in the browser, sent to the server, and not stored.
- The server extracts the party, address, PAN, bill number, BS/AD date, payment mode, item name, quantity, UoM, rate, discount %, gross amount, net amount, subtotal, trade discount and total.
- The prompt is format-agnostic. It reads printed labels, so it works with different supplier layouts (including the Dream Publication style `Qty | Uom | Rate | Dis.% | Net Amount` table).
- **Trade discounts are never deducted twice.** If the line discounts and the printed trade discount describe the same discount, the lines are pre-filled with the discounted rate and the bill-level discount is left at zero. If the bill has only a bill-level trade discount, it is applied once as the invoice discount.
- Items are matched against the Item Master with grade, class, subject and edition awareness. A Grade 11 book will not match a Grade 12 book, and a 2082 edition will not match a 2083 edition.
- When several similar items exist, the scanner shows up to three suggestions with a match score. Select the correct one before saving.
- If no item exists, use **Create new item from this line** inside the scanner. It pre-fills the item name, unit, purchase rate and purchase discount, and prevents creating an exact duplicate.
- Suppliers/customers are matched by **PAN first**, then by name. If the party does not exist, use the create button in the scanner to add it with the extracted name, address, phone and PAN.
- Missing or uncertain fields are highlighted. Payment mode is shown exactly as printed; when a bill prints `Cash/Credit` (or nothing), RSM does **not** guess and asks you to choose the settlement when saving.
- Total, quantity, rate and discount are validated. A warning appears if the printed total does not match the lines.
- A possible duplicate invoice is detected by supplier + bill number. You must explicitly confirm that it is a different bill before the form can be filled.
- For returns, the scanned quantities prefill the return table; change them to the actual quantity being returned.
- Gemini's free tier may use uploaded images to improve Google products. For sensitive bills use a paid key, or test with non-sensitive bills first.

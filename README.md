# Vakya — MandiLens

**Voice-First Multilingual FPO Market Intelligence & Collective Selling Platform**  
*Problem Statement 04: Farmers Markets & Fair Income (MandiLens — Transparent Markets and Collective Selling)*

Vakya is a full-stack digital market-intelligence and collective-selling platform built for Farmer Producer Organizations (FPOs), cooperatives, farmers, and verified institutional buyers. It combines a hands-free multilingual voice desk (**English, Hindi, Marathi**), live APMC mandi price comparison, a net farmer realization estimator, Python ML demand forecasting, Slice UPI QR payments, and automated PDF receipt delivery via Gmail.

---

## Live Deployment

- **Frontend (Netlify):** `https://vakya1.netlify.app`
- **Backend (Render):** `https://vakya1.onrender.com`

---

## UI Screenshots

The current interface reference screenshots are stored in [`client/public/screenshots/`](./client/public/screenshots/):

- `01-fpo-market-desk.png`
- `02-fpo-market-desk-bordered.png`
- `03-mandi-prices.png`
- `04-produce-lots.png`
- `05-buyer-orders.png`
- `06-buyer-dues.png`

---

## Key Features

### 1. Multilingual Voice & Text Order Desk (`en-IN`, `hi-IN`, `mr-IN`)
- **Hands-Free Voice Loop:** Uses the browser Web Speech API for Speech-to-Text and Text-to-Speech across English, Hindi, and Marathi.
- **Gemini NLU + Deterministic Fallback:** `server/src/services/gemmaAgent.ts` parses 11 structured intents (`CREATE_BILL`, `REMOVE_ITEM`, `CLEAR_CART`, `ATTACH_CUSTOMER`, `ASK_PAYMENT_MODE`, `CHECKOUT_BILL`, `SWAP_SUBSTITUTE`, `LOG_EXPENSE`, `KHATA_PAYMENT`, `RESTOCK_ITEM`, `STORE_QUERY`) with a Devanagari/Roman fallback parser when offline or rate-limited.
- **Agricultural Unit Normalization:** Automatically converts spoken units (`quintal` = 100 kg, `bori` = 50 kg, `crate` = 20 kg) into catalog units.
- **Marathi STT Resilience:** Handles real-world Marathi speech-to-text variations (for example, mapping `"रुपया"` / `"यूपीआय"` to `UPI` during checkout).
- **Manual Buyer Entry Fallback:** Inline buyer form in `WorkbenchView.tsx` to manually enter or edit **Buyer Name**, **10-digit Phone**, and **Buyer Gmail** at any point.

### 2. Live APMC Mandi Price Intelligence & Net Realization Estimator
- **3-Tier Mandi Data Pipeline (`server/src/services/mandiService.ts`):**
  1. Official `data.gov.in` Agmarknet API (when `DATA_GOV_API_KEY` is configured).
  2. Keyless live Agmarknet feed (`mandi-api.onrender.com/v1/prices`) for Maharashtra markets (Onion, Wheat, Tomato, Mango, Soybean), cached for 5 minutes.
  3. Built-in Maharashtra APMC reference feed fallback.
- **Net Realization Estimator (`client/src/components/MandiRatesView.tsx`):** Compares **FPO Direct Collective Selling** against the **Best APMC** after deducting estimated transport and hamali (loading/unloading) costs per quintal, displaying the collective selling delta.
- **Voice Mandi Queries:** Operators can ask for live rates directly by voice (e.g., *"कांद्याचा बाजारभाव किती आहे?"* or *"What is the mandi price for onion?"*).

### 3. Collective Lot Inventory & Stock Guard
- **Stock Validation (`server/src/services/stockGuard.ts`):** Validates requested produce quantities against available FPO lots, clamps low-stock items, and suggests configured substitutes (e.g., *Ratnagiri Alphonso* -> *Junagadh Kesar Mango*).
- **Real-Time Lot Management (`client/src/components/InventoryView.tsx`):** Add new produce lots, restock existing lots, and monitor low-stock thresholds.

### 4. Machine Learning Demand Forecasting
- **Python `RandomForestRegressor` (`server/ml/demand_predictor.py`):** Trains on order history and category weights (`Vegetables`, `Fruits`, `Grains`, `Oilseeds`) to predict daily and time-slot demand (`Morning`, `Afternoon`, `Evening`, `Night`), days until stockout, and recommended reorder quantities.
- **Graceful Fallback:** `server/src/routes/inventory.ts` automatically falls back to a TypeScript heuristic forecast if Python or `scikit-learn` is unavailable in the host environment.

### 5. Payments, PDF Receipts, Gmail & WhatsApp
- **Slice UPI QR + Gmail Auto-Verification:** Generates a `upi://pay` QR code in `PaymentModal.tsx` and polls Gmail (`server/src/services/paymentPoller.ts`) for incoming credit alerts to extract the 12-digit UTR and mark the bill `PAID`.
- **Automated PDF Receipt Generation (`server/src/services/pdfReceipt.ts`):** Uses `pdfkit` to build an A4 receipt (`Vakya_Receipt_<billNumber>.pdf`) with buyer details, payment status, UTR reference, itemized produce lots, and totals.
- **Gmail Dispatch & Direct Download:** Automatically emails the PDF receipt to the buyer's Gmail once payment status is known (`CASH`, `KHATA`, or verified `UPI`), and provides direct download (`GET /api/bills/:id/receipt.pdf`) and manual send/resend (`POST /api/bills/:id/send-receipt`) actions.
- **WhatsApp Receipts:** Generates pre-formatted `wa.me` receipt links via `server/src/services/whatsapp.ts`.

### 6. Transport, Mandi Costs & Buyer Dues (*Khata*)
- **Costs & Realization (`client/src/components/ExpensesView.tsx`):** Tracks `TRANSPORT`, `HAMALI`, `MANDI_FEE`, `COMMISSION`, `UTILITY`, `SUPPLIER`, and `MISC` expenses alongside a real-time P&L summary.
- **Buyer Dues Ledger (`client/src/components/KhataView.tsx`):** Manages institutional buyer profiles, credit balances, and repayments.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS, `lucide-react`, `qrcode.react` |
| **Voice Engine** | Browser Web Speech API (`en-IN`, `hi-IN`, `mr-IN` STT and TTS) |
| **Backend** | Node.js 20, Express 4, TypeScript (`tsx`), Mongoose |
| **Database** | MongoDB Atlas / Local MongoDB (with automatic `server/data/store.json` fallback) |
| **AI / NLU** | Google Gemini (`@google/genai`, `gemini-2.5-flash`) + multilingual fallback parser |
| **ML Forecasting** | Python 3, `scikit-learn` (`RandomForestRegressor`), `pandas`, `numpy` |
| **PDF & Email** | `pdfkit`, Google Gmail API (`googleapis` OAuth2) |
| **Deployment** | Netlify (Frontend + `/api/*` proxy), Render (Dockerized Node.js + Python 3) |

---

## Project Structure

```text
Vakya/
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── WorkbenchView.tsx   # Voice desk, live mandi banner, manual buyer & cart
│   │   │   ├── MandiRatesView.tsx  # APMC comparison table & Net Realization Estimator
│   │   │   ├── InventoryView.tsx   # Produce lots & ML demand forecast
│   │   │   ├── TransactionsView.tsx# Buyer orders & receipts
│   │   │   ├── ExpensesView.tsx    # Transport, hamali, mandi fees & P&L
│   │   │   ├── KhataView.tsx       # Buyer dues ledger
│   │   │   └── PaymentModal.tsx    # Slice UPI QR, Gmail verify, PDF & WhatsApp actions
│   │   ├── hooks/
│   │   │   ├── useVoiceEngine.ts   # Multilingual Web Speech STT/TTS
│   │   │   └── usePaymentPoll.ts   # 3-second UPI verification polling
│   │   └── types/vakya.ts          # Shared TypeScript interfaces
│   └── vite.config.ts
├── server/                         # Express + TypeScript backend
│   ├── ml/
│   │   ├── demand_predictor.py     # scikit-learn RandomForest demand forecaster
│   │   └── requirements.txt        # Python ML dependencies
│   ├── src/
│   │   ├── config/db.ts            # MongoDB connection + JSON store fallback
│   │   ├── models/                 # Mongoose schemas (Bill, Customer, Expense, Product)
│   │   ├── routes/                 # Express routers (agent, bills, customers, expenses, inventory, mandi)
│   │   ├── seed/seedData.ts        # FPO produce lots & buyer seed data
│   │   ├── services/
│   │   │   ├── gemmaAgent.ts       # Multilingual NLU & fallback parser
│   │   │   ├── i18n.ts             # Localized EN/HI/MR system replies
│   │   │   ├── mandiService.ts     # 3-tier APMC mandi price fetcher
│   │   │   ├── paymentPoller.ts    # Gmail payment scanner & PDF receipt sender
│   │   │   ├── pdfReceipt.ts       # PDFKit receipt generator
│   │   │   ├── stockGuard.ts       # Cart stock validation & substitute lookup
│   │   │   └── whatsapp.ts         # WhatsApp receipt URL builder
│   │   └── index.ts                # Express entrypoint & CORS configuration
│   └── Dockerfile                  # Node 20 + Python 3 virtualenv image for Render
├── netlify.toml                    # Netlify build & /api/* proxy configuration
├── render.yaml                     # Render Blueprint configuration
└── package.json                    # Root dev scripts
```

---

## Local Development Setup

### Prerequisites
- **Node.js** 18+ (recommended 20 LTS)
- **Python** 3.10+ (optional, for `RandomForestRegressor` forecasting)
- **MongoDB** (optional; falls back to `server/data/store.json` if not configured)

### 1. Install Dependencies
```bash
npm run install:all
```

*(Optional)* Install Python ML dependencies:
```bash
pip install -r server/ml/requirements.txt
```

### 2. Configure Environment Variables
Create a `.env` file in the repository root:

```env
PORT=5000
GEMINI_API_KEY=your_gemini_api_key
GEMMA_MODEL=gemini-2.5-flash

# Optional: MongoDB connection string (omit to use local JSON store)
MONGODB_URI=mongodb+srv://...

# Optional: Official Agmarknet API key (omit to use keyless live mandi API)
DATA_GOV_API_KEY=

# Optional: Frontend origin for CORS in production
FRONTEND_URL=http://localhost:5173

# Payment & Store Identity
SLICE_UPI_ID=yourname@slice
STORE_NAME=Vakya MandiLens FPO

# Optional: Gmail OAuth2 for payment polling & sending PDF receipts
GMAIL_CLIENT_ID=
GMAIL_CLIENT_SECRET=
GMAIL_REFRESH_TOKEN=
```

> Note: To both read incoming payment alerts and send PDF receipts via Gmail, the OAuth refresh token should include `gmail.modify` and `gmail.send` scopes.

### 3. Run Locally
```bash
npm run dev
```
- Frontend runs at `http://localhost:5173` (proxies `/api/*` to `:5000`).
- Backend runs at `http://localhost:5000`.

---

## Key API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Server, MongoDB, and Gmail connection status |
| `GET` | `/api/dashboard/summary` | Today's gross sales, costs, net realization, and pending buyer dues |
| `POST` | `/api/agent/command` | Process English/Hindi/Marathi voice or text command |
| `GET` | `/api/mandi/prices` | Live/reference Maharashtra APMC mandi prices with net realization |
| `GET` | `/api/inventory` | List FPO produce lots |
| `GET` | `/api/inventory/demand-forecast` | Run Python ML (or heuristic) demand projection |
| `POST` | `/api/customers/upsert` | Create or update buyer details (name, phone, email) |
| `POST` | `/api/bills/checkout` | Create order (`UPI`, `CASH`, `KHATA`) and auto-email PDF if settled |
| `GET` | `/api/bills/:id/status` | Poll payment status (triggers Gmail scan for `PENDING_PAYMENT`) |
| `GET` | `/api/bills/:id/receipt.pdf` | Stream generated A4 PDF receipt |
| `POST` | `/api/bills/:id/send-receipt` | Generate and email PDF receipt to buyer Gmail |
| `GET` / `POST` | `/api/expenses` | List or log transport, hamali, mandi fee, and commission costs |

---

## Deployment (Render + Netlify)

1. **Backend on Render:**
   - Connect the repository on Render with **Root Directory** set to `server` and **Runtime** set to `Docker` (uses `server/Dockerfile`).
   - Set environment variables (`GEMINI_API_KEY`, `GEMMA_MODEL`, `FRONTEND_URL`, `SLICE_UPI_ID`, `STORE_NAME`, and optionally `MONGODB_URI`, `DATA_GOV_API_KEY`, Gmail OAuth credentials).
   - Health check path: `/api/health`.
2. **Frontend on Netlify:**
   - Connect the repository on Netlify; `netlify.toml` configures `base = "client"`, `command = "npm run build"`, `publish = "dist"`, SPA routing, and proxies `/api/*` to the Render backend.

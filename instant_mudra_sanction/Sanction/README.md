# Friendly Salary Sanction & Credit Management CRM

A comprehensive enterprise Credit & Loan Sanction Management CRM system designed for end-to-end loan application processing, underwriting, CAM assessments, dynamic PDF sanction letter & loan agreement generation, and disbursal pipelines.

---

## 🌟 Key Features

- **Multi-Department Custody Desk**: Live cross-functional handoffs across 5 departments: Frontline RM/Telecaller, Underwriting & CAM Assessment (Credit Desk), Sanction & Agreement Desk, Operations & Accounts Disbursal, and Collections.
- **Dynamic Attribution Engine**: Attributing leads and documents to the exact staff members who processed and reviewed them across departments (Telecalling logs, Credit reviews, and Sanction officers).
- **Dynamic PDF Generation**: 100% programmatic generation of multi-page Sanction Letters, Key Fact Statements (KFS), and Master Loan Facility Agreements via `pdf-lib` without static image fallbacks.
- **Live KYC & Document Verification**: Unified document tracking, fraud/tamper analysis, password-protected statement decryption, and verified ownership attribution.
- **eNACH & Repayment Tracking**: Bank mandate status tracking, recurring debit schedules, and real-time disbursal authorization.
- **Re-Loan Lifecycle Management**: Multi-cycle re-loan handling (R1, R2, R3...) with historical loan closure checks.

---

## 🏗️ Project Architecture

```
├── client/                     # Static production bundle served by the backend
│   ├── assets/                 # Compiled JavaScript & CSS bundles
│   └── index.html              # Central Single Page Application shell
├── Frontend/                   # Modern React 19 Frontend application
│   ├── src/                    # Components, pages, hooks, services, context
│   ├── package.json            # Vite, React 19, Tailwind v4
│   └── vite.config.js          # Vite configuration
├── server/                     # Node.js & Express API Backend
│   ├── config/                 # MySQL database pool & connection managers
│   ├── controllers/            # Sanction, document, and loan agreement controllers
│   ├── creditManagement/       # Extracted leads, CAM assessment, and underwriting logic
│   ├── routes/                 # Express route definitions
│   ├── services/               # Dynamic PDF rendering & Hostinger mail integrations
│   └── index.js                # Main server entry point (Port 5001)
├── package.json                # Root project workspace scripts
└── .gitignore                  # Security & repository exclusion rules
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v18+ (v20+ recommended)
- **MySQL**: v8.0+

### 2. Environment Setup
Copy the environment template and fill in your database credentials:
```bash
cp server/.env.example server/.env
```

### 3. Install Dependencies
```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../Frontend
npm install
```

### 4. Running Locally
```bash
# From root directory:
npm run dev

# Or run backend directly:
cd server
node index.js
```

---

## 🔒 Security & Privacy

This repository enforces strict data protection rules. Real customer documents, identification files, and private environment variables (`.env`) are strictly excluded via `.gitignore`.

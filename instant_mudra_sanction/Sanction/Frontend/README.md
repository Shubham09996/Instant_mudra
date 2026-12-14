# Friendly Salary Sanction Manager Frontend

Exact copy-to-copy frontend replica of the Friendly Salary Sanction Manager CRM based on provided screenshots and UI specifications.

## Project Structure

```
frontend/
├── public/                     # Static assets (official FriendlySalary logo, icons)
│   ├── assets/
│   │   └── friendly-salary-logo.png
│   └── friendly-salary-logo.png
├── src/
│   ├── components/             # Reusable UI components
│   │   ├── Header.jsx          # Luxury emerald navbar with tabs, Live Online & Logout
│   │   ├── PageContainer.jsx   # Shared layout with search, status dropdown & view toggle
│   │   ├── StatsCards.jsx      # Exact 9 metric cards row
│   │   ├── Charts.jsx          # Donut & Bar charts for Dashboard
│   │   ├── LeadsTable.jsx      # High-density leads data table with dark green header
│   │   ├── LeadCards.jsx       # Grid / card view for leads
│   │   ├── EmptyState.jsx      # Empty state for Rejected & Hold tabs
│   │   ├── Pagination.jsx      # Rows per page & pagination controls
│   │   └── ReviewModal.jsx     # Underwriting review & sanction decision modal
│   ├── pages/                  # Page-by-page screens
│   │   ├── DashboardPage.jsx   # Screenshot 1: Sanction Manager Dashboard
│   │   ├── AllLeadsPage.jsx    # Screenshot 2: All Leads (Master Repository)
│   │   ├── PendingLeadsPage.jsx# Screenshot 3: Pending Leads
│   │   ├── ApplicationsPage.jsx# Screenshot 4: All Applications
│   │   ├── ApprovedPage.jsx    # Screenshot 5: Approved Applications
│   │   ├── ActiveLoansPage.jsx # Screenshot 6: Active Loans
│   │   ├── ClosedLoansPage.jsx # Screenshot 7: Closed Loans
│   │   ├── RejectedPage.jsx    # Screenshot 8: Rejected / Closed Applications
│   │   └── HoldPage.jsx        # Screenshot 9: Sanction Hold Applications
│   ├── data/
│   │   └── mockData.js         # Exact leads & page-wise metrics matching screenshots
│   ├── App.jsx                 # Routing & state synchronization
│   ├── main.jsx                # Entry point with BrowserRouter
│   └── index.css               # Tailwind CSS & Manrope font styles
├── package.json
└── vite.config.js
```

## Running the Application

### 1. Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 2. Production Build
```bash
npm run build
```
Creates an optimized static bundle in `dist/`.

# Dhan Sanchay (TCCS) — Bookkeeping & Society Management Plan

> **Purpose**: A clean, fast, single-operator bookkeeping web app to manage a **Thrift & Credit Cooperative Society (TCCS)** of up to **500 members**.
> **Stack**: **Next.js (App Router, Full-Stack)** + **MongoDB (Mongoose)** + **Tailwind CSS**.
> **Design**: Ultra-minimalistic UI with **Sage Green (`#5A7A66`)** primary accent, crisp tables, and zero visual clutter.
> **Scope**: Strictly for **digital bookkeeping & visibility** — all legal paperwork, certificates, and receipts are handled offline. No multi-user roles, no API gateway, no mobile apps.

---

## 1. Core Philosophy & Goals

Everything is designed for **one admin** to run the society effortlessly and see every number clearly:
- **Complete Visibility**: Instantly view all members, every member's full history, all deposits, all RDs, all loans given (and to whom), overdue/pending payments, and total society Profit & Loss.
- **Simple Monthly Entry**: One-by-one entry for monthly deposits, RDs, and loan EMIs with automatic late-fee calculation.
- **Configurable Constants**: All society rules (due dates, fine amounts, interest rates, fees, share prices) live in a single **Settings** page — never hardcoded.

```
+-----------------------------------------------------------------------------+
|                 Next.js Single-Admin Bookkeeping App                        |
|   Dashboard (P&L & Overview) | Members | Deposits & RD | Loans | Settings   |
+-----------------------------------------------------------------------------+
                                      |
                    (Next.js Server Actions / API Routes)
                                      v
+-----------------------------------------------------------------------------+
|                         MongoDB (Mongoose ODM)                              |
|  settings | members | accounts | transactions | loans | expenses            |
+-----------------------------------------------------------------------------+
```

---

## 2. Version-Wise Roadmap

```
  v1.0 Foundation, Settings, Members & Savings
                      │
                      v
  v1.5 Recurring Deposits (RD), Loans (LMS) & Society P&L
                      │
                      v
  v2.0+ (Later) Double-Entry Vouchers, Dividends, Audit Exports, FD Expansion
```

---

### Phase 1: v1.0 — Core Foundation, Settings, Members & Savings
*Objective: Set up the single-admin workspace, configurable society constants, full Member 360° directory, and one-by-one Savings deposit/withdrawal bookkeeping.*

#### 1. Simple Single-Admin Access
- Single admin login (password / PIN protected session). No complex roles or permission tables.

#### 2. Society Settings (Centralized Constants)
All society-wide constants editable in one place:
- **General**: Society Name, Financial Year start month.
- **Membership & Shares**: Joining/Admission Fee, Share Face Value (e.g., ₹100), Minimum Shares per Member.
- **Monthly Deposit & Fine Rules**:
  - Monthly due day (e.g., 10th of every month).
  - Grace period (in days).
  - Late fee calculation mode: Flat fine per missed month, per-day fine, or % penalty.
- **Default Rates**:
  - Savings interest rate (%).
  - RD default interest rate (%) & default tenure options.
  - Loan default interest rate (%), calculation method (Reducing / Flat), and Loan processing fee (% or flat).

#### 3. Member Management & Share Capital
- **Member Directory**:
  - Auto-generated Member ID (e.g., `MEM-001` to `MEM-500`).
  - Fast search & filter by Name, Member ID, Phone, or Status (`Active`, `Inactive`, `Resigned`).
  - Personal details (Name, Father/Spouse Name, Phone, Address, DOB, Nominee).
  - Basic KYC fields (Aadhaar No, PAN No — stored as text for reference).
- **Share Capital Tracking**:
  - Record shares allotted on joining and any additional share purchases or surrenders.
  - Automatically computes total share value (`sharesCount × shareFaceValue`).
- **Member 360° Profile**:
  - Single clean view for any member showing:
    - Share capital held.
    - Savings balance & full transaction ledger.
    - All active/closed RDs (and any FDs).
    - All loans taken & loans where this member is a guarantor.
    - Complete chronological payment & fine history.

#### 4. Savings (SB) Bookkeeping (One-by-One Entry)
- Open a Savings account linked to a member.
- Simple **Deposit / Withdrawal** entry form:
  - Select Member, Date, Amount, Mode (`Cash` / `Bank/UPI`), and optional Note.
  - Auto-updates balance and appends to member history.
  - Automatic late-fee suggestion if recording a mandatory monthly thrift/savings contribution past the configured due date (editable before saving).
- Monthly collection tracker: Quickly see which members have deposited this month and who is still pending.

---

### Phase 2: v1.5 — Recurring Deposits (RD), Loans (LMS) & Society P&L
*Objective: Complete bookkeeping for monthly RDs, loans given, EMI tracking, late fees, and real-time society Profit & Loss.*

#### 1. Recurring Deposits (RD) & Low-Key FD
- **Recurring Deposit (RD)** *(Primary focus)*:
  - Create RD account for any member (Monthly installment amount, Interest rate from settings, Tenure in months, Start date).
  - One-by-one monthly installment entry with **auto-calculated late fee** based on Settings if paid after the monthly due date.
  - Clear installment grid showing Paid / Pending / Late months for each RD.
  - Maturity amount calculation & closure entry (normal maturity or premature closure).
- **Fixed Deposit (FD)** *(Low-key / Optional)*:
  - Lightweight optional record (Principal, Rate, Start/Maturity Date, Status) kept tucked away or toggleable in Settings since FD is not actively offered right now.

#### 2. Loan Management System (LMS — Bookkeeping Only)
*All legal documents, agreements, and NOCs are handled offline; the app tracks numbers, schedules, and who owes what.*
- **Record a New Loan**:
  - Select Borrower (Member), Loan Type (`Personal / Surety`, `Loan Against Deposit`, `Emergency`), Principal Amount, Interest Rate, Tenure (months), Start Date, and Guarantors (pick 1–2 existing members).
  - Optional processing fee deduction (pulled from Settings).
  - Automatically generates the monthly **EMI Schedule** (Reducing Balance or Flat).
- **Loan Overview**:
  - Single table of **all loans given**: Borrower name, Loan amount, Principal remaining, Next EMI date, Overdue amount, Guarantors, and Status (`Active`, `Overdue`, `Closed`).
- **Monthly EMI & Fine Entry**:
  - Record EMI payments one-by-one.
  - Auto-calculates late fine if paid after the due date (editable override if waived).
  - Breaks down payment cleanly into **Fine + Interest + Principal**.
  - Supports part-payment and early loan closure.

#### 3. Society Financial Summary & Profit / Loss
- **Expense & Other Income Log**:
  - Simple form to log society operational expenses (rent, stationery, bank charges, etc.) or miscellaneous income (joining fees, fines).
- **Live Society P&L & Dashboard Numbers**:
  - **Inflows / Income**: Loan Interest Earned + Late Fines Collected + Joining/Processing Fees + Misc Income.
  - **Outflows / Expenses**: Interest Paid on Deposits (SB/RD/FD) + Operational Expenses.
  - **Net Profit / Loss**: `Total Income − Total Expenses` (filterable by Month, Financial Year, or All-Time).
  - **Position Snapshot**: Total Share Capital, Total Member Deposits (Savings + RD + FD), Total Active Loans Outstanding, Total Cash/Bank Balance, and Overdue Dues.

---

### Phase 3: v2.0+ — Future Considerations *(Parked for Later)*
*Deferred until the core bookkeeping workflow is running smoothly:*
- Full double-entry accounting vouchers (CRV/CPV/JV), Trial Balance & formal Balance Sheet.
- Annual dividend calculation & statutory reserve transfers.
- Passbook / receipt printing & PDF/Excel audit exports.
- Dedicated FD & MIS expansion if the society starts offering them.

---

## 3. Simplified MongoDB Schema (Mongoose)

```
1. Settings (Single document)
   - societyName, financialYearStartMonth
   - joiningFee, shareFaceValue, minShares
   - monthlyDueDay (e.g., 10), graceDays
   - lateFeeType ("FLAT" | "PER_DAY" | "PERCENT"), lateFeeAmount
   - defaultSavingsRate, defaultRdRate, defaultLoanRate, defaultLoanFee
   - enableFdModule (Boolean, default: false)

2. Member
   - memberNo (Unique, e.g., "MEM-001")
   - name, fatherOrSpouseName, phone, address, dob
   - nominee: { name, relation, phone }
   - kyc: { aadhaarNo, panNo }
   - sharesCount, joiningDate, status ("ACTIVE" | "INACTIVE" | "RESIGNED")

3. DepositAccount
   - accountNo (Unique, e.g., "SB-001", "RD-001", "FD-001")
   - memberId (Ref: Member)
   - type ("SAVINGS" | "RD" | "FD")
   - balance (Number)
   - interestRate, installmentAmount (for RD), tenureMonths, startDate, maturityDate
   - status ("ACTIVE" | "CLOSED" | "MATURED")

4. Transaction (Unified history for Savings, RD, FD, Shares, Fees)
   - memberId (Ref: Member), accountId (Ref: DepositAccount, optional)
   - category ("SAVINGS_DEPOSIT" | "SAVINGS_WITHDRAWAL" | "RD_INSTALLMENT" | "FD_DEPOSIT" | "SHARE_ALLOTMENT" | "LATE_FEE" | "INTEREST" | "JOINING_FEE")
   - amount, fineAmount, balanceAfter
   - forMonth (e.g., "2026-12" for monthly tracking), date, paymentMode ("CASH" | "BANK_UPI"), note

5. Loan
   - loanNo (Unique, e.g., "LN-001")
   - memberId (Ref: Member)
   - guarantorIds ([Ref: Member])
   - loanType ("PERSONAL" | "DEPOSIT_LOAN" | "EMERGENCY")
   - principalAmount, interestRate, tenureMonths, calculationMethod ("REDUCING" | "FLAT")
   - processingFee, emiAmount, outstandingPrincipal
   - startDate, status ("ACTIVE" | "OVERDUE" | "CLOSED")
   - schedule: [{ emiNo, dueDate, principalDue, interestDue, finePaid, amountPaid, paidDate, status }]

6. Expense (For Society P&L)
   - title, category, amount, date, paymentMode, note
```

---

## 4. Ultra-Minimalistic UI & Navigation (Sage Green `#5A7A66`)

- **Palette**: Warm off-white background (`#FAFBFA`), crisp white cards (`#FFFFFF`), subtle stone borders (`#E5E7EB`), charcoal typography (`#1F2937`), and **Sage Green (`#5A7A66`)** for primary actions, active states, and highlights.
- **Clean Left Sidebar (6 Items)**:
  1. **Overview**: Society totals, Profit & Loss card, This Month's Collection status, Pending/Overdue list.
  2. **Members**: Searchable table -> click any member for full **Member 360°** history.
  3. **Savings**: Quick deposit/withdrawal entry + monthly paid/pending tracker.
  4. **Recurring Deposits**: All RDs, monthly installment entry with auto late-fee, maturity tracker *(+ optional FD tab when enabled in Settings)*.
  5. **Loans**: All loans given, who borrowed, guarantors, EMI entry with auto fine, overdue view.
  6. **Profit & Loss**: Income vs Expense breakdown, simple expense entry, net society P&L.
  7. **Settings**: All fees, due dates, fine rules, and default interest rates.

---

## 5. Step-by-Step Build & Review Plan

Each step is small, self-contained, and ends with a clear checkpoint so we can review before moving to the next step.

| Step | Title | What Gets Built | What You Review |
| :--- | :--- | :--- | :--- |
| **Step 1** | **Project Setup, DB & App Shell** | Next.js + Tailwind CSS (Sage Green `#5A7A66` theme), MongoDB connection helper, minimalist sidebar layout, and placeholder routes. | App runs locally, connects to MongoDB, and the Sage Green minimalist look & navigation feel right. |
| **Step 2** | **Simple Admin Login** | Single-admin login page (password/PIN via env), HTTP-only session cookie, route protection middleware, and logout. | Logging in, logging out, and verifying unauthenticated access redirects to login. |
| **Step 3** | **Society Settings (Constants)** | `Settings` model + `/settings` page for Society Name, Joining Fee, Share Value, Min Shares, Monthly Due Day, Grace Days, Late Fee Rule, Default Rates, and FD toggle. | Changing any constant, saving, and confirming persistence across reloads. |
| **Step 4** | **Member Registration & Directory** | `Member` model + `/members` searchable/filterable table + Add/Edit Member form (auto `MEM-001` ID, personal/nominee/KYC fields, initial shares, status). | Adding, searching, filtering, and editing members with accurate share totals. |
| **Step 5** | **Member 360° Profile & Shares** | `/members/[id]` unified view: member details, share capital (add/surrender shares), and chronological transaction history. | Opening a member's 360° profile, updating shares, and seeing history update cleanly. |
| **Step 6** | **Savings Accounts & Transactions** | `DepositAccount` & `Transaction` models + `/savings` desk: open SB account, one-by-one Deposit & Withdrawal entry (`Cash` / `Bank/UPI`), live balance updates. | Recording deposits/withdrawals and verifying updated balances on `/savings` and Member 360°. |
| **Step 7** | **Monthly Tracker & Late-Fee Engine** | Auto late-fee calculator driven by `Settings` + Monthly Paid/Pending/Late view on `/savings` with editable fine override before saving. | Switching months, spotting pending/late members, and verifying auto-calculated fines. |
| **Step 8** | **Recurring Deposits (RD) & Optional FD** | `/rd` page: create RDs, monthly installment entry with auto late-fee, Paid/Pending/Late installment grid, maturity/closure calculation (+ optional low-key FD tab if enabled in Settings). | Creating an RD, recording on-time & late installments, and checking maturity numbers. |
| **Step 9** | **Loan Creation & EMI Schedule** | `Loan` model + Reducing/Flat EMI generator + `/loans` directory (borrower, guarantors, principal, remaining, status) + Record New Loan form. | Recording loans, inspecting generated EMI schedules, and seeing guarantor links in Member 360°. |
| **Step 10** | **EMI Collection, Fines & Overdues** | `/loans/[id]` detail page: one-by-one EMI entry (Fine + Interest + Principal split), part-payment, early closure, and Overdue filter on `/loans`. | Recording EMIs (on-time & late), verifying principal reduction and overdue alerts. |
| **Step 10.5** | **Unified Monthly Collection Sheet** | Dedicated `/collections` page showing one row per member for any month (Savings + Active RDs + Active Loan EMIs + auto late fines) with a single combined Collect modal. | Collecting a member's Savings, RD, and Loan EMI together in one click. |
| **Step 11** | **Expenses & Society Profit & Loss** | `Expense` model + `/pnl` page: log operational expenses/misc income and view live Society P&L filterable by Month, Financial Year, or All-Time. | Adding expenses and verifying P&L accurately sums interest, fines, fees, and expenses. |
| **Step 12** | **Dashboard Overview & Final Polish** | `/` Overview page with all society KPIs (Members, Share Capital, Deposits, Loans Outstanding, Net P&L, Monthly Progress, Overdue Alerts) + final UI polish. | Full end-to-end walkthrough of the society's numbers from the main dashboard. |
| **Step 13** | **Calculator & Printable Quote Sheet** | Dedicated `/calculator` page for RD maturity (using society schemes from Settings), Loan EMI (Reducing/Flat + full schedule), and optional FD — with a clean `@media print` society-branded handout you can print for members. | Calculating RD/Loan estimates on the spot and printing a clean branded sheet to hand to members. |

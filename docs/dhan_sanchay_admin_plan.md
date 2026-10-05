# Dhan Sanchay (TCCS) Admin Portal: Comprehensive Version-Wise Plan

> **Scope**: Tailored full-stack Admin Management Suite for a **Thrift & Credit Cooperative Society (TCCS)** of up to **500 members**.
> **Stack**: **Next.js (App Router, Full-Stack)** + **MongoDB (Mongoose)** + **Tailwind CSS / shadcn/ui**.
> **Architecture**: Clean, unified monolith with Server Actions/API routes. No unnecessary microservices, API gateways, or external mobile complexity.

---

## 1. System Overview & Admin Workflow

The software is an all-in-one desktop/tablet web platform for Society Admins, Branch Managers, Cashiers, and Accountants to handle the end-to-end lifecycle of cooperative operations:

```
+-----------------------------------------------------------------------------------+
|                           Next.js Admin Web Dashboard                             |
|  (Member 360 | Cashier Counter | Loan Desk | Deposits | Accounting | Reports)     |
+-----------------------------------------------------------------------------------+
                                         |
                                         | (Next.js Server Actions / API Routes)
                                         v
+-----------------------------------------------------------------------------------+
|                              Next.js Backend Layer                                |
|  - Auth & RBAC (Admin/Cashier/Auditor)       - Double-Entry Auto-Voucher Posting  |
|  - EMI & Interest Calculation Engines        - PDF/Receipt & Passbook Generation  |
+-----------------------------------------------------------------------------------+
                                         |
                                         | (Mongoose ODM)
                                         v
+-----------------------------------------------------------------------------------+
|                               MongoDB Database                                    |
|  (members | shares | accounts | transactions | loans | vouchers | agents | ledgers)|
+-----------------------------------------------------------------------------------+
```

---

## 2. Target Society Specifications (500 Members)

- **Total Members**: Up to 500 active accounts (Low write-concurrency, fast in-memory indexing, instant queries).
- **Daily Operations**: 20–100 daily deposit/EMI counter transactions, 1–5 loan applications/closures per month.
- **Hardware Requirements**: Can run locally or on a standard low-cost cloud VM (Vercel / DigitalOcean / Render) with a free/starter MongoDB Atlas cluster.
- **Print Formats**: 
  - Standard A4 / A5 for Loan Agreements, Certificates, and Statements.
  - 3-inch (80mm) / 2-inch (58mm) Thermal Receipts for counter cash collections.
  - Passbook printing layout with adjustable line offsets.

---

## 3. Version-Wise Implementation Roadmap

```
 v1.0 Foundation & Cashier Counter  -->  v1.5 Complete Term Deposits & LMS
                │                                    │
                v                                    v
 v2.0 Accounting & Passbook Printing -->  v2.5 Dividend, Reports & Audit Export
```

---

### Phase 1: v1.0 — Core Foundation, Member 360 & Cashier Desk (MVP)
*Objective: Digitize member enrollment, share capital, and everyday cash deposit/withdrawal counter operations.*

#### 1. Authentication & Role Management
- Admin roles: `Super Admin` (Full access), `Cashier` (Counter deposits/withdrawals/receipts), `Manager` (Approvals & loans), `Auditor` (Read-only reports).
- Simple session-based or JWT/NextAuth security.

#### 2. Member Management & Share Capital
- **Member Registration**:
  - Auto-generated Member ID (e.g., `MEM-001` to `MEM-500`).
  - Personal details, contact, photo upload, nominee details.
  - KYC metadata: Aadhaar No, PAN No, Address proof.
  - Member status: Active, Inactive, Resigned.
- **Share Allotment**:
  - Issue shares upon joining (e.g., Face value ₹100/share, minimum 5 or 10 shares per member).
  - Share certificate generation (Downloadable/printable PDF with distinctive share numbers).
  - Share surrender & refund on membership cancellation.
- **Member 360° Profile**:
  - Single screen showing all holdings of a member: Shares, Savings balance, Active RDs, Active FDs, and Active Loan liabilities + Guarantor obligations.

#### 3. Savings (SB) & Daily Pigmy Counter Desk
- **Savings Account (SB)**:
  - Account opening linked to member.
  - Quick Cash Deposit & Cash Withdrawal screens with real-time balance validation.
  - Instant thermal/A5 cash receipt generation.
- **Daily Pigmy / Sanchay Counter Entry**:
  - Bulk grid entry screen for Cashier to enter daily collections brought by field collectors (enter Account No + Amount, instant batch post).

---

### Phase 2: v1.5 — Term Deposits (RD, FD, MIS) & Loan Management (LMS)
*Objective: Full automation of fixed investment schemes and loan lifecycle.*

#### 1. Term Deposits Management
- **Recurring Deposit (RD)**:
  - Create RD (Tenures: 6, 12, 24, 36, 60 months; installment: ₹500, ₹1,000, etc.).
  - Monthly installment collection desk.
  - Late fee / penalty calculation for overdue installments.
  - Premature closure calculator (applies reduced interest rate) & Maturity payout.
- **Fixed Deposit (FD)**:
  - Tenures from 3 months to 5 years (Quarterly compounded or Simple interest).
  - Printable FD Bond / Certificate with society seal layout.
  - Maturity payout or auto-renewal option.
- **Monthly Income Scheme (MIS)**:
  - Monthly interest accrual calculation and auto-credit to Member's Savings Account.

#### 2. Loan Management System (LMS)
- **Loan Products**:
  - **Personal / Surety Loan**: Requires 2 existing members as guarantors (system validates guarantor eligibility).
  - **Loan Against Deposit (LAD)**: Instant loan against FD/RD (up to 80–90% of deposit balance, no external guarantor needed).
  - **Emergency / Festival Loan**: Short-tenure micro loan.
- **Loan Origination & Disbursement**:
  - Loan application, document checklist, and approval workflow.
  - Direct cash payout or credit to member's savings account.
  - Deduction of processing fee / share deduction at source.
- **EMI & Repayment Desk**:
  - Reducing Balance (Diminishing) or Flat EMI calculator with amortization schedule.
  - Counter EMI collection: Breaks down received cash into **Penalty -> Interest Due -> Principal Due**.
  - Part-payment and advance payment adjustments.
  - Loan Foreclosure calculator and No-Dues Certificate (NOC) PDF generation.
- **NPA & Overdue Tracker**:
  - DPD (Days Past Due) tracking (0–30, 31–60, 61–90, 90+ days NPA).
  - Printable Overdue Notices and Guarantor Demand Letters with one click.

---

### Phase 3: v2.0 — Double-Entry Accounting, Cash Book & Passbook Printing
*Objective: Built-in society accounting engine ensuring every transaction generates valid accounting vouchers.*

#### 1. Automatic & Manual Voucher System
- **Auto-Voucher Generation**:
  - Cash Deposit -> Auto Debit `Cash in Hand`, Credit `Member Savings Deposit A/c`.
  - Loan Disbursement -> Auto Debit `Loan A/c`, Credit `Cash in Hand / Bank A/c`.
  - Loan EMI -> Auto Debit `Cash in Hand`, Credit `Interest Received A/c` & `Loan Principal A/c`.
- **Manual Voucher Entry**:
  - Cash Receipt Voucher (CRV), Cash Payment Voucher (CPV).
  - Bank Receipt/Payment (BRV/BPV) for cheque/NEFT entries.
  - Journal Voucher (JV) for adjustments and contra entries.

#### 2. Financial Statements & Registers
- **Day Book / Daily Cash Book**: Opening cash, all receipts, all payments, closing cash balance.
- **Bank Book**: Reconciliation of society bank accounts.
- **General Ledger**: Account-wise drilled down statements.
- **Trial Balance**: Real-time balanced debit/credit view.
- **Income & Expenditure (P&L)**: Society operational profit/loss.
- **Balance Sheet**: Standard Cooperative Format (Liabilities: Share Capital, Deposits, Reserves vs Assets: Cash, Bank, Loans Outstanding, Furniture/Equipments).
- **Day-End (EOD) Cash Close**: Cashier counts physical cash denominations (₹500, ₹200, ₹100, etc.), compares with system cash balance, and marks Day Closed.

#### 3. Member Passbook Printing Engine
- Continuous print view or page-by-page layout.
- Configurable starting line index (e.g. start printing from line 14 on page 2).
- Supported on standard inkjet/laser printers and dedicated passbook printers.

---

### Phase 4: v2.5 — Agent Management, Dividend Payout & Annual Audit Module
*Objective: Handle collector commissions, annual general meeting (AGM) dividend distribution, and regulatory exports.*

#### 1. Field Agent / Pigmy Collector Module
- Register field collectors / pigmy agents.
- Assign members/areas to agents.
- Monthly commission auto-calculation (% of daily deposit collection / recovery).
- Commission payout voucher generation with TDS tracking (Section 194H if applicable).

#### 2. Annual Dividend & Reserve Fund Engine
- Calculate annual dividend on member paid-up share capital (e.g., 9% dividend approved in AGM).
- Dividend payout options: Direct Cash Voucher or Auto-credit to Savings Account.
- **Statutory Reserve Allocations**:
  - Transfer 25% of Net Profit to Statutory Reserve Fund.
  - Transfer 10% to Bad Debt Reserve.
  - Transfer 1% to Cooperative Education Fund.

#### 3. Audit & Statutory Compliance Reports
- Form 15G / Form 15H tracker for TDS exemption on deposit interest.
- Interest certificate generation for members.
- Annual General Meeting (AGM) Member Voting List (filtering out defaulting members).
- Registrar of Cooperative Societies (RCS) standard annual filing reports (Excel/PDF).

---

## 4. MongoDB Data Schema (Mongoose Models)

### Core Collections Structure

```
+------------------------------------------------------------------------------------+
|  1. MemberSchema                                                                   |
|     - memberNo (String, Unique, Index) e.g., "M-001"                              |
|     - personal: { name, fatherName, phone, email, dob, address }                  |
|     - kyc: { aadhaarNo, panNo, photoUrl, signatureUrl, kycStatus }                |
|     - nominee: { name, relation, age, phone }                                      |
|     - sharesCount: Number, status: "ACTIVE" | "INACTIVE"                          |
+------------------------------------------------------------------------------------+
                                         | 1:N
                                         v
+------------------------------------------------------------------------------------+
|  2. DepositAccountSchema                                                           |
|     - accountNo (String, Unique) e.g., "SB-1001", "RD-2001", "FD-3001"            |
|     - memberId (Ref: Member)                                                       |
|     - type: "SAVINGS" | "RECURRING" | "FIXED" | "PIGMY"                            |
|     - balance: Number                                                              |
|     - config: { interestRate, tenureMonths, installmentAmount, maturityDate }     |
|     - status: "ACTIVE" | "CLOSED" | "MATURED"                                      |
+------------------------------------------------------------------------------------+
                                         | 1:N
                                         v
+------------------------------------------------------------------------------------+
|  3. DepositTransactionSchema                                                       |
|     - transactionNo: String, Unique                                                |
|     - accountId (Ref: DepositAccount), memberId (Ref: Member)                      |
|     - type: "DEPOSIT" | "WITHDRAWAL" | "INTEREST_CREDIT" | "PENALTY"               |
|     - amount: Number, balanceAfter: Number                                         |
|     - paymentMode: "CASH" | "BANK_TRANSFER"                                        |
|     - cashierId (Ref: User), voucherId (Ref: Voucher)                              |
+------------------------------------------------------------------------------------+

+------------------------------------------------------------------------------------+
|  4. LoanAccountSchema                                                              |
|     - loanNo (String, Unique) e.g., "LN-5001"                                      |
|     - memberId (Ref: Member)                                                       |
|     - guarantors: [{ memberId, name, phone }]                                      |
|     - type: "PERSONAL" | "DEPOSIT_LOAN" | "EMERGENCY"                             |
|     - principalAmount: Number, interestRate: Number, tenureMonths: Number          |
|     - calculationMethod: "REDUCING_BALANCE" | "FLAT"                               |
|     - emiAmount: Number, outstandingPrincipal: Number                              |
|     - status: "ACTIVE" | "CLOSED" | "NPA"                                          |
|     - emiSchedule: [{ emiNo, dueDate, principal, interest, total, status }]        |
+------------------------------------------------------------------------------------+

+------------------------------------------------------------------------------------+
|  5. AccountingVoucherSchema (Double-Entry General Ledger)                          |
|     - voucherNo: String, Unique, date: Date                                        |
|     - voucherType: "CRV" | "CPV" | "BRV" | "BPV" | "JV"                            |
|     - entries: [{                                                                  |
|         ledgerHead: String (e.g. "Cash in Hand", "SB Deposits", "Interest Earned")|
|         debit: Number, credit: Number                                              |
|       }]                                                                           |
|     - narration: String, createdBy: Ref: User                                      |
+------------------------------------------------------------------------------------+
```

---

## 5. UI / UX Design & Navigation Structure

Built with clean TailwindCSS + shadcn/ui components:

1. **Dashboard Home**:
   - Total Active Members (e.g., 342 / 500).
   - Today's Cash in Hand & Bank Balance.
   - Today's Total Collections (Pigmy + RD + EMI + Savings).
   - Overdue Loans Alert Widget.
2. **Member Desk**:
   - Member List (with fast search by name, phone, member ID).
   - New Member Registration Form (with live webcam/photo upload & Aadhaar/PAN fields).
   - Member 360 Detail View & Share Certificate PDF print.
3. **Cashier / Counter Operations**:
   - Single-screen Quick Deposit / Withdrawal.
   - Pigmy Daily Batch Collection Grid.
   - Thermal Receipt Modal (Auto-triggers print dialog).
4. **Loan Desk**:
   - Loan Application & Guarantor Selector (auto-checks guarantor loans & default status).
   - EMI Amortization Schedule Viewer.
   - Loan Recovery / EMI Collection Counter.
   - Defaulter List & Notice Generation.
5. **Accounts & Day Book**:
   - Real-time Cash Book & Day Book.
   - Journal / Voucher Entry Modal.
   - Trial Balance, P&L, Balance Sheet.
   - EOD (End of Day) Cash Verification & Day Close.
6. **Reports & Exports**:
   - Passbook Print Utility.
   - Excel export for Member List, Deposit Register, Loan Ledger.
   - Statutory Audit Reports.

---

## 6. Implementation Milestones

| Milestone | Deliverables | Estimated Time |
| :--- | :--- | :--- |
| **M1: Project Setup & Auth** | Next.js project init, MongoDB connection, Auth, Admin Layout & Navigation | Day 1–2 |
| **M2: Member & Share Desk** | Member registration, KYC, Share allocation, 360° profile, Share Certificate PDF | Day 3–5 |
| **M3: Savings & Pigmy Desk** | Savings accounts, Deposit/Withdrawal counter, Thermal Receipt print, Pigmy Bulk Entry | Day 6–8 |
| **M4: RD, FD & MIS Modules** | RD creation, monthly installments, FD bonds, MIS payouts, maturity calculations | Day 9–11 |
| **M5: Loan Management System** | Loan application, Reducing/Flat EMI engine, EMI counter collection, NPA tracker | Day 12–15 |
| **M6: Accounting & Reports** | Auto-vouchers, Cash/Day Book, Balance Sheet, Passbook printer, Excel/PDF exports | Day 16–18 |
| **M7: Polish, Testing & Deployment** | Final testing with 500 mock member records, role checks, local/cloud setup | Day 19–20 |

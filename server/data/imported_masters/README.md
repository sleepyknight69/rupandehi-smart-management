# Imported Master Lists from BUSY Accounting Software

This directory contains clean, standalone physical master records exported from the BUSY Accounting Software database backup (`sat\DATA.ZIP` -> `db12082.bds` / Fiscal Year 2082 B.S.) for **New Rupandehi Books and Stationers**.

## Master Record Summary

| Master Entity | Records Count | JSON File | CSV File | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Items Master** | **582** | [`items.json`](./items.json) | [`items.csv`](./items.csv) | All school textbooks, reference books, curriculum, and publication titles. Mapped with Publisher, MRP, Selling Price, Purchase Price, and Unit (Pcs/Units). All items tax-exempt as per Nepal VAT Act Schedule 1. Starting stock: 0.00. |
| **Accounts Master** | **447** | [`accounts.json`](./accounts.json) | [`accounts.csv`](./accounts.csv) | 395 Sundry Debtors (Customer Bookstores & Schools across Rupandehi, Bhairahawa, Butwal, Kapilvastu, Palpa, Gulmi, Arghakhanchi), 10 Sundry Creditors (Publishers), 25 Administrative/Operating Expense Ledgers, and Bank/Cash Ledgers. Mapped with Address, Station, PAN Number, Tel, Mobile, Contact Person. Opening balance: 0.00 NPR. |
| **Item Groups** | **26** | [`item_groups.json`](./item_groups.json) | [`item_groups.csv`](./item_groups.csv) | Hierarchical item categories and publishers (Dreamland Publication, Ashish Book House, Airawati Prakashan, Sikshya Sewa, Loksewa, Sahitya, Milestone, Goodwill, etc.). |
| **Account Groups** | **29** | [`account_groups.json`](./account_groups.json) | [`account_groups.csv`](./account_groups.csv) | Complete chart of accounts tree with strict financial natures (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`) and parent-child hierarchy. |
| **Units of Measure** | **8** | [`units.json`](./units.json) | [`units.csv`](./units.csv) | Pcs., Units, Dozen, Kgs., Gms., Metre, Tonne, N.A. |

## Financial Data Isolation
As requested, all transactional and previous financial history (previous sales vouchers, purchase vouchers, invoices, opening ledger balances, and opening stock balances) has been excluded. All balances and stocks start fresh from `0.00` for the current fiscal year (`2082/83 BS`).

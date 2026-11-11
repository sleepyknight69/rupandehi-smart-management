# Master Lists & Directory (BUSY + Restored Masters)

This directory contains master records exported from BUSY Accounting Software combined with all previously registered accounts and items for **New Rupandehi Books and Stationers**.

## Master Record Summary

| Master Entity | Records Count | JSON File | CSV File | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Items Master** | **586** | [`items.json`](./items.json) | [`items.csv`](./items.csv) | All school textbooks, reference books, curriculum, and publication titles (Dreamland, Ashish Book House, Airawati, Sikshya Sewa, Heritage, Pioneer). Includes restored items (`Physics Grade 11`, `Pioneer Chemistry`, `pio bio`, `Pioneer Biology - 11`). |
| **Accounts Master** | **454** | [`accounts.json`](./accounts.json) | [`accounts.csv`](./accounts.csv) | Includes 400+ Sundry Debtors (Customer Bookstores & Schools across Rupandehi, Bhairahawa, Butwal, Kapilvastu, Palpa, Gulmi, Arghakhanchi), Sundry Creditors (Publishers), Bank and Cash accounts, plus restored accounts (`Lumbini Pustak Pasal`, `Tilottama Books`, `Bahumukhi Pustak Pasal`, `Dreamland Publication`, `Nepal Bank`, `Everest Bank`). |
| **Item Groups** | **26** | [`item_groups.json`](./item_groups.json) | [`item_groups.csv`](./item_groups.csv) | Hierarchical item categories and publishers (Dreamland, Ashish, Airawati, Sikshya Sewa, Loksewa, Sahitya, Milestone, Goodwill, etc.). |
| **Account Groups** | **29** | [`account_groups.json`](./account_groups.json) | [`account_groups.csv`](./account_groups.csv) | Chart of accounts hierarchy with financial natures (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`). |
| **Units of Measure** | **8** | [`units.json`](./units.json) | [`units.csv`](./units.csv) | Pcs., Units, Dozen, Kgs., Gms., Metre, Tonne, N.A. |

## Physical Database & Invoices
All master records along with original invoices, payment vouchers, and opening balances are active in [`server/data/rsm.db`](../../server/data/rsm.db) (465 accounts and 599 items total).

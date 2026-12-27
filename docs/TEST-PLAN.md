# Test Plan

| ID | Scenario | Expected |
|---|---|---|
| TR-001 | Employee creates travel | DRAFT created |
| TR-002 | End date before start date | 400 validation |
| TR-003 | Add positive expense | Expense saved |
| TR-004 | Zero/negative amount | Rejected |
| TR-005 | Upload JPEG/PNG/WebP | Normalized receipt saved |
| TR-006 | Upload unsupported file | Rejected |
| TR-007 | Submit without receipt | Rejected |
| TR-008 | Finance-only approval by Finance | APPROVED |
| TR-009 | Manager-finance approval by Manager | MANAGER_APPROVED |
| TR-010 | Manager-finance approval by Finance | APPROVED |
| TR-011 | Employee accesses another employee travel | 403 |
| TR-012 | PDF with 5 receipts, 4 per page | 2 evidence pages |
| TR-013 | PDF 2-up / 6-up | Correct grid |
| TR-014 | Finance marks approved request paid | PAID |
| TR-015 | Employee edits paid request | Rejected |

# API Contract

All endpoints are prefixed with `/api`. Protected routes require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| POST | /auth/login | Public | Login |
| GET | /travels | All | List visible requests |
| POST | /travels | Employee | Create travel |
| GET | /travels/:id | Authorized | Detail |
| POST | /travels/:id/expenses | Employee owner | Add expense |
| POST | /expenses/:id/receipts | Employee owner | Upload image receipts |
| POST | /travels/:id/submit | Employee owner | Submit |
| POST | /travels/:id/approve | Manager/Finance | Approve current stage |
| POST | /travels/:id/request-revision | Manager/Finance | Return for correction |
| POST | /travels/:id/mark-paid | Finance | Mark paid |
| GET | /travels/:id/pdf?perPage=4 | Authorized | Generate PDF |

## Create travel
```json
{
  "destination": "Semarang",
  "purpose": "Site visit",
  "startDate": "2026-12-27",
  "endDate": "2026-12-29",
  "approvalMode": "MANAGER_FINANCE"
}
```

## Add expense
```json
{
  "category": "MEAL",
  "expenseDate": "2026-12-27",
  "merchant": "Restaurant",
  "description": "Lunch",
  "amount": "125000"
}
```

## Upload
Multipart form-data field `files`, up to 10 image files per request.

## PDF
`GET /api/travels/{id}/pdf?perPage=2|4|6`

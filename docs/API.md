# API Contract

All endpoints are prefixed with `/api`. Everything except login, setup and health requires the session cookie set by login (HttpOnly, SameSite=Strict) and only reaches your own data; anything else returns 404.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /health | Checks database, photo storage and PDF; 503 when one fails (public) |
| POST | /auth/setup | Creates the first account with `SETUP_CODE`; works once (public) |
| POST | /auth/login | Login (public, 10 attempts per minute per address) |
| POST | /auth/logout | Logout (public) |
| GET, PATCH | /profile | Employee details for the claim form |
| GET, POST | /travels | List or create trips |
| GET, PATCH, DELETE | /travels/:id | Read, edit or delete a trip |
| POST | /travels/:id/expenses | Add an expense |
| PATCH, DELETE | /expenses/:id | Edit or delete an expense |
| POST | /expenses/:id/receipts | Upload receipts: multipart field `files`, up to 10 images of 8 MB, JPEG/PNG/WebP |
| GET | /receipts/:id/file | View a receipt; `?thumb=1` returns a 240 px square |
| DELETE | /receipts/:id | Delete a receipt |
| GET | /travels/:id/pdf?perPage=2\|4\|6 | Claim form and receipts as PDF (default 4 per page) |
| GET | /travels/:id/xlsx | Claim form as Excel |
| GET | /backup | ZIP with all your data and photos, streamed |

Trip: `{"destination":"Semarang","purpose":"Site visit","startDate":"2026-12-27","endDate":"2026-12-29"}`

Expense: `{"category":"MEAL","expenseDate":"2026-12-27","merchant":"Restaurant","description":"Lunch","amount":"125000"}`. `merchant` and `quantity` are optional. `category` is `TRANSPORT`, `HOTEL`, `LOCAL_TRANSPORT`, `MEAL`, `LAUNDRY` or `FUEL`; `quantity` means nights, days or litres.

Optional trip fields for the claim form: `origin`, `startTime` and `endTime` (`HH:mm`), `travelType` (`WITHOUT_BREAKFAST` or `WITH_BREAKFAST`), `requestNo`, `notice`, `notes`, and the daily caps `mealCap` and `laundryCap`.

Trips include `claim`: the amounts after the caps. A daily cap times the days of the trip is one budget for the whole trip.

Status is a personal note, not an approval: `PATCH /travels/:id` with `{"status":"DRAFT|SUBMITTED|PAID"}`, in any direction.

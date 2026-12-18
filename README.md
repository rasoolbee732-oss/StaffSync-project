# StaffSync - Human Resource Management System (MERN)

## Requirements
- Node.js 22 or later
- MongoDB running locally (MongoDB Community Server) or a free MongoDB Atlas cluster

## Run it

**1. Backend**
```bash
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
```
Open `.env`, set `MONGO_URI`, and set `JWT_SECRET` to a long random string. You can generate one with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
```bash
npm run seed
npm run dev                 # http://localhost:5000
```

**2. Frontend** (second terminal)
```bash
cd client
npm install
npm run dev                 # open http://localhost:5173
```

## Demo accounts (password: `Password@123`)
| Role | Email |
|---|---|
| Admin | admin@staffsync.test |
| HR | hr@staffsync.test |   

| Manager | manager@staffsync.test |
| Employee | employee@staffsync.test |

These are for local demos only. Do not seed them on a public server.

## Who can do what
| Feature | Admin | HR | Manager | Employee |
|---|---|---|---|---|
| Roles, deactivate, reset password | Yes | No | No | No |
| Add and edit employees, departments | Yes | Yes | No | No |
| Reports and CSV export | Yes | Yes | No | No |
| Approve leave, assign shifts, review performance | Anyone else | Anyone else | Own team | No |
| Add salary records | Anyone else | Anyone else | No | No |
| Post announcements | Yes | Yes | Yes | No |
| Own attendance, leave, salary, shifts, profile | Yes | Yes | Yes | Yes |

Self-registration always creates an **Employee** account.

## REST API (all under `/api`)
| Route | Methods |
|---|---|
| `/auth/register`, `/auth/login` | POST |
| `/auth/me` | GET, PUT |
| `/users`, `/users/:id` | GET, POST, PUT |
| `/users/directory`, `/users/options` | GET |
| `/departments`, `/departments/:id` | GET, POST, PUT, DELETE |
| `/attendance`, `/attendance/check-in`, `/attendance/check-out` | GET, POST |
| `/leaves`, `/leaves/:id/review`, `/leaves/:id/cancel` | GET, POST, PUT |
| `/payroll`, `/payroll/:id/paid` | GET, POST, PUT |
| `/shifts`, `/shifts/:id` | GET, POST, DELETE |
| `/performance` | GET, POST |
| `/announcements`, `/announcements/:id` | GET, POST, DELETE |
| `/notifications`, `/notifications/read-all` | GET, PUT |
| `/dashboard`, `/reports`, `/reports/csv` | GET |
| `/external/holidays`, `/external/quote`, `/external/convert` | GET |

## Database collections
`users`, `departments`, `attendances`, `leaves`, `payrolls`, `shifts`, `reviews`, `announcements`, `notifications`
(see `server/src/models.js`)

## External APIs
- Holidays: Nager.Date. If it has no data for your country, a short built-in list of India's fixed national holidays is shown.
- Currency: open.er-api.com
- Quotes: ZenQuotes

## Tests
```bash
cd server
npm test
```
By default this downloads a temporary in-memory MongoDB on the first run. To use your own server instead, set `TEST_MONGO_URI`.
The tests erase the `staffsync_test` database.

## Current limits
- One shift per employee per day; shift and salary records have no edit screen.
- Attendance has no manual correction by HR, and leave balances are not tracked.
- Lists show the latest 200 to 500 records without pagination.
- The login token is kept in browser local storage, which is fine for a project demo.

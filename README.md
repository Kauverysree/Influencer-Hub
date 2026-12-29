# Influencer Hub

An app for an agency that connects influencers with brands. It has a public website, an office app, a login for influencers and a login for brands. Everything between the two goes through the office. Payments are only tracked here: no money moves through the app.

## Start it on your laptop

1. Open this folder and double-click **Start Influencer Hub**.
2. The first time takes a few minutes and needs internet. If Node.js is missing, the download page opens. Install it, then double-click again.
3. Your browser opens. Create the super admin login. This one is yours.
4. Leave "Fill the app with sample data" on for a first look.

Keep the black window open while you use the app. Close it to stop.

## Test logins (only if you added sample data)

| Who | Email | Password |
|---|---|---|
| Super admin | superadmin@example.com | Super@2026 |
| Admin (the agency owner) | admin@example.com | Admin@2026 |
| Influencer | influencer@example.com | Influencer@2026 |
| Brand | brand@example.com | Brand@2026 |

The sign-in page also lists the admin, influencer and brand logins, with a "Use" button, while the app runs on your own computer. The super admin login is not listed there: type it by hand.

**These passwords are written here, so anyone could know them.** Before real use: **Setup > Settings > Sample data > Remove sample data**. Your own super admin login stays.

The test logins stop working by themselves once the app is online.

New influencers and brands sign up at **Sign in or sign up** on the website. You approve each one before they can sign in.

## Where things are

| I want to | Go to |
|---|---|
| Add, change, show, hide or delete influencers | Influencers |
| Add many influencers from Excel | Influencers > Add from Excel |
| Send a brand a few chosen profiles | Shortlists |
| Read what a brand asked for, set the price and send it to the influencer | Requests |
| Write to a brand or an influencer | Messages |
| Follow the work, the posts and the payments of one job | Campaigns |
| Record a payment, change a payment status, see who still owes | Payment tracking |
| See totals and charts for any period | Dashboard and Reports |
| See who did what | Setup > Activity |
| Find anything | The search box on top. REQ, CMP and TXN numbers work too |
| Change the logo and the colours of the office app | Setup > Website > Name, logo and colours |
| Change the photos, sentences and sections of the website | Setup > Website. An empty photo shows a coloured block with a label |
| Hide Instagram names and links from brands | Setup > Website > Instagram names and links |
| Read an enquiry from the website | Brands: Requests. Influencers: Influencers, waiting for approval |
| Change the choices in any dropdown | Setup > Master data |
| Add a new question to a form | Setup > Extra fields |
| Give someone a login | Open the influencer or brand > Login. For staff: Logins and roles |
| Decide what each role can do, or switch off a module | Logins and roles > Roles, and Settings > Modules (super admin only) |
| Get back something deleted | Setup > Bin |

## How a request goes

1. A brand picks an influencer and sends a request. Only the office sees it.
2. The office approves it with two prices: what the brand pays and what the influencer gets. It can also ask the brand a question or reject it.
3. The influencer sees the work and their own amount, then accepts or declines.
4. The office turns an accepted request into a campaign.
5. The influencer adds the post link. The office checks it, shows it to the brand, and passes the brand's answer back.

Brands and influencers cannot write to each other. Phone numbers, emails and links in a request or message to the other side are refused.

## Payment tracking

- Record a payment after it happened outside the app: date, amount, method and reference number.
- "Paid" and "Partially paid" always come from recorded payments. Nobody can set them by hand.
- After you find the payment in your bank or UPI statement, press **Check with bank** on it. The app keeps who checked it and when.
- A wrong record is crossed out, not erased.
- Statuses can be changed by the super admin, and by office roles that you give the permission "Record payments and change payment statuses".

## Who sees what

- Influencers see only their own share. They never see what the brand pays or the commission.
- Brands see only their price. They never see the commission, the influencer's share or phone numbers.
- Each influencer sees the status of their own payments. Each brand sees what it paid and still owes. Only the office sees both sides.
- The public website shows no prices or phone numbers. Instagram names and links are shown. Turn them off in **Setup > Website** if brands start to write to influencers directly.

## Keeping logins safe

- **Phone code:** open your menu (the round button with your letter) and choose **Phone code**. After that, signing in needs your password and a 6-digit code from a free app such as Google Authenticator. Online, every office login must have it. Save the backup codes it shows you.
- **Lost phone:** use a backup code. If those are gone too, another office person with permission opens **Logins and roles** and presses **Reset phone code**.
- **Passwords:** 12 characters for the office, 8 for influencers and brands. Common passwords are refused.
- **Forgot password:** the sign-in page has a link for it. The office gets a notice and makes a new password in **Logins and roles**.
- **Super admin locked out:** close the app and double-click **Super admin forgot password**.
- **Wrong passwords:** ten wrong tries pause that login for 15 minutes. A phone or computer that signed in before is counted apart, so a stranger who keeps guessing cannot lock you out.

## Privacy page

A first version is written for you at **Setup > Website > Pages > Privacy**. Read it, correct it, and have a lawyer check it before real people sign up. Everyone who signs up must agree to it, and the date is saved.

## Back up

Close the app and double-click **Back up data**. Everything is in the `data` folder. Do not delete that folder.

## What it does not do yet

- WhatsApp opens with the message typed. A person still presses send.
- No money moves through the app. You only mark what was paid. It stores no bank, UPI, PAN, GST or card details, and makes no invoices.
- Follower counts are typed in, not read from Instagram.
- There are no automatic emails. Notices show up inside the app.
- Screens are in English only.

## For the developer who puts it online

- Next.js, TypeScript, Drizzle, Better Auth, Tailwind. PostgreSQL in production; the same tables run on PGlite when `DATABASE_URL` is empty.
- Copy `.env.example` to `.env`, fill it in, then `docker compose up -d --build`. It starts the app, PostgreSQL, Redis, a nightly backup and Caddy, which gets the HTTPS certificate and writes `X-Forwarded-For`, which the sign-in limiter uses.
- Tables are created and updated on start from the `drizzle` folder. After changing `src/db/schema.ts`, run `npm run db:generate`.
- Super admin locked out on the server: `docker compose exec app npx tsx scripts/reset-password.ts` makes a new password. Add `--phone` when the phone with the code is lost.
- Uploaded photos are saved in `DATA_DIR/uploads`. Several copies of the app on one server share that folder. For copies on different servers, put it on shared storage first.
- **Backups:** `deploy/backup.sh` saves the database and the photos every night into `backups` and keeps 14 days. Copy that folder to another place too. To put one back: stop the app, then `docker compose run --rm --entrypoint sh backup /deploy/restore.sh /backups/hub-DATE`.
- **Redis** is optional. With `REDIS_URL`, all copies of the app share one cache and one set of sign-in limits. Without it, one copy uses its own memory and the database. **Two or more copies need Redis**, or one copy can show a page that is up to a minute old after a save on the other. When Redis stops, the app carries on without it. Sessions stay in the database, so a blocked login stops at once.
- **More visitors:** `docker compose up -d --scale app=2`. Every copy needs the same `AUTH_SECRET`. All copies together must open fewer database connections (`DATABASE_POOL`, 10 each) than PostgreSQL allows, usually 100.
- **Is it running?** `/api/health` answers 200 when the app can reach its database, 503 when not. Point a free monitor at it.
- **Log:** one line of JSON for each problem. It never holds the values of a failed save, such as names or phone numbers. The reference on an error page is the `digest` in the log.
- **Cleaning:** once a day the app removes old sign-in tries, ended sessions, read notices older than 180 days, and photos that nothing has used for a week.
- Run one copy of the app per agency, each with its own database. Money rules are in `src/lib/money.ts`; `npm test` checks them. What influencers and brands may see is built in `src/lib/portal-data.ts`.
- Change `version.txt` with every release, so the laptop start file rebuilds the screens.

## For the developer

- `npm run check` runs every check: types, code rules, formatting, unit tests, build, and the browser tests in `tests/`. `npm run test:server` starts two copies on a real PostgreSQL and Redis and needs `TEST_DATABASE_URL` and `redis-server`; without them it is skipped. `npm run test:load -- http://localhost:3000 100 60` lets 100 made-up people use a test copy for a minute.
- Where things are: `src/actions` is every button that saves, one file for each part. `src/lib` holds the rules (`money.ts`, `flow.ts`), what each side may see (`portal-data.ts`, `public-people.ts`), the form questions (`forms.ts`) and the plumbing (`cache.ts`, `redis.ts`, `limits.ts`, `logger.ts`). Every save goes through `run()` in `action.ts`, which checks the login and the permission and clears the cache.
- The browser tests use the Chrome or Edge on your computer and their own empty data folder, so real data is never touched.
- Online, set `APP_URL`, `AUTH_SECRET` and `SETUP_CODE` (see `.env.example`). Keep `AUTH_SECRET` safe: the phone codes are locked with it, so changing it means everyone sets up the phone code again.
- For testing only: `SKIP_PHONE_CODE` lists office logins (emails, separated by commas) that need no phone code online. Remove it before real data goes in.
- The web server in front must add the visitor's address to `X-Forwarded-For`. Only the last entry is trusted.
- The changes are saved in Git. `v1.2.0` is the version with invoices, tax and bank details, and `v1.3.0` is the one before the redesign.

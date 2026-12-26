# Legal pages of the hosted service

The privacy policy, terms of service and consumer health data policy of the hosted IronVane are in
`frontend/src/lib/cloud/legal-text.js`. The owner approved the wording on 2026-12-22: operator Soren
Sadr as an individual, accounts in the United States only, Delaware law, free at launch. **A lawyer has
not reviewed them, and they must not go live before that.**

## What decides whether they show

The build variable `VITE_LEGAL_EFFECTIVE`, in Cloud builds only:

| Value | Result |
|---|---|
| not set | No pages and no links. Production today. |
| `draft` | Pages and links, each page marked as not in force. For staging. A production release build refuses it. |
| a date, `2027-01-31` | Pages in force from that date. The build fails while a `[LAWYER: ...]` or `[CONFIRM: ...]` mark is left in the text. |

## Before they go live

1. A lawyer answers every `[LAWYER: ...]` mark. Outside the text, also: is a separate consent for health
   data needed at sign-up (the app has none), does the FTC Health Breach Notification Rule apply,
   should a company run the service instead of a person, and what should happen for new and existing accounts
   until the pages are in force?
2. The owner checks both `[CONFIRM: ...]` marks on the live server: IP logging (`AUDIT_IP`) is off, and
   member sharing and trainer access are off. Read on 2026-12-23: the live API has none of the settings that
   turn these on (`AUDIT_IP`, `LIBRARY`, `TRAINERS`), and all three are off by default. The marks stay in the text
   until its final edit. Look at the names once more on the release day, in Render > `ironvane-api` > Environment,
   along with any linked environment group.
3. Change the text, delete the marks, then set `PRODUCTION_LEGAL_EFFECTIVE` to the date
   ([CLOUDFLARE-RELEASES.md](../deployment/CLOUDFLARE-RELEASES.md)).
4. Once the pages are live, the owner turns sign-ups on again: Supabase > Authentication > Sign In / Providers >
   **Allow new users to sign up**. They have been off since 2026-12-25. Until then someone who tries to create an
   account reads "Something went wrong. Try again." in the live version. The next release says that new accounts
   are paused.

Before Pro goes on sale the terms need a section on price, renewal and refunds.

## Facts to correct in the text

On 2026-12-25 the text was compared with the code of `f12f432d`, and nothing in the table below changed up to `ef5a8da2`. The text is unchanged, because the owner approved it and a lawyer is still to review it.
The packet for the lawyer lists these points. Whoever puts the answers into the text must cover them too:

| Point | What the app does |
|---|---|
| Changes by connected apps, "Up to 90 days" | **Wrong.** 90 days is the detailed log (`api/token-activity.js`). Connections and changes also go into the sharing log, 365 days unless `SHARE_LOG_DAYS` says otherwise (`api/share-log.js`), and old entries are only removed when that log is next used |
| Display name collected at sign-up | **Wrong.** It is optional and comes later. Without one the server uses the part of the email address before the @ (`api/oidc/accounts.js`) |
| Health data | Left out: blood pressure, pulse, body fat, resting heart rate, heart rate variability, sleep, steps, activities with heart rate and calories, sauna and similar sessions, daily ratings of sleep, energy, soreness and stress, height, sex, activity level, water |
| "We never ask for a birth date" | True, but year of birth and sex are optional questions and are synced |
| Plan questions | Pregnancy or a recent birth, sore areas and a doctor's limits can be asked. Used on the device, not saved |
| Categories of connected apps | Body weight or measurements include height, year of birth, sex and activity level; measurements include heart rate, sleep and steps; workouts include activities (`api/tokens.js`) |
| Render | Also holds the account name, verified email address, account id, push addresses and logs |
| Browser storage | Also the sign-in session, photos and videos, and a WebDAV password |
| Not mentioned | Gym membership codes are synced; a shared routine link contacts opengym.ch; the contact address is a Gmail address; copies of the training data on the owner's computer are deleted by hand |

Not checked: how long the hosts keep their own logs, and the regions of Supabase and Resend.

## Accounts in the United States only

Sign-up asks the person to say that they live in the United States. It is their own word: nothing looks
up an IP address, and the sign-in service itself does not check it.

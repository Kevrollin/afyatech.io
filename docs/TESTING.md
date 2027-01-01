# Test plan and results

A test counts as passed here only if it was really run. What has not been tested yet is listed under [Still open](#still-open).

All tests use invented people and numbers. No real patient data was used at any time.

## Levels of testing

| Level | Folder | What it tests | Command |
| --- | --- | --- | --- |
| Rules | `tests/unit` | SMS engine, provider, reminder rules, phone numbers, dates. No network, no database. | `npm test` |
| Database | `tests/db` | The real migrations in a PostgreSQL inside the test: access rules, consent, reminders, content | `npm test` |
| Interface | `tests/ui` | Pages and components, with an imitated backend | `npm test` |
| Hosted backend | `tests/live` | The real Supabase project: sign-in, access, functions, callbacks, live updates | `npm run test:live` |
| Complete workflows | `tests/e2e` | The production build in a real browser, with the real backend | `npm run test:e2e` |
| Speed | `scripts/measure.ts` | Response times against the targets | `npm run measure` |

Further checks: `npm run lint` (code style), `npm run typecheck` (types of the dashboard, scripts and tests), `npm run typecheck:functions` (types of the Edge Functions with Deno), `npm run build`.

`npm test` needs nothing but the installed packages. The other three need the `.env` file and an internet connection. They use the published health texts of the demonstration (`npm run demo:seed`), create their own clinics, accounts and mothers in the project, and remove them at the end. If a run is cut off, the next one cleans up after it. The demonstration records are not touched.

The browser tests use Edge, which is part of Windows. Another browser is chosen with the variable `E2E_BROWSER`: `chrome`, or `firefox`, `webkit` and `chromium` after `npx playwright install <name>`.

They normally open `http://localhost:4173`, where browsers offer more than at other addresses without https. The variable `E2E_URL` names another address, for example the one that [a phone in the same Wi-Fi](DEMO_GUIDE.md#trying-a-change-on-a-phone-before-it-is-published) uses, or the published site. Leave out the tests that type a password there (`access.spec.ts`, and one in `administration.spec.ts`).

If no test starts and the message says "failed to find the current suite", the terminal has opened the folder with a small drive letter (`c:\`). Type `cd C:\` followed by the rest of the path, with a capital letter, and start again.

## Results

Environment: Windows 11, Node.js 24.22, the hosted Supabase project "afyatech" (PostgreSQL 17, region eu-west-1), the production build of the dashboard.

| Check | Date | Result |
| --- | --- | --- |
| `npm run lint` | 1 Jan 2027 | No findings |
| `npm run typecheck`, `npm run build` | 1 Jan 2027 | No errors |
| `npm run typecheck:functions` | 1 Jan 2027 | No errors in the 7 functions |
| `npm test` | 1 Jan 2027 | 347 of 347 passed (180 rules, 84 database, 83 interface) |
| `npm run test:live` | 1 Jan 2027 | 25 of 25 passed |
| Conversations through the real Africa's Talking Sandbox | 1 Jan 2027 | 11 messages in, 13 out, all as expected. The sandbox reported none as delivered. [Record](AFRICAS_TALKING_SETUP.md#test-record) |
| `npm run test:e2e` | 1 Jan 2027 | 105 passed in Edge, none failed. 1 skipped on the computer size, because it concerns the menu of small screens. The phone size was tested at the address for [phones in the same Wi-Fi](DEMO_GUIDE.md#trying-a-change-on-a-phone-before-it-is-published), the others on `localhost`. For the other browsers, see [Browsers](#browsers). |
| The published site, https://afyatech-io.vercel.app (`E2E_URL`) | 1 Jan 2027 | 31 of 31 passed in Edge: the demonstration and every page on the phone size, and two workflows on the computer size. The published files contain no secret. |
| `npm run measure` | 31 Dec 2026 | All three targets met |

After the round through all browsers, three small steps followed: the functions were published, the last migration was applied, and the functions were published again with clearer reasons for failed messages. `npm run test:live` passed after each step. The hosted project matches the code.

On 1 January 2027 the dashboard was corrected for addresses without https (see [Problems that testing found](#problems-that-testing-found)). After that, `npm test` and all browser tests in Edge were repeated. The results are in the table.

## Acceptance tests of the SRS

These are the 16 scenarios of SRS section 8. All were run on 31 December 2026 in the environment above, with synthetic data.

| ID | Scenario | Expected | Actual | Evidence | Result |
| --- | --- | --- | --- | --- | --- |
| AT-001 | Valid health-worker sign-in | Enters the dashboard, sees only permitted functions and records | Overview of the own facility opens. No menu entry, page or record outside the role. | e2e/access "gets to the right page with the right one", "a health worker has no access to administration" | Pass |
| AT-002 | Protected page without signing in | Denied or sent to sign-in | Sent to sign-in. The database and all functions refuse as well. | e2e/access "only sees the sign-in page", live/access "without signing in" | Pass |
| AT-003 | Register a mother with valid fields | Saved with a unique identifier, can be viewed | Saved, record opens, found in the database | e2e/demonstration 1 | Pass |
| AT-004 | Missing or invalid data | Clear message, nothing saved | Five fields explained at once, wrong numbers refused, no request sent | e2e/demonstration 1, ui/register-mother | Pass |
| AT-005 | Record consent, then create an appointment | Both stored and linked | Consent event and appointment belong to the mother, reminder planned | e2e/demonstration 1 and 2, live/sms | Pass |
| AT-006 | MENU / ORODHA from a recognised number | Menu in the right language | MENU follows the preferred language, ORODHA gives Kiswahili | e2e/demonstration 3, live/sms, unit/engine | Pass |
| AT-007 | Option 2 | An active, approved education template | The answer is one of the published templates | e2e/demonstration 3 | Pass, with texts marked "Demonstration only". Clinical approval is open. |
| AT-008 | Unsupported command | Helpful fallback, no invented health information | Fixed text: how to use the menu, and to go to a facility if unwell | unit/engine (13 inputs that are no command), live/sms | Pass |
| AT-009 | STOP / ACHA, then a reminder | Opt-out recorded, reminder blocked | Event recorded, reminder skipped, message marked "Blocked by consent" | live/sms "runs from start to finish", unit/reminders | Pass |
| AT-010 | START / ANZA without confirmation | Stays opted out | Still opted out, so everything else stays blocked | live/sms, e2e/demonstration 4 | Pass |
| AT-011 | START / ANZA, then YES / NDIO | Reactivation recorded, messages resume | Both events recorded, the next reminder goes out | live/sms, e2e/demonstration 4 | Pass |
| AT-012 | Due reminder, scheduler runs twice | Processed once | Two runs at the same moment, five reminders, each sent once | live/sms "although two schedulers run at the same moment" | Pass |
| AT-013 | Provider failure | Failure recorded, no successful delivery shown | Status "Failed" with the reason, controlled retry, none after an unclear outcome | unit/reminders "failures", unit/africastalking, ui/messages, [sandbox record](AFRICAS_TALKING_SETUP.md#test-record) | Pass. Refusals were imitated, failed delivery reports also came from the real sandbox. |
| AT-014 | Records of another facility | Access denied | Not in lists, not by direct address, not through the interface of the database | live/access "between facilities", e2e/access "cannot find or open the record", db/access | Pass |
| AT-015 | Unknown number asks for an appointment | Nothing private, generic answer | The same neutral text for every command | live/sms "tells an unregistered number nothing", unit/engine | Pass |
| AT-016 | Status after a simulator or sandbox test | Correct and distinguishable from real delivery | Simulator: every message marked "Simulated". Sandbox: "Accepted by provider", then "Failed", as Africa's Talking reported. None "Delivered". | e2e/demonstration 3 and 5, live/sms, [sandbox record](AFRICAS_TALKING_SETUP.md#test-record) | Pass |

Passing these tests shows that the software behaves as defined. It says nothing about clinical benefit, legal approval or fitness for unsupervised use (SRS 8.1).

## Response times

The SRS asks for targets in the test plan (NFR-011). These are the targets and what `npm run measure` found on 31 December 2026, measured from the development computer over its ordinary internet connection. "95 % within" means that 95 of 100 calls were at least this fast.

| What | Calls | Median | 95 % within | Slowest | Target for 95 % | Result |
| --- | --- | --- | --- | --- | --- | --- |
| One SMS, from arrival until it is answered and stored | 36 | 0.48 s | 0.85 s | 1.19 s | 3 s | met |
| Ten mothers texting at the same moment | 30 | 0.71 s | 2.48 s | 3.08 s | 5 s | met |
| Data of a dashboard page | 40 | 0.21 s | 0.29 s | 0.30 s | 2 s | met |

At that moment the database held 32 mothers, 29 appointments and 256 messages. This is a small prototype, not a load test. With real SMS, the time that the mobile network needs is added.

## Browsers

All browser tests were run on 31 December 2026 with the same production build and the hosted project. Edge was repeated on 1 January 2027 after the last change of the dashboard, with the same result. In WebKit, only the sign-in and five main pages were opened again, at the address for phones.

| Browser | Version | Screen sizes | Result |
| --- | --- | --- | --- |
| Microsoft Edge | 159 | Laptop, tablet, phone | 105 passed, 1 skipped |
| Google Chrome | 159 | Laptop | 53 passed, 1 skipped |
| Mozilla Firefox | 162 | Laptop | 52 passed, 1 skipped, 1 passed only when it was run again |
| WebKit, the engine of Safari | 27.2 | Laptop | 53 passed, 1 skipped |

The skipped test concerns the menu of small screens and has nothing to check on a laptop.

The one test in Firefox ran into its time limit of two minutes at the start of the run, when other programs kept the computer at full load. Run again with the same build, it passed in 39 seconds.

**What this does not prove:** WebKit on Windows is not Safari itself, and "phone" means a small window of Edge. The dashboard has not been tried on a real iPhone, Mac or Android phone yet.

Screen sizes in the tests: 1366 x 768 (laptop), 820 x 1180 (tablet), 390 x 844 (phone). On each of them, every page and the larger dialogs are checked for content that does not fit, and automatically for accessibility problems (axe, WCAG 2.2 level A and AA). The six steps of the demonstration are also clicked through on the phone size.

An automatic check finds only part of all accessibility problems. A test with a screen reader and a person who uses one has not been done.

## Problems that testing found

A selection of what was found and fixed during development. Each is now covered by a test or a safeguard.

| Found by | Problem | Solution |
| --- | --- | --- |
| Database tests | The figure "Sent" also counted messages that consent had blocked | Only messages that went out are counted |
| Browser tests | A blocked message was shown as "Simulated" on the overview | One component decides how a status is shown everywhere |
| Interface tests | A rule about two fields was only checked when all other fields were correct | Such rules are checked together with the fields |
| Working on a slow connection | A lost connection left the page waiting without an end | Every request has a time limit and gives a clear message |
| Measurement | SMS answers took several times longer when a function ran far away from the database | Functions run in the region of the database |
| Check of the upload to Vercel | Without an extra file, the Vercel program would have uploaded `.env` with all secrets | `.vercelignore`, checked with Vercel's own code |
| A run that was cut off | Test accounts were left in the project | The next run removes what a dead run left behind |
| Firefox | The form library tried to run generated code, which the security policy blocks. The page worked, but the browser reported an error. | The library is told not to try. The browser tests now fail on anything that the policy blocks. |
| Firefox, while looking into a test that failed once | The dashboard showed "Live" a moment before the server really watched the database. A message that arrived in that moment appeared only with the next change. | It waits for the confirmation of the server, then loads the lists once more |
| A failed test in Firefox | If the file of a page could not be downloaded, an error message replaced the whole dashboard, menu included | Only the area of the page shows the message. Downloads are tried again, and the other pages are fetched ahead. |
| A failed test in Safari's engine | The settings said "No run yet" while the answer was still missing. A review of all pages found the same fault on the overview: "Nothing right now" appeared although the check had failed. | Such statements now need an answer of the database |
| The same review | The form for a mother could show a wrong facility if the list of facilities arrived late | One field for all forms, which waits for the list |
| Switching the network off | A failed refresh replaced the page, and text that was being typed was lost. Saving waited without a word, and lists reported the missing network only after 24 seconds. | The page and the text stay. The message appears after 3 to 4 seconds, and the page refreshes itself when the network is back. |
| Safari's engine | After a click, Safari does not put the focus on a button, so the test for returning the focus failed there | No change of the dashboard needed. The test now works with the keyboard, for which this matters. |
| Another order of the tests | A test of the reports relied on messages that another test created | Each test creates what it needs |
| Running the documented command | `npm test` did not start, because two groups of tests had conflicting settings | The groups run one after another |
| Opening the dashboard at the address for phones in the same Wi-Fi | After signing in, an error message replaced the dashboard. Browsers have no `crypto.randomUUID` and no clipboard at an address without https, and all browser tests had run on `localhost`, where both exist. | Random names come from a function that exists everywhere. Without a clipboard, the page asks to select the text. The browser tests can run at any address. |
| First conversation through the real sandbox | Staff saw the technical word "DeliveryFailure", and nothing explained why messages that had arrived were reported as failed | Reasons are given in plain words, with a note about the sandbox |

## Usability test, to be done with people

NFR-001 asks for a task-based test. This cannot be automated. The sheet below is ready to use.

**Participants:** a small group that the supervisor has approved, for example five fellow students. Health workers would notice more, but testing with clinical staff or pregnant women needs the permission of the institution first (proposal 3.4.2). Explain that the system is tested, not they. Use only the fictional records.

**Setting:** each person at one computer, signed in as Mercy Atieno, after `npm run demo:reset`. Read out the task, do not help, write down where they hesitate.

| No. | Task | Without help / with help / not done | Time | Remarks |
| --- | --- | --- | --- | --- |
| 1 | Register Amani Mfano, 0700 000 150, English. She agrees to messages. | | | |
| 2 | Book an antenatal visit for her next Wednesday at 10:00. | | | |
| 3 | Find out when she will be reminded. | | | |
| 4 | The visit moves to 11:30. Change it. | | | |
| 5 | Find out which mothers do not receive messages, and why. | | | |
| 6 | Akinyi Odhiambo says that she got no SMS. Find out what happened. | | | |
| 7 | Text MENU as a mother, and get the phone number of the clinic. | | | |
| 8 | Sign out. | | | |

**Afterwards, ask:** What was unclear? Which word would you not have used? What would you need in your daily work that is missing? How easy was it, from 1 (very difficult) to 5 (very easy)?

**Suggested goal:** at least four of five people complete tasks 1 to 4 without help.

For the SMS side, read out the menu and three replies in both languages, and ask the participants to say in their own words what they would do next (NFR-002, NFR-003).

## Still open

| What | Why | Who |
| --- | --- | --- |
| A report of "Delivered" from Africa's Talking | The sandbox reports every message as failed, even those that arrive ([details](AFRICAS_TALKING_SETUP.md#delivery-reports-in-the-sandbox)). The way to "Delivered" was tested with an imitated report. | Seen first with the live service |
| Review of all health texts | Needs a qualified clinician | Clinical reviewer |
| Reading of the Kiswahili texts | Needs a fluent health worker | Clinical reviewer |
| Usability test | Needs people | Project owner |
| Dashboard on real phones and in Safari | Needs the devices. Any phone can open the online address. | Project owner |
| Links for password recovery | They lead to `localhost` until `APP_BASE_URL` contains the online address and `npx supabase config push` has been run ([steps](DEPLOYMENT.md#10-dashboard-on-vercel)). The demonstration accounts do not need them, because their addresses are invented. | Project owner |

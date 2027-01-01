# Demonstration guide

This guide leads through a presentation of AfyaTech to a lecturer or a board. The six main steps are planned for about ten minutes, the optional ones for as long as there are questions. An automated test clicks through the same six steps (`tests/e2e/demonstration.spec.ts`), so they are known to work.

## Plan for the talk

The demonstration takes about ten minutes, the whole talk about 17. The parts cover the four objectives of the proposal.

| Minutes | Part | What to say |
| --- | --- | --- |
| 2 | The problem | What a mother hears at the clinic may be forgotten, and visits can be missed when only a paper card reminds her. Many mothers have no smartphone and no internet (proposal 1.2). |
| 1 | The idea | SMS on any phone, in English and Kiswahili, only with consent. Services such as PROMPTS already do this in Kenya. This project designs, builds and tests a small version of its own (proposal 1.1). |
| 10 | Demonstration | [The six steps](#the-six-steps) |
| 2 | How it is built | Dashboard, Supabase, Africa's Talking. Each clinic sees only its own mothers, and the database enforces this ([Architecture](ARCHITECTURE.md)). |
| 2 | Tests, limits, next steps | The [results](TESTING.md#results) and what is [still open](TESTING.md#still-open). Name the limits before somebody asks. |

With less time, send only `MENU` and `1` in step 3, and shorten step 5.

## Preparation

**In the weeks before**

- [ ] [Publish the dashboard on Vercel](DEPLOYMENT.md#10-dashboard-on-vercel). The SRS plans this for the demonstration (section 2.4), and a phone can then open it anywhere.
- [ ] Do the [usability test](TESTING.md#usability-test-to-be-done-with-people). The proposal announces it (section 3.4.2).
- [ ] Show the supervisor the [decisions that refine the SRS](PLAN.md#2-where-the-documents-disagree-and-what-was-decided).

**The day before**

- [ ] Open the project in the Supabase dashboard. Free projects can be paused after a quiet week, and waking one up takes a few minutes.
- [ ] Go through all steps once.
- [ ] Record the steps as a video, in case the internet fails in the room.

**Half an hour before**

1. Reset the fictional records. They are dated from today, so the lists always look current.

   ```bash
   npm run demo:reset
   ```

2. **Only then** sign in. The reset sets the passwords again, which ends open sessions.
3. Open two browser windows: one as Mercy Atieno, one as Faith Chebet (a private window keeps the two apart).
4. Text `HELP` once in the simulator. This wakes up the functions, so the first answer in the presentation comes quickly.
5. Settings > SMS service: "System health" should be in order. Close this page before you start.

**Accounts**

| Person | E-mail | Role |
| --- | --- | --- |
| Mercy Atieno | `nurse.kisima@afyatech.example` | Health worker, Kisima Demo Health Centre |
| Peter Mwangi | `nurse.mto@afyatech.example` | Health worker, Mto Demo Dispensary |
| Faith Chebet | `admin@afyatech.example` | Administrator |
| Halima Yusuf | `reviewer@afyatech.example` | Content reviewer |

All four use the password `DEMO_PASSWORD` from the file `.env`. All people, facilities and numbers are invented.

## On a phone

The phone and the computer have to be in the same Wi-Fi.

1. On the computer, build the dashboard and offer it to the Wi-Fi:

   ```bash
   npm run build
   npx vite preview --host
   ```

2. The terminal shows an address after "Network", such as `http://192.168.1.20:4173`. Type it into the browser of the phone, including `http://`.
3. Sign in with one of the accounts above. To try the side of a mother, open **SMS simulator**.

Leave the terminal open while you use the phone. `Ctrl + C` ends it.

If the phone cannot open the page, check that both are in the same Wi-Fi, and allow Node.js if Windows asks about the firewall. Some shared networks keep devices apart, for example in hotels or at universities. In that case switch on the hotspot of the phone, connect the computer to it and start again, because the address changes.

Everybody in the same Wi-Fi can open the sign-in page at this address. So use it for tests only, and end it afterwards. Once the dashboard is published on Vercel, a phone opens it like any other website.

## Opening

> Many expectant mothers have a phone, but no smartphone and no data bundle. AfyaTech gives them what a simple phone can carry: the next clinic visit, approved health information, warning signs and a contact, by SMS, in English and Kiswahili. Health workers register mothers and appointments in a dashboard. The system reminds the mothers, and it never sends anything to a woman who has not agreed.

Show the **Overview** as Mercy Atieno. All figures come from the database. Clicking one opens the list behind it.

## The six steps

**On two screens:** steps 3 and 4 are most convincing with a phone. Show the record of Amani Mfano on the big screen. On the phone, sign in as Mercy Atieno as well, open **SMS simulator** and choose Amani. You can also hand the phone to somebody in the audience. What "the mother" sends on the phone appears in her record on the big screen without reloading, and after `STOP` her consent changes to "Opted out" in front of everybody. An automated test covers this, too.

### 1. Register a mother

*Signed in as Mercy Atieno*

1. Choose **Register mother**.
2. Choose **Register mother** in the empty form. *Every missing field is explained, and nothing is saved.*
3. Fill in: name `Amani Mfano`, phone `0700 000 150`, English, a first day of the last period about 20 weeks ago, "She agrees to receive messages".
4. Save. *Her record opens. The consent panel shows what she agreed to, when, and who recorded it.*

**Say:** The form asks for as little as possible. There is no field for an ID number or a diagnosis. Without consent there are no messages.

### 2. Book an appointment

1. On her record, choose **Book appointment**.
2. Choose a day next week and a time, then save.
3. Point to the line below the appointment: *the reminder is already planned, 24 hours before.*

**Say:** The database plans the reminder. If the appointment moves, the reminder moves with it.

### 3. The mother asks by SMS

1. Open **SMS simulator** and choose Amani Mfano.
2. Send `MENU`, then `1`, `2`, `3` and `4`.

| She sends | She receives |
| --- | --- |
| `MENU` | The four options |
| `1` | The date, time and place just entered in step 2 |
| `2` | A short education text. Another `2` gives the next one. |
| `3` | Warning signs, and in a second SMS where to go |
| `4` | Location, phone number and opening hours of her facility |

3. Type something free, such as `I have a headache`. *The answer does not guess. It explains the menu and says to go to a health facility if she is unwell.*

**Say:** The simulator uses the same engine as real SMS. Only the last step differs: no message leaves the system, and every one is marked "Simulated". There is no artificial intelligence that could invent medical advice. Every health text comes from a fixed, reviewed list.

### 4. The mother decides

1. Send `STOP`. *The consent status changes to "Opted out" immediately.*
2. Choose **Open her record**, then **Send message**, choose a text and send it. *The system refuses: the mother has opted out.*
3. Back in the simulator, send `1`. *She only learns how to start again.*
4. Send `START`. *Nothing is active yet, the system asks her to confirm.*
5. Send `YES`. *Now the status is "Receives messages" again.*

**Say:** Consent is checked at the last moment before every message, on the server. Staff cannot override a STOP. Only the mother can, from her own phone, in two steps.

### 5. Everything can be traced

1. Open **SMS Centre** and search for `Amani`.
2. Show incoming and outgoing messages, and the one marked "Blocked by consent".
3. Click a message for its details: time, status, provider, command.
4. Use the filters "Inbox" and "Not delivered".

**Say:** A message is called "Delivered" only when the network confirms it. "Accepted by provider" and "Simulated" are separate statuses. The system never claims more than it knows.

### 6. The reminder

1. Open **Reminders**, find Amani Mfano and choose **Send now**.
2. Confirm. *The reminder is sent once and leaves the list of planned reminders.*
3. Set the status filter to "Simulated" and open **View message**.
4. Scroll to **Recent runs**. *Runs marked "Automatic" were started by the scheduler in the database, without anybody clicking.*

**Say:** The reminder says "clinic visit" and nothing about a pregnancy, because somebody else may read the phone. Even if two runs start at the same moment, a reminder goes out once.

**Optional, the Africa's Talking Sandbox:** in the sandbox, choose **Launch Simulator** and connect as `0700 000 102`. Send `MENU` to `27418`, then show the conversation in the SMS Centre, with "Africa's Talking" as the channel. Try it shortly before the presentation. After about a minute, the sandbox reports each answer as "Failed", although it has arrived. The dashboard explains this, and so can you: [Delivery reports in the sandbox](AFRICAS_TALKING_SETUP.md#delivery-reports-in-the-sandbox).

## Optional steps

| Topic | What to show |
| --- | --- |
| Kiswahili | Simulator, mother Akinyi Odhiambo: `ORODHA`, then `1`. The time is given in the Kiswahili way, too. |
| Strangers | Simulator, "Other number", `0700 000 199`: `1` reveals nothing. |
| Separate facilities | Sign in as Peter Mwangi: Amani Mfano does not exist for him. |
| Review of health texts | **Health content** as Halima Yusuf: approve a text or request changes. Changing a published text takes it offline until it is approved again. |
| Reports | **Reports**: choose a period, download the figures as a CSV file. |
| Settings | As Faith Chebet: how long before a visit the reminder goes out, and between which hours. |
| Scheduler | As Faith Chebet: **Reminders > Run scheduler now** starts a run by hand. It only sends what is due, so it is safe to press at any time. |
| Accountability | Settings > Activity log: who changed what. |
| Phone | [Open the dashboard on a phone](#on-a-phone). It has the same functions. |

## If something goes wrong

| Problem | What to do |
| --- | --- |
| No internet in the room | Use the hotspot of a phone. Otherwise show the video. |
| The internet fails in the middle | Stay on the page. It keeps its content and what you have typed, and says that it may be out of date. When the connection is back, it refreshes itself. |
| An answer takes long | Wait and send it once more. After 20 seconds the page says so itself. |
| Signing in fails after a reset | Reload the page and sign in again with `DEMO_PASSWORD`. |
| "Amani Mfano" exists already | Run `npm run demo:reset`, or use the number `0700 000 151`. |
| The sandbox does not answer | Continue with the internal simulator. It runs the same engine. |

## Likely questions

**Are these real SMS?**
In the built-in simulator, no, and the system says so on every message. The connection to Africa's Talking was tested in its sandbox on 1 January 2027: questions, answers and a reminder went through. The sandbox ends on a simulated phone, so no SMS has gone to a real phone yet.

**What about mothers without a smartphone?**
The system is made for them. Every mobile phone can send and receive SMS, even the simplest one, without internet and without an app. She texts `MENU` and answers with a number. Only the health workers need a smartphone or a computer.

**Why SMS and not USSD?**
Both work on simple phones. But a reminder has to reach the mother without her doing anything, and she has to be able to read the date again later. An SMS does both. A USSD menu (a code such as `*123#`) has to be dialled, closes after a short time and leaves nothing on the phone. It could be added later as a second way to ask. The project documents ask for SMS only, and PROMPTS, the large Kenyan service for mothers that the proposal describes, works by SMS as well.

**Who approved the health messages?**
Nobody yet. They are marked "Demonstration only". A qualified clinician has to review them, and the system refuses to send unapproved texts through the live service.

**Why no AI chatbot?**
A wrong answer about bleeding in pregnancy can cost a life. Fixed, reviewed texts are predictable, and they can be tested completely.

**What if the mother does not have the phone with her?**
SMS contain no names, no results, no diagnosis. Reminders do not mention the pregnancy.

**What if the clinic has no power or internet?**
The system runs in the cloud, so mothers still get answers and reminders. If the connection fails while somebody fills in a form, the form stays and can be saved once the connection is back. Saving itself needs the internet.

**Does it comply with the Data Protection Act?**
That is not claimed. Consent, little data, access rules, deletion periods and an activity log are built in. An impact assessment, registration and agreements come before any real use. [SECURITY.md](SECURITY.md#before-any-use-with-real-people) has the list.

**How was it tested?**
With automated tests on four levels: rules, database, hosted backend, and complete workflows in the browser. The numbers and dates are in [TESTING.md](TESTING.md). A usability test with people is still to be done.

**What does it cost?**
The prototype runs on free plans. Live SMS cost money for each part of a message. Every reminder fits into one part. For the questions of the mothers, a pilot should use a toll-free short code. Otherwise every question costs her an SMS.

**What would come next?**
Clinical review, the usability test, then a pilot with one facility and its approval.

## What not to claim

- that the system is clinically approved or ready for patients
- that simulated messages were sent
- that messages were delivered, unless their status says so
- that the project complies with data protection law

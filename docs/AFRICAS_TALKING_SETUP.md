# Africa's Talking Sandbox: setup and test

This guide connects AfyaTech to the Africa's Talking Sandbox. The sandbox is free. It behaves like the real SMS service, but messages only reach a phone simulator on the Africa's Talking website, never a real phone.

**Status on 1 January 2027:** connected and tested with the real sandbox. Questions, answers and a reminder went through, in both languages, and delivery reports arrive. One thing could not be shown: the sandbox reported every message as failed, even those that had arrived. See [Delivery reports in the sandbox](#delivery-reports-in-the-sandbox) and the [test record](#test-record).

You sign in to Africa's Talking yourself. Nobody else needs your password, and it does not belong in a file, a terminal or a chat.

## How it works

```mermaid
flowchart LR
  sim["Phone simulator<br/>on the Africa's Talking website"]
  at["Africa's Talking<br/>Sandbox"]
  inc["at-incoming"]
  del["at-delivery"]
  eng["SMS engine and database"]

  sim -->|"1. MENU to the short code"| at
  at -->|"2. incoming message"| inc
  inc --> eng
  eng -->|"3. reply through the API"| at
  at -->|"4. reply"| sim
  at -->|"5. delivery report"| del
  del --> eng
```

The two functions are already public on the internet, because Supabase hosts them. A tunnel such as ngrok is not needed, not even during development.

## 1. Account and API key

1. Open https://account.africastalking.com and sign in, or create an account.
2. Choose **Go to Sandbox App**. The username of the sandbox is always `sandbox`.
3. Open **Settings > API Key**, confirm with your password and generate a key. It is shown only once, and may need a few minutes until it works.
4. Put the key into `.env`, directly in your editor:

   ```
   AT_ENV=sandbox
   AT_USERNAME=sandbox
   AT_API_KEY=<your key>
   ```

## 2. Short code

A short code is the number that mothers write to.

1. In the sandbox, open **SMS > Shortcodes > Create Shortcode** and enter a number of four or five digits. All users of the sandbox share these numbers, so your first choice may be taken. This project has `27418`.
2. Put it into `.env`:

   ```
   AT_SENDER_ID=<your short code>
   ```

## 3. Send the values to Supabase

```bash
npm run secrets:push
```

The key now lies in the secure storage of the Edge Functions. The dashboard never receives it.

## 4. Callback addresses

This command prints both addresses, complete with their secret token:

```bash
npm run sms:callbacks
```

Enter them in the sandbox under **SMS > Callback URLs**:

| Page | Address that ends with |
| --- | --- |
| Incoming Messages | `/functions/v1/at-incoming?token=…` |
| Delivery Reports | `/functions/v1/at-delivery?token=…` |

Copy the addresses completely. Africa's Talking does not sign its requests, so the token is the only proof that a request comes from there. Do not show it in a presentation or a screenshot.

The names of the menus are those of January 2027.

## 5. Check the connection

1. Sign in to the dashboard as an administrator and open **Settings > SMS service**.
2. The panel "Africa's Talking" should show everything as "Set" and the environment as "Sandbox".
3. Choose **Test connection**. This checks the username and key without sending anything.

## 6. Test the round trip

1. In the sandbox, choose **Launch Simulator**. Enter the number of a fictional mother from the demonstration records, for example `0700 000 102` (Njeri Kariuki, English, has agreed to SMS), and choose **Connect**.
2. On the simulated phone, open the messages and choose **Start Chat**. Enter your short code, write `MENU` and press Enter.
3. The menu of AfyaTech should arrive within a few seconds. The simulator shows it without line breaks. A real phone shows them.
4. Send `1`, then `STOP`, then `START`, then `YES`.
5. Open **SMS Centre** in the dashboard. The messages are there. Open one: its channel is "Africa's Talking". Answers first say "Accepted by provider" and change after about a minute, when the delivery report arrives.
6. Write from a number that is not registered. The answer must contain no personal details.

| The simulated phone | The same conversation in the dashboard |
| --- | --- |
| ![Answer with the next appointment on the simulated phone of Africa's Talking](images/sandbox-phone.png) | ![Message in the SMS Centre, sent through Africa's Talking, with the delivery report and its explanation](images/sandbox-message.png) |

Replies to an SMS that comes from Africa's Talking always go back through Africa's Talking.

## 7. Reminders through the sandbox (optional)

Reminders and messages from staff use the built-in simulator at first. To send them through the sandbox:

1. Set `SMS_PROVIDER=africastalking` in `.env`.
2. Run `npm run secrets:push`.
3. In the dashboard, open **Reminders** and send one that is due.

Set the value back to `simulator` and run the command again if a presentation should not depend on the internet service of Africa's Talking.

## Delivery reports in the sandbox

On 1 January 2027, the sandbox reported **every** message as `Failed`, with the reason `DeliveryFailure`, between 62 and 64 seconds after it was sent:

- All 13 messages from AfyaTech got this report, although all 13 had arrived on the simulated phone.
- Three control messages, sent straight to Africa's Talking without AfyaTech and to numbers of three networks, got the same report.
- The outbox on the Africa's Talking website shows the same status.

So the cause is not in AfyaTech. The [help centre of Africa's Talking](https://help.africastalking.com/en/articles/742491-why-did-my-messages-fail) says that in the sandbox, `DeliveryFailure` can mean that nobody is signed in to the simulator, or that it cannot be reached. Here it was connected and showed the messages.

AfyaTech shows what the provider reports, and explains it. It does not turn such a message into "Delivered", because that would be a claim without evidence.

**What the test proves:** reports arrive, are matched to the right message and change its status. **What it does not prove:** how a real report of success looks. The way to "Delivered" is covered by an automated test with an imitated report (`live/sms`).

## Test record

SRS 8.1 asks for this evidence. The messages were exchanged on 1 January 2027 between 7:42 and 7:58 AM, in the sandbox of the project owner, with fictional numbers only: 11 messages in, 13 messages out.

| Test | Expected | Result | What happened |
| --- | --- | --- | --- |
| Test connection | "Accepted the username and API key" | Pass | As expected |
| `MENU` from Njeri Kariuki | Menu in the preferred language | Pass | English menu |
| `1` | Next appointment of this mother | Pass | "Friday 8 January 2027 at 10:30 AM", as in her record |
| `STOP`, then `MENU` | Confirmation, then only the notice on how to restart | Pass | As expected. Her record said "Opted out". |
| `START`, `YES` | Consent active again | Pass | `START` recorded the request and brought the question, `YES` recorded the consent |
| `ORODHA`, `1`, `3` from Halima Abdi | Answers in Kiswahili | Pass | Menu, "Jumanne 5 Januari 2027, saa 8:00 mchana (2:00 PM)", and the warning signs in two messages in the right order |
| Reminder, sent early by a nurse (step 7) | Arrives through the sandbox | Pass | In Kiswahili, in one SMS part |
| `1` from an unregistered number | Neutral answer without personal details | Pass | "This number is not registered" |
| SMS Centre | All messages listed with "Africa's Talking" | Pass | As expected |
| Delivery report | The status follows the report | Pass, with a limit | 13 reports for 13 messages. All said "Failed", see [above](#delivery-reports-in-the-sandbox). "Delivered" could not be shown. |

Half of the questions were answered within about 0.5 seconds of reaching AfyaTech, the slowest took 1.7 seconds. This includes handing the answer to Africa's Talking. On its side, the sandbox needed about 2 seconds to pass a question on.

## If something does not work

| What you see | Likely reason and solution |
| --- | --- |
| "Africa's Talking refused the username or API key" | The key is new and needs a few minutes, or it belongs to the live app instead of the sandbox. After a correction, run `npm run secrets:push` again. |
| No answer in the simulator, nothing in the SMS Centre | The callback address is missing or incomplete. Copy it again with its token. |
| The message appears in the SMS Centre, the reply shows "Failed" | Open the message. It shows the reason given by the provider, for example an invalid sender ID: `AT_SENDER_ID` must be exactly the short code of the sandbox. |
| The reply says that the number is not registered | The simulator uses a number that belongs to no mother. |
| The status stays at "Accepted by provider" for more than two minutes | The address for delivery reports is missing or incomplete. The message may still have arrived, but there is no evidence, so AfyaTech does not claim it. |
| Every message changes to "Failed" after a minute, although it arrived | This is how the sandbox behaves. See [Delivery reports in the sandbox](#delivery-reports-in-the-sandbox). |

In Supabase, the logs of the functions are under **Edge Functions > at-incoming > Logs**. They contain no phone numbers and no texts.

## Later: the live service

Do not switch to the live service with the current state of the project. Health texts that are allowed "for demonstration only" would be refused anyway: AfyaTech never sends them through the live service. What has to happen first is listed in [SECURITY.md](SECURITY.md#before-any-use-with-real-people). Technically it would take a paid account with its own short code or sender ID, `AT_ENV=live`, the username and key of the live app, and new callback addresses there.

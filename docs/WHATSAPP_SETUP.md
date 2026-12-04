# WhatsApp alerts: how to set them up

The app can send its alerts on WhatsApp twice a day, at 8:30 in the morning and 8:30 in the evening (India time). These are the same alerts the Analytics board shows. Each person gets **one message** with every new alert in it. If nothing is new, no message is sent. In the evening, if no register figures came in that day, a short reminder goes once.

It uses Meta's own **WhatsApp Business Platform (Cloud API)**. Nothing is sent until you finish the last step.

---

## Before you start: three numbers

| Number | What it is for | Where it goes |
|---|---|---|
| **The sending number** (the business number) | WhatsApp sends the messages **from** this number. | Only in Meta (step 3). **Never** in the app's list of people. |
| **Papa's number** | Gets the alerts, in English and Hindi. | In the app (step 7). |
| **Your number** (optional) | Gets the alerts too. You can switch it off at any time. | In the app (step 7). |

**The sending number must not be on WhatsApp.** It cannot be registered on normal WhatsApp or on the WhatsApp Business app. (The one exception is Meta's "coexistence" set-up, which is not used here.) **Use the spare number that is not on WhatsApp.** It must be able to receive an SMS or a call, once, for the code.

---

## 1. Create the Meta business account

1. On a computer or the iPad, open **business.facebook.com** and log in with your Facebook account.
2. Create a business portfolio: business name **Yash Poultry Farm**, your name, and your business e-mail.

## 2. Create the WhatsApp app

1. Open **developers.facebook.com** → **My Apps** → **Create app**.
2. Choose the use case **"Connect with customers through WhatsApp"** (or type **Business**). Give it a name, e.g. *Yash Farm Alerts*. Connect it to the business portfolio from step 1.
3. The app now has a **WhatsApp** section. Open **WhatsApp → API Setup**.

## 3. Add the sending number and get its "Phone number ID"

1. In **WhatsApp → API Setup**, press **Add phone number**. (Meta also gives you a free *test* number; do not use it, because it can only send to a few numbers you list by hand.)
2. Display name: **Yash Poultry Farm**. Category: Agriculture (or the closest one).
3. Type the **spare sending number** and verify it with the SMS or voice code.
4. Back on **API Setup**, choose this number. Under it is **Phone number ID**: a long number of about 15 digits. **This is `WHATSAPP_PHONE_NUMBER_ID`.** It is the number's id, not the phone number itself.
5. Add a payment method: **WhatsApp Manager → Settings → Payment methods** (business.facebook.com/wa/manage). Meta charges a small amount for each template message. See Meta's WhatsApp pricing page for India.

## 4. Make a permanent token

The token shown on the API Setup page stops working after 24 hours. Make one that does not expire:

1. **business.facebook.com → Settings (gear) → Users → System users → Add**. Name: *farm-app*, role: **Admin**.
2. Choose that system user, then **Assign assets**:
   - **Apps:** your app, with full control.
   - **WhatsApp accounts:** your WhatsApp account, with full control.
3. Press **Generate new token**:
   - choose your app;
   - expiry: **Never**;
   - tick **whatsapp_business_messaging** and **whatsapp_business_management**.
4. Copy the token. **This is `WHATSAPP_TOKEN`.**
   - Keep it secret: paste it only into Vercel (step 6), never into a chat or a message.
   - Meta shows it only once. If you lose it, make a new one.

## 5. Add the two message templates, exactly as written

A business can start a WhatsApp conversation only with a template that Meta has approved. Open **WhatsApp Manager → Message templates → Create template**.

For each template:
- Category **Utility**.
- The **name** exactly as written.
- Add **two languages under the same name**: **English** (code `en`) and **Hindi** (code `hi`).
- Paste the text exactly, including the `{{1}}` and `{{2}}`.
- Meta asks for a sample value for each `{{…}}`: use the samples below.

**Note on the numbering.** Meta numbers each part of a template from `{{1}}`. The date is `{{1}}` in the header. In the body, `{{1}}` is the number of alerts and `{{2}}` is the list. (In the request these were "{{1}} date, {{2}} number, {{3}} list"; it is the same template.)

If Meta changes the category to **Marketing**, do not accept. Choose **Utility** again and resubmit: these messages are only farm notices. Approval usually takes from a few minutes to a day.

### Template 1: `farm_alerts_summary` (Utility)

**English (en)**

| Part | Text to paste | Sample |
|---|---|---|
| Header (Text) | `Farm alerts for {{1}}` | {{1}} = `16 Nov 2026` |
| Body | `New alerts from the farm app ({{1}}): {{2}} Open the app to see the numbers and what to do.` | {{1}} = `2` · {{2}} = `1) BAB-4: 21 birds died on 16 Nov (usual 9) • 2) Big eggs piling up on 16 Nov: 10,563 trays, 6.6 days of laying` |
| Footer | `Sent by the farm app` | |
| Button | **Visit website**. Button text `Open app`. URL type **Static**. URL: your app's address + `/analytics`, e.g. `https://yash-poultry-farm.vercel.app/analytics` (use the address you open the app with). | |

**Hindi (hi)**, same name `farm_alerts_summary`:

| Part | Text to paste | Sample |
|---|---|---|
| Header (Text) | `फ़ार्म अलर्ट: {{1}}` | {{1}} = `16 नवंबर 2026` |
| Body | `फ़ार्म ऐप से नए अलर्ट ({{1}}): {{2}} पूरी जानकारी और क्या करना है, ऐप में देखें।` | {{1}} = `2` · {{2}} = `1) BAB-4: 16 नवंबर को 21 मुर्गियाँ मरीं (आम तौर पर 9) • 2) 16 नवंबर को बड़े अंडे जमा: 10,563 ट्रे, 6.6 दिन का उत्पादन` |
| Footer | `फ़ार्म ऐप से भेजा गया` | |
| Button | **Visit website**. Button text `ऐप खोलें`. The same static URL as the English one. | |

### Template 2: `farm_no_entry_reminder` (Utility, optional)

Without this template the app works the same, except the evening reminder fails and shows "failed" in the list.

**English (en)**

| Part | Text to paste | Sample |
|---|---|---|
| Header (Text, no variable) | `Register reminder` | |
| Body | `No register photos for {{1}} yet. Please send the day's register photos or enter the figures in the farm app.` | {{1}} = `29 Nov 2026` |
| Footer | `Sent by the farm app` | |
| Button | **Visit website**. Button text `Open app`. URL type **Static**: your app's address + `/upload`. | |

**Hindi (hi)**, same name `farm_no_entry_reminder`:

| Part | Text to paste | Sample |
|---|---|---|
| Header (Text, no variable) | `रजिस्टर याद दिलाना` | |
| Body | `रजिस्टर: {{1}} की फ़ोटो अभी तक नहीं आई हैं। कृपया आज के रजिस्टर की फ़ोटो भेजें या फ़ार्म ऐप में आंकड़े भरें।` | {{1}} = `29 नवंबर 2026` |
| Footer | `फ़ार्म ऐप से भेजा गया` | |
| Button | **Visit website**. Button text `ऐप खोलें`. The same `/upload` address. | |

**What Papa will read** (language "Both"). The list is one line because WhatsApp does not allow a new line inside a `{{…}}`. Each alert is numbered, with the Hindi right after the English:

> **Farm alerts for 16 Nov 2026**
> New alerts from the farm app (2): 1) BAB-4: 21 birds died on 16 Nov (usual 9) / BAB-4: 16 नवंबर को 21 मुर्गियाँ मरीं (आम तौर पर 9) • 2) Big eggs piling up on 16 Nov: 10,563 trays, 6.6 days of laying / 16 नवंबर को बड़े अंडे जमा: 10,563 ट्रे, 6.6 दिन का उत्पादन Open the app to see the numbers and what to do.
> *Sent by the farm app*
> [Open app]

A long day is cut at about 900 characters. The oldest alerts are left out whole (never half a sentence), and the message ends with "and 3 more in the app / और 3 अलर्ट ऐप में".

## 6. Add the four settings in Vercel

1. Open **vercel.com → the project yash-poultry-farm → Settings → Environment Variables**.
2. Add each one for **Production**. None of them has a default: if one is missing, that part does not work, and the app says so.

| Name | Value |
|---|---|
| `WHATSAPP_TOKEN` | the permanent token from step 4 |
| `WHATSAPP_PHONE_NUMBER_ID` | the Phone number ID from step 3 (the id, not the phone number) |
| `CRON_SECRET` | a long password you make up, at least 20 letters and digits. Vercel sends it to the twice-a-day job by itself. **Without it the job does not run at all.** |
| `WHATSAPP_ALERTS_ENABLED` | `false` for now. Only the exact word `true` sends; anything else, or nothing, is a **dry run**: the app writes down what it *would* send and sends nothing. |

3. Then **Deployments → the latest one → ⋯ → Redeploy**, so the app reads them.

## 7. Add the people in the app

The two WhatsApp tables are already in the live database (migration 0054), locked so the public key cannot read the numbers.

1. Open the app → **Settings → WhatsApp alerts** → **Add a person**.
2. Name **Papa**. His WhatsApp number **with +91** in front: `+91` and then his 10 digits (spaces are fine). Language **Both (English, then Hindi)**. Leave "Gets the alerts" ticked. Press **Add this person**.
3. Optional: add yourself, in English. You can switch yourself off with one tap later.
4. **Do not add the sending number** from step 3.

Only the last 4 digits of a number are ever shown, on every screen.

**Two farms (since V22): each farm has its own list.**
- The screen shows the list of the farm chosen at the top (Yash farm or Anil farm). On **Both** it asks you to choose a farm first.
- For alerts about both farms, add the person on **each** farm: choose Yash farm, add Papa; choose Anil farm, add Papa again with the same number.
- Papa still gets **one** message per run, with a part for each farm that has new alerts: "Yash farm: 1) … • 2) … | Anil farm: 1) …". Every alert says which farm it is about.
- The evening reminder names the farm(s) with no figures: "No register photos for Anil farm on 29 Nov 2026 yet."
- The two templates in step 5 do not change: the farm names are inside the variables.

## 8. Press "Send a test message"

On the same screen, under **Send a test message**, choose Papa and press the button.
- It sends the alerts template with "TEST" in it. This works even while sending is off.
- If something is missing, the screen says what: a setting not in Vercel, a template not approved yet, or a wrong token.
- Check that the message arrived on Papa's phone.

## 9. Switch it on

In Vercel set **`WHATSAPP_ALERTS_ENABLED` = `true`** and redeploy (as in step 6).
- From the next run, the alerts go out at 8:30 and 20:30 India time. On Vercel's free plan a run can start up to an hour late (by about 9:30 and 21:30).
- The list **What was sent (last 50)** on the same screen shows every message: sent, failed, or dry run.

**To stop:** set `WHATSAPP_ALERTS_ENABLED` to `false` and redeploy. To stop one person only, press **Switch off** next to them in the app.

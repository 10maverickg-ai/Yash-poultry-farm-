// "What changed": the latest changes to the app, in plain words, newest first. Add a new entry at the top whenever
// the app changes in a way the owner will notice.
export interface Change {
  date: string; // YYYY-MM-DD
  title: string;
  points: string[];
}

export const CHANGES: Change[] = [
  {
    date: "2026-12-26",
    title: "Analytics tells you the answer first",
    points: [
      "Analytics now starts with the answer: one word (✔ OK, ⚠ Watch or ✖ Act) and one sentence, for example “Eggs are normal. Egg stock is piling up. 6 things need you today.” Under it, for the main and the young flocks: eggs per 100 birds, deaths per 1,000 birds and days of egg stock, each with one line in plain words. Tap “Why?” to see what it is compared with.",
      "Then “Needs you”: one list, most important first (animals, then money, then eggs, then figures to check). Each thing is there once, with its number, the reason, the next step and a link. 5 are shown; “Show all” shows the rest. “This was real / noise” and “Reviewed” are still there.",
      "Then money and stock: egg revenue, cost and profit (estimate) for the day and the last 7 days, money per tray sold against cost per tray, and the egg stock in eggs, trays and days with the egg rate of the last 7 days.",
      "Then the flocks, worst first, one short row each (tap a row for feed, eggs per kg, FCR and more), four small charts of the last 14 days, and Details (closed) with the month table and the rest. “How to read this page” explains the words and the order.",
      "Week, Month, Year and Dates start the same way. Both farms shows each farm's answer side by side, which farm to look at first and why, one list of what needs you on both farms, the two farms per bird, and four charts with both farms.",
      "Share / Download: the file starts with the same answer, in the same order.",
      "Egg stock in days is now counted for each egg ledger by itself: the ledger's eggs ÷ the eggs added to that same ledger a day (its last 7 days). Before, the big ledger was divided by the main flocks' eggs only, but the young flock BAB-11 also lays into it. So on 25 Dec Yash farm's big eggs are about 6.4 days, not 9.4. The big and the small ledger are shown apart, never added. With fewer than 3 days of figures it says “not enough days to tell”. The egg build-up alert uses the same days.",
      "No other number was changed. A few numbers that were shown twice are now shown once.",
    ],
  },
  {
    date: "2026-12-04",
    title: "Meds made simple, phone screens tidied, egg prices fill in by themselves",
    points: [
      "Meds has two things now. 1) The chick vaccination plan: one big button for each chick batch (for example “Chicks batch 14 Sep · day 82 · 6 of 24 done”). It opens a checklist in date order: each vaccine with its day and date and “Done today”, “Done on another day” or “Not given / skip” (with a short reason). A tap saves at once and the row turns green; Undo stays for 10 seconds. Green = done, amber = due now, red = overdue (4 to 7 days late), grey = an older step with nothing recorded (enter its date, or Not given). 2) “Booster / top dressing given”: what, which flocks (whole farm or tick flocks), the date, a note. The last 10 are listed with Edit and “Remove (entered by mistake)”.",
      "The older medicine tools (the list, the group buttons, the per-flock booster cards, the month register, Import from Excel) are all kept under the small link “Older medicine tools” at the bottom of Meds. Nothing was deleted; a line removed by mistake is hidden, not deleted.",
      "Medicine alerts on Today: only a chick vaccination step that is overdue (4 to 7 days late, nothing recorded) is shown. The layer booster alerts (“last booster date not entered”, ND / LPAI booster due soon or overdue) are no longer shown. WhatsApp never sent medicine alerts and still does not.",
      "Egg prices fill in by themselves: when the day's egg rate is saved (typed, pasted SMS or screenshot), every sale of that day on both farms that has no price yet gets one (Farmfresh = rate − ₹0.03, local = rate + ₹0.01), and so do the next 3 days without a rate of their own. The answer says, for example, “Rate saved. 12 sales priced (Yash farm 7, Anil farm 5).” A price already there, or typed by hand, is never changed. If you correct a rate, the app asks “N sales were priced with the old rate: re-price them?” with one button. Re-price stays as a backup.",
      "On the phone: with Both chosen, Today, Analytics and Records show one small card per figure (Birds, Deaths, Eggs, Trays, Revenue, Costs, Profit) with Yash farm, Anil farm and Total, so nothing is written on top of anything. The iPad keeps the table. The top of the screen is shorter: the three farm buttons in one row, the page buttons in one row that slides sideways (an arrow shows there is more), and the farm's name in the coloured strip.",
      "Nothing changed in Yash farm's numbers.",
    ],
  },
  {
    date: "2026-12-04",
    title: "Anil farm: small-egg sales count as money, and the egg check in the right words",
    points: [
      "Small eggs sold from Anil farm's small egg ledger are revenue, like big eggs: they count on Today, in the week and month views, Analytics and the downloads. A new sale line in either ledger gets its sales row with the same price rule: Javed is always Farmfresh; anyone else up to 15,000 eggs (500 trays) is a local sale at the day's rate + ₹0.01 an egg, more is Farmfresh at the rate − ₹0.03. Sales already saved keep their own kind and price.",
      "If there is no egg rate for the day, the sale is saved with no price (nothing is guessed) and Egg stock says so, with a link to enter the rate and re-price the day.",
      "Sales on Anil farm shows big eggs and small eggs sold apart in the month totals.",
      "The words about Anil farm's eggs are corrected: each flock row has one egg figure, the flock's total. A flock's eggs go to the big egg ledger when it is written on the right page and to the small egg ledger when it is on the left page. The check is the same as before: all the flock totals = big ledger + small ledger laid.",
      "Nothing changed in Yash farm's numbers.",
    ],
  },
  {
    date: "2026-12-03",
    title: "Anil farm as its register is written",
    points: [
      "Anil farm's feed stocks are shown in the register's order everywhere: Layer, New bird, Grower, Chick.",
      "Feed check on Anil farm: Layer and New bird feed used, added together, are checked against the flock rows that eat them (the flocks ticked on Feed bag stock). Grower and Chick feed are not checked against flock rows, and the screen says so. Days of feed left and FCR are shown for each stock (Analytics → Feed stocks).",
      "Anil farm's two egg ledgers are checked together: big + small eggs laid = the eggs on all the flock rows. Each flock row has one egg figure, its total; a flock's eggs go to the ledger of the page it is written on (right page = big, left page = small). A flock that moves from the left page to the right page needs nothing changed.",
      "A flock kept in two sheds is one row (sheds 5+2, 1+6); the Day screen shows the note with each shed's figures. The supervisor's page totals are not checked: the app adds up the rows.",
      "Chick deaths by batch: on Flocks → Chick batches the app suggests which batch each chick line belongs to (the name changes from “Chicks” to “Grower” as the birds grow). Nothing is counted for a batch until you tap Link; Unlink undoes it. When more than one batch could fit, the app does not pick: the line waits under “Choose the batch”. The death numbers are always the register's own. Lines of an older batch with no card are listed apart, and nothing is wrong with them.",
      "Eggs taken by labour and eggs moved between the farms (“Yash (+)”, “Yash (-)”) are shown apart in the week and month views and on Sales, on both farms.",
      "The old, sold BAB-I is no longer shown as a current flock; Analytics lists it under flocks no longer on the register.",
      "Nothing changed in Yash farm's numbers.",
    ],
  },
  {
    date: "2026-12-03",
    title: "Anil farm in the app: choose Yash farm, Anil farm or Both at the top",
    points: [
      "At the top of every screen there are three buttons: Yash farm · Anil farm · Both. The farm you are looking at is always named in a coloured strip (Yash farm green, Anil farm blue), and the app remembers your choice on this phone or iPad.",
      "Yash farm and Anil farm each have their own flocks, sheds, days, feed, eggs, sales, medicines, costs and WhatsApp list. Only the day's egg rate is the same for both. Every save goes to the farm chosen at the top and says so, for example “Anil farm: Batch logged.”",
      "Both is for looking only: Today, Analytics and Records show the two farms side by side and a total. To enter or change anything, choose Yash farm or Anil farm first; the app says so on every other screen.",
      "Anil farm's costs are its own (Buy → Purchases & costs). If a cost was never entered for Anil farm it says “not entered” and the profit is left blank, never a made-up number, on the screens and in the Excel downloads. Anil farm's feed is ₹33.33 a kg. Yash farm's costs and feed formulas are as before.",
      "Anil farm's sales keep the kind they were saved with: Farmfresh at the rate − ₹0.03, local at the rate + ₹0.01 (for new sale lines, see the 4 Dec change above). Yash farm's rule is as before.",
      "Anil farm's feed is kept in four stocks: Layer, New bird, Grower and Chick, each with mill (F) and shed (S). Feed bag stock starts an Anil farm day with a card for each. Days of feed left shows the lowest stock and names it.",
      "Birds or chicks moved between the farms are written once and show on both farms: “to Yash farm” on Anil farm, “from Anil farm” on Yash farm. A move is never counted as deaths or a sale.",
      "Flock names like BAB-I, BAB-II are kept as written; two flocks with the same name show their shed. A flock with no breed says “breed not set” and is not compared with a breeder's book.",
      "WhatsApp: every alert says which farm it is about. Papa still gets one message, with a part for each farm. Add a person on each farm's list (Settings → WhatsApp alerts, with that farm chosen) to get both farms' alerts.",
      "Nothing changed in Yash farm's numbers.",
    ],
  },
  {
    date: "2026-11-28",
    title: "The app's alerts on WhatsApp (ready, switched off until you set it up)",
    points: [
      "New screen Settings → WhatsApp alerts. Add Papa (and, if you like, yourself) with the WhatsApp number and +91, and choose English, Hindi or Both. Only the last 4 digits of a number are ever shown.",
      "Twice a day, at 8:30 in the morning and 8:30 in the evening, each person gets ONE WhatsApp message with every new alert the Analytics board shows, in short words: “BAB-4: 21 birds died on 16 Nov (usual 9)”. Papa, set to Both, gets each line in English and then in Hindi. If nothing is new, no message is sent. An alert is not sent twice, unless it gets worse (for example the deaths were corrected upwards).",
      "In the evening, if no register figures came in for the day, a short reminder goes once: “No register photos for 29 Nov yet”.",
      "Nothing is sent yet: it needs Meta's WhatsApp set-up, two approved message templates and four settings in Vercel. The steps are in the guide WHATSAPP_SETUP.md. Until sending is switched on there, the app only writes down what it would send (“dry run”), and the screen shows that list. A “Send a test message” button checks the set-up.",
    ],
  },
  {
    date: "2026-11-28",
    title: "The bottom bar stays at the bottom on iPhone",
    points: [
      "On iPhone the bar with Upload · Day · Sales · Buy · Meds · Flocks · Analytics could jump into the middle of the screen, with the page running on underneath it and “Analytics” cut off at the edge. It now stays at the bottom on every page, and “Analytics” is shown in full.",
      "The cause was parts of some pages that were a little wider than the phone's screen. On iPhone that pulls the bar off the bottom. These were fixed: the bar's own last label, the Day · Week · Month · Year · Custom buttons, the flock cards, a long code on the Medicines page, the buyer boxes on Sales and the flock rows on Today. Tapping a small text box also made iPhone zoom in (on Targets, Renumber flocks, Correct a day and Sales); all text boxes are now big enough that it does not.",
      "The last card on every page now has room under it, so nothing is hidden under the bar.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Feed formulas for each shed, and feed cost from them",
    points: [
      "New screen “Feed formulas” (Buy menu): one card for each of Dr Bhaskar Choudhary's five formulas of 28 Nov — which sheds eat it, what a kg costs delivered (and a 45 kg bag), the energy, the target intake and his note. Tap a card for the ingredient list and how the price is made up (ingredients + 1% loss + ₹1.50 production + ₹0.90 bagging).",
      "From 28 Nov each shed's feed is costed at its own formula's price: BAB-1 and BAB-4 ₹36.03 a kg, BAB-2 ₹35.39, BAB-3, 5 and 6 ₹36.16, BAB-8 ₹36.69, BAB-9, 10 and 11 ₹38.44. BAB-7 has no formula yet, so it stays at the farm price ₹33.33. Every day before 28 Nov keeps ₹33.33: no earlier number changes.",
      "The farm's feed cost is now each shed's bags × 45 kg × its own price, added up. Profit, cost per egg, the new cost per tray (30 eggs) and feed cost as a share of egg sales use it. A week or month that runs across 28 Nov says “Feed price changed on 28 Nov 2026 (new formulas)”.",
      "Each flock's page and card says what it eats: “Feed: BV-300 Phase IV shed 1 & 4 — ₹36.03/kg”. The Day screen shows each flock's feed cost, and Feed formulas has a table of feed cost by shed for the last 7 days with the cost per egg.",
      "Your averages are now in the costs and the profit, always marked “average”: electricity ₹40,000 a month when there is no bill (from November; August to October keep their bills), diesel ₹10,000 a month when no diesel is entered (August, September and November; October keeps the ₹29,000 entered on 29 Oct), and a new line “Miscellaneous (average)” ₹30,000 a month for vaccines, repairs, transport, vet and anything else.",
      "From 28 Nov, medicines and vaccines say “included in feed price”: no separate cost. Interest and top dressing say “not entered”. The farm pays no rent, so there is no rent line.",
      "A month that is still running is charged only its days so far: November on 28 Nov counts 28 of its 30 days for labour, electricity, diesel and miscellaneous, and the screen says so. A day the register missed (20 Nov) still carries its share of those monthly costs.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Share Analytics as Excel or CSV, and FCR",
    points: [
      "Every Analytics screen (the board, the Day screen, Week, Month, Year, Custom, a flock's page and Compare) has one “Share / Download” button: Excel, CSV, or Share straight to WhatsApp, mail or Files. The file has the numbers on that screen.",
      "“Choose what to share” lets you pick the dates (or Last 7 / 14 / 30 days, This month), the flocks, and what goes in: production, feed, deaths and birds, sales, costs and profit, alerts, the per-flock table, the day-by-day table. Untick sales and costs and the file has no money in it at all. The choice stays in the page's address, so you can bookmark it.",
      "The Excel file has a sheet for each part (Summary, Flocks, Days, Sales, Costs, Alerts), real dates and numbers, totals that Excel works out, and at the top the farm, the dates, the flocks and when it was made. A missing figure is empty with the reason beside it, never 0.",
      "New: FCR, kilos of feed for each kilo of eggs (lower is better). 13–19 Nov, Main flocks: 2.40, the BV300 book says 2.13 for these ages; 142.6 g of feed per egg. The egg weight is the BV300 standard for each flock's age, so the screen says “estimated from standard egg weight”; if you weigh a sample of eggs, the real weight can be stored and FCR becomes exact. BAB-4 is past the end of the book's egg-weight table (week 100), so it gets no FCR and says why.",
      "FCR is on each group card (today, the last 7 days, a 30-day line on Main), the flock cards, every per-flock table, Compare and the downloads. New alert “Feed is giving fewer egg kilos than normal” when the last 7 days are clearly worse than the week before or than the book, with what to check.",
    ],
  },
  {
    date: "2026-11-25",
    title: "Eggs per kg of feed",
    points: [
      "Each group card on Analytics and Today has a new tile “Eggs per kg feed”: the day's figure in big numbers (19 Nov, Main flocks: 7.35 eggs from each kg of feed), the last 7 days (7.01) and whether that is better or worse than the 7 days before. It is all the eggs divided by all the feed (bags × 45 kg), using only days on which feed is written. A day without a feed figure says “feed not recorded”.",
      "The Main flocks card shows the last 30 days as a small line: each day, and the 7-day figure dashed.",
      "Every flock card, the per-flock tables (Day, Week, Month, Year, Custom), the Compare screen and the Excel/CSV downloads have eggs per kg of feed too.",
      "New alert “Feed is giving fewer eggs” when the last 7 days give more than 8% fewer eggs per kg than the 7 days before, with what to check: feed waste, a change in the feed or the mill's mix, sick birds, heat. Moulting flocks are left out.",
      "Hen-housed: each flock now shows eggs per hen housed since it was housed and the hen-housed % (eggs ÷ the hens put into the laying house), next to the usual hen-day %. The gap between the two is what deaths, culls and sales cost. BAB-9, 10 and 11 are counted from their first day in the register (4 Oct) and compared with the BV300 book. For BAB-1 to 8 the app does not know how many hens were housed, so it uses the birds on 2 Jul as a stand-in and says so: send the real numbers and they will be used.",
    ],
  },
  {
    date: "2026-11-21",
    title: "Feed on Analytics: the day's own figure first, the 7-day average labelled",
    points: [
      "The Main flocks card now shows “Feed today” with the bags the register says for that day and the grams per bird for that day (19 Nov: 154 bags, 105 g/bird). Next to it, “Feed, last 7 days” gives the total, the average bags a day and the average grams per bird a day (13–19 Nov: 1,102 bags, 157 a day, 107 g/bird). Before, the 157 average stood among the day's numbers without saying it was an average.",
      "The same on the Young flocks card, on Today, on the Day screen and on every flock card. When the register has no feed for a day it says “feed not recorded”, never 0.",
      "Week, month, year and custom views say “total” and “average a day” for feed, and a day without a feed figure is “not recorded” in the day table.",
    ],
  },
  {
    date: "2026-11-12",
    title: "Analytics for any dates, and compare two flocks side by side",
    points: [
      "Analytics has a fifth tab, “Custom”: pick a From date and a To date (or tap Last 7 days, Last 14, Last 30, This month, Last month, Since 1 Aug) and you get the same view as a month for exactly those days: eggs, eggs per 100 birds, deaths, feed, money, each flock, every day (tap a day to open it), sales by buyer and grade, costs with what is missing, alerts, and a comparison with the same number of days just before. If some days have no data it says how many do.",
      "On the Custom tab, “Flocks: All flocks” lets you tick one or more flocks. Every number is then for those flocks only. Sales, costs and profit are kept for the whole farm, so they are not shown for single flocks; the screen says so.",
      "New screen “Compare flocks” (button on Analytics, on every flock card and on each flock page): column A and column B, each with its own flock and its own dates, for example BAB-3 in September against BAB-5 in October. Every number is shown side by side with B minus A, an arrow and the word better or worse. Tick “Align by flock age” to compare the same weeks of age of two flocks. Two charts put the two lines on top of each other.",
      "“Download this view” gives the Custom range or the comparison as Excel or CSV. Every view has its own address, so you can bookmark it or send it.",
    ],
  },
  {
    date: "2026-11-07",
    title: "One master list of medicines and vaccines, per-flock entry, boosters every 6 months, chick vaccination plan",
    points: [
      "New “Medicines list”: every medicine, vaccine and farm task used on the farm, once, with other spellings (Croyza and Coryza are the same item). It starts with everything you told me. Names or details you were not sure of carry a “to confirm” badge: check them with the vet or the packet, then tap “Mark as confirmed”.",
      "Entering a medicine is now: pick it from the list (search), tick the flocks that got it (Whole farm, Main group and Young group are shortcuts), date, quantity and cost. One line is saved for each flock. A total cost or quantity for several flocks is split by the number of birds in each flock that day, and the screen shows exactly how. If a medicine is not in the list you can add it on the spot (marked “to confirm”).",
      "New screen “What is each flock on”, also on every flock page: the ND and LPAI boosters (every 6 months) with a traffic light that is also written in words, the last date, the next due date, and what was given. A flock with no date entered says “Last date not entered” and offers “Enter the last date”: the app never assumes a date. Today shows ONE line per vaccine when boosters are overdue or due within 14 days, and one line when dates are missing.",
      "New “Chick vaccination plan”: your day-by-day schedule from day 1 (the day the chicks arrive) to day 105, with debeaking and nail cutting as tasks. Type any arrival date to preview the plan; a newly registered chick batch gets its plan by itself; for a batch that is already here tap “Make the plan” and tick off what was really done. Nothing is created for the current flocks.",
      "The Excel/CSV import now takes list names and one or several flocks (BAB-1; BAB-2, main, young or all). A name the list does not know is never added silently: you choose what it means. Older lines typed by hand are matched to the list when the name is exact, or with one tap under “Not matched to the list”.",
    ],
  },
  {
    date: "2026-10-29",
    title: "Medicines ready for the register photos, enter a day by hand, health alert, who got the eggs",
    points: [
      "Medicines and vaccines: type a line quickly and tap “Save and add next”, see each month with totals per flock, tap “None this month” when nothing was given, edit or delete a line (it asks first), and import a CSV or Excel file (a template and a dry run that changes nothing come first). A priced line goes into Costs as medicines or vaccines. The vaccination list now says done, due soon, overdue or later.",
      "New screen “Enter a day by hand” (under Upload): type one whole day for all 11 flocks, the feed box, both egg ledgers and the chick rows when photo reading is not available. The app adds up your rows against the page totals, the birds from day to day and the ledgers as you type, and saves into the same tables as a photo, marked “manual entry”. Anything that does not tie is saved with a flag, never guessed.",
      "A flock whose deaths are above its usual two days running while its eggs fall more than 5% in a week now shows under “What is wrong now” with “call the vet”. It speaks once per episode, not every day.",
      "Sales: every sale shows who got the eggs (Farmfresh, Local, Yash P.F. 12, 13 or 14 farm, Anil farm, other) and you can change it without changing the price. After you correct a day's rate, “Re-price the sales of this day” shows the before and after totals and only changes them when you tap to confirm.",
      "New Settings page (under Analytics): when the weather last came in, the last problem in plain words, and a button “Refresh weather now”.",
      "On a phone the wide tables turn into cards, buttons and tick boxes are big enough for a thumb, every page has its own tab title, and the Medicines and Egg stock forms use plain words.",
    ],
  },
  {
    date: "2026-10-29",
    title: "Deaths judged on our own level, by season, and weather in the app",
    points: [
      "Every flock card now shows “deaths this week, our usual, the book”. The colour compares the week with our own usual level, because the breeder's book assumes a modern house. Until a flock's age has enough history, starting limits are used and marked “starting value”.",
      "The realistic targets are learned separately for each Punjab season (hot, monsoon, cool, cold, spring). Where one season has too little history, the card says “all seasons”.",
      "The weather for Mohali (max and min temperature, humidity, rain) is kept each day. A hot day next to a low egg count or high deaths adds a plain sentence; it does not change the colour. A thin line shows max temperature on the egg and deaths charts. A very hot (38 °C or more) or very cold (under 4 °C) forecast shows under “What may go wrong soon”.",
      "New page “Farm reference”: the seasons, the starting death values, what the farm has learned so far, and what is known from research. These are the farm's own working targets, not published standards: confirm them with your vet.",
    ],
  },
  {
    date: "2026-10-28",
    title: "A realistic target, learned from our own records",
    points: [
      "Each flock now shows three lines: the breeder's target (the book), our realistic target (what our own flocks do on a good week at that age) and what the flock actually did. The colours compare it with our realistic target; the gap to the book is just a number.",
      "Where the farm has too little history for an age, the flock is grey and says “realistic target not learned yet for this age”. Nothing is guessed.",
      "New screen “How targets are learned” (under Analytics): which days are used and left out, the table for every age band, a small chart of how the level moved, and a place to set your own level for a band.",
      "New screen “Import old registers”: upload older paper-register days (CSV or Excel). It checks every row first and never overwrites a day without asking. More history means more ages can be learned.",
    ],
  },
  {
    date: "2026-10-28",
    title: "Today now tells you what is right, what is wrong and what may go wrong",
    points: [
      "The Today screen has three parts: ✔ what is right, ✖ what is wrong now (with what to do) and ⚠ what may go wrong soon. Tap any line for the details.",
      "A line at the top says “Data up to <date>” and warns you when the newest day entered is more than a day old.",
      "“HD %” is now explained as eggs per 100 birds, and “standard” as the breeder's target for the flock's age. A flock that has no target says why in one line (placement date missing, past the end of the table…).",
      "Bigger buttons and clearer numbers: Indian digit grouping everywhere (1,23,456) and dates like 26 Oct 2026.",
    ],
  },
  {
    date: "2026-10-28",
    title: "Costs: chicks, feed price and what is not entered",
    points: [
      "Chick purchase is now part of the cost, at the average of ₹52 per chick, counted in the month the chicks arrived (not spread over later months). September carries the 16,000 chicks that arrived on 18 Sep.",
      "Feed uses ₹33.33 per kg (₹1,500 per 45 kg bag). Electricity for Aug, Sep and Oct is included (the bill covers the whole farm including the feed mills).",
      "Diesel, medicines and other costs that have not been entered show “not entered” instead of ₹0, and the profit says it is incomplete. A part-month (October to 26 Oct) says it is “to date”.",
    ],
  },
  {
    date: "2026-10-28",
    title: "Review screen: one-tap answers for ledger lines",
    points: [
      "A ledger line the reader could not classify now has buttons: Farmfresh sale, Local sale, Breakage, Labour took them, Given to Anil farm, Something else. A sale is created at that day's rate (Farmfresh = rate − ₹0.03, local = rate + ₹0.01).",
      "Reasons are written in plain words; the reader's original text is under “Technical detail”.",
      "July is no longer treated as cleared, so the July questions (29 and 30 Jul +300 small eggs, the 30 Jul ledger gap) show up for you to answer.",
    ],
  },
  {
    date: "2026-10-28",
    title: "Rates, uploads and small fixes",
    points: [
      "When you enter rates the screen now asks: is this a BAFTA message (the raw rate) or your own price list (your net selling price)? Your list is saved as your price + 0.03 so Farmfresh gets exactly your price.",
      "Uploading one photo for a day that is already saved now asks before replacing it. If photo reading is paused (for example the reading service needs topping up) you get a plain message and can enter the day by hand.",
      "A flock's group (main / young) can now be cleared back to “not set” on the Flocks screen.",
      "BAB-4 (week 115) now says it is past the end of the breeder's table. BAB-6 to BAB-11 use their confirmed placement dates. Only BAB-3 is treated as moulting, and its start date is marked “not confirmed”.",
      "Young flocks' small eggs now raise a build-up alert only after 6 days without a sale (was 4).",
    ],
  },
  {
    date: "2026-10-27",
    title: "Every board is split into the main and the young flocks",
    points: [
      "Main flocks (BAB-1 to BAB-8, big eggs) and young flocks (BAB-9 to BAB-11, small eggs) are shown separately; the whole farm is shown last because it mixes mature and young birds.",
      "Young flocks are “ramping up” for their first 60 days of laying and are not alerted for low production in that time.",
    ],
  },
];

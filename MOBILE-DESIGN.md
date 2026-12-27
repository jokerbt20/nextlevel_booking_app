# NextLevel mobile design

The decisions behind the app's look and behaviour. Read this before changing a screen.
Scores and findings are in `design-baseline.json`.

## App Read

A working tool for a children's party venue. The owner checks what is on, calls customers,
staffs parties and watches the money, often one-handed during a party. Operators see
bookings. Animators see their own shifts, in Macedonian.

So: facts first, one obvious next action, nothing decorative that competes with a name, a
time or an amount. The look is black, modern and Apple-inspired, at the owner's request.

Dials: **expression 6/10, motion 6/10, density 6/10.** Android first; React 18 in Capacitor.

## Nav Read

Same tabs, order and icons as before the redesign. Animators see the tab names in Macedonian.

```
Admin     Bookings | Staff | Reports | Settings
Operator  My Work (if on the team) | Bookings | Settings
Animator  My Work | Settings

Bookings
  list <-> calendar
  > Booking            slides in, back returns to the same place
      > Edit           full screen, closes with a cross
      > Drinks & snacks
      > Invitation     full screen, closes with a cross
      ^ Order food, Crew, Reschedule, Send to the customer, Real profit      bottom sheets
  > New booking        full screen, closes with a cross
Staff     Crew | Hours | Pay | Days off
      ^ A person's month, Payslip         bottom sheets
Reports   Money | Expenses | Months | Parties | Stock | Products
      ^ Month, A party's profit, Expenses, Stock entry         bottom sheets
```

- A booking opens **over** the list. The list stays alive underneath, which is what keeps
  its scroll position and the calendar month.
- Full-screen tasks cover the tab bar, so a stray tap cannot throw away a form.
- Android back closes the newest layer first (`src/lib/backStack.js`).

## Where things live

| What | File |
|---|---|
| Colour values, glass, party light, motion | `src/styles.css` |
| Token names, type scale, radius, `inkOn()` | `src/theme.js` |
| Shared parts (rows, fields, chips, sheets, states) | `src/components/ui.jsx` |
| Overlay screens | `src/components/Screen.jsx` |
| Closing animations | `src/lib/exit.js` |
| Short messages | `src/lib/toast.js`, `src/components/Toaster.jsx` |
| Unsaved-change guard | `src/lib/unsaved.js` |
| Bookings kept for reading offline | `src/lib/offline.js` |
| Pull to refresh | `src/lib/refresh.js`, `src/components/PullToRefresh.jsx` |
| Vibration | `src/lib/haptics.js` |
| Shrinking a line to fit large text | `src/lib/fit.js` |
| Pay rules and payslips | `src/lib/pay.js`, `src/components/PaySheets.jsx` |

## Decisions

### Colour
- **Always black**, whatever the phone's light or dark setting. Status bar icons stay light.
- Depth comes from lighter greys: page `#000`, card `#151517`, sheet `#1c1c1e`.
- **Main buttons are white.** Blue `#6cb2ff` is only for links and small navigation controls.
- **Three statuses.** Green is settled, orange needs someone to act, red is wrong or final.
- **Package and staff colours belong to the owner.** `inkOn()` picks black or white text on them.
- **Party light** is the one signature: a glow in the package colour that drifts once and rests, only on the party
  that is on now or next and at the top of a booking. Nowhere else.
- Unconfirmed parties have a striped bar, so the difference does not depend on colour alone.
- Text tokens are at least 4.5:1. `faint` is for decoration only.

- **Logo colours** (`tint`) tell the parts of a form apart, and the kinds of paid day. They
  never mean a status.
- **Logo:** the owner's file, transparent, on black: sign-in, start-up and launcher icon.

### Type and space
- Inter, bundled with the app (Latin and Cyrillic). Sizes 12, 13, 14, 16, 19, 28, 40, plus 22
  for the title of a sheet and 30 for the title of a tab.
- Figures use equal-width digits so columns line up. A number stays with what it counts.
- 16px screen margin. Radius 9, 14, 22, 30 or pill.

### Surfaces
- Rows sit in rounded groups on the black page. A tinted panel or a lone switch is not put
  inside another card.
- **Glass is only for floating controls**: tab bar, header buttons, back and close. Content is
  never glass.
- The tab bar floats, and content fades to black behind it and behind the header.

### Screens
- **Header:** title and actions share one row. The large title shrinks as you scroll.
- **Booking row:** time, colour bar, name, package and size, then price and at most the
  states that need reading. Finished parties show no state.
- **Booking:** who and when, call and message, what needs doing, status, jobs, then details.
- **Forms:** total and Save stay on screen. A failed save says so, scrolls to the first
  problem and focuses it. Leaving with changes asks first; leaving without them does not.
- **Booking form:** a row of steps (When, Child, Parent, Party, Extras, Status) shows where
  you are, what is filled in and what is wrong, and jumps there. Days and times are tiles.
  Menu groups fold and still say what was picked. With the keyboard up the steps scroll away.
- **A closed time is not a booked time.** The form says "Closed" and still lets the owner use
  it, as the web does. "Free" is only written when the server said so.
- **An edited booking shows the prices it was agreed at**, by the server's rule.
- **Pay:** the server does the arithmetic. The basic salary covers the first birthdays of the
  month; each later one is paid by its day (regular, Sunday, holiday). The rates belong to the
  person and are never written into the app. Staff see counts of birthdays, never money.
- A payslip that no longer matches the calendar says so. A paid one is never changed by a
  bulk action, and one with bonuses is only replaced from its own sheet, after a question.
- **Staff > Crew** starts at today. Earlier parties fold away.
- **Reports:** answer first, breakdown after. Empty months fold away.
- **Real profit is the headline everywhere in Reports.** For a month it is money in, less party
  costs, less rent, wages and bills. For a party the bills are an equal share of its own month,
  parties still to come included. Same rule as the web (`src/lib/allocation.js`). "Profit
  before bills" is the name of the smaller step before it.
- One bar shows where the money went: grey party costs, purple bills, green what was kept, red
  what was not covered. Every bar has its numbers written under it.
- A figure that is known to be too high (no food recorded, no bills entered) says so.
- **Reports open on this month**, with this month's expenses and "Add expense" on the first screen.
- Reports has six tabs on two rows of three, so none is hidden off the edge.
- **Expenses** is its own tab, one month at a time: total, paid, still to pay, by type, the list.
  Adding from it goes to the month on screen; adding from anywhere else goes to this month.
- **Expense form:** amount, type, save. The name is optional except for "Other". Usual bills already
  in the month are not offered again. The form empties and stays, for several bills in a row.
- **Send to the customer:** a picture or text, in Macedonian, same content as the web. The card
  has its own light colours because it leaves the app. Never costs, profit or staff.
- **Invitations:** nothing is painted until asked, because each picture costs money. Every version
  is kept until the screen closes, and leaving with an unsent one asks first. Sharing does not
  mark it as sent; a person does. A confirmed PRO or EXPERT party without one says "No
  invitation" in the list instead of "Ready", for admins only.
- Shared pictures sit in the app's cache, one at a time, and are removed on sign-out.

### States
- Loading shows a skeleton, empty says what to do, failure offers "Try again".
- Losing signal shows a strip and keeps what is loaded.
- **The last loaded bookings stay on the phone** and open without signal, marked with their
  time. The copy is read-only, so old data cannot overwrite newer. It holds customer names and
  phone numbers: logging out deletes it, and Android backup is off for the app.
- **Notifications** are explained before Android asks. "Not now" is remembered; Settings can
  turn them on later.
- **Only the server refusing the login signs someone out** (400, 401 or 403). No signal and
  server faults keep the session.
- Failures are short messages. System dialogs are only for destructive or discard questions.

### Touch and motion
- Touch targets are at least 44px.
- A booking slides in from the right and out again; the page behind moves aside. Forms and
  sheets rise from the bottom and the page behind steps back.
- Closing plays on a lifeless copy of the screen (`useExit`), so the real one is gone at once
  and nothing can be tapped twice.
- Sheets close by dragging down; a short pull springs back.
- The selected pill slides in switches and in the tab bar. Lists rise in when a tab opens.
- Messages drop from the top.
- Pulling a tab down reloads it. The phone vibrates lightly when something is saved.
- Numbers never count up. With reduced motion on, movement becomes a fade or nothing.

### Words
- Short and plain; the owner's own terms (parties, girls, needs call).
- No long dashes in text we write. Product names from the server are shown as they are.
- Staff screens are Macedonian, admin screens English.

## Removed on purpose
Value bars on stock, product and party rows; count-up numbers; icon tiles in lists (the booking form uses them on purpose); the Email button
when a booking has no email; the second "Discard" button in forms (the cross does it).

## Must not change
Server requests, field names, stored keys (`nl_session`, `nl_push_token`, `nl_push_asked`,
`nl_saved_*`), roles, tab order,
and the weekday and weekend slot times.

## Open proposals
1. Move Settings out of the tab bar into a header button.
2. On the web but not on the phone: closing days, support contacts, editing pay
   rules and holidays, dated price lists.

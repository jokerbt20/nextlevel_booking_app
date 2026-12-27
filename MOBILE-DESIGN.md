# NextLevel mobile design

The decisions behind the app's look and behaviour. Read this before changing a screen.
Scores and findings are in `design-baseline.json`.

## App Read

A working tool for a children's party venue. The owner checks what is on, calls customers,
staffs parties and watches the money, often one-handed during a party. Operators see
bookings. Animators see their own shifts, in Macedonian.

So: facts first, one obvious next action, nothing decorative that competes with a name, a
time or an amount.

Dials: **expression 4/10, motion 3/10, density 6/10.** Android first; React 18 in Capacitor.

## Nav Read

Unchanged by the redesign: same tabs, order, names and icons.

```
Admin     Bookings | Staff | Reports | Settings
Operator  My Work (if on the team) | Bookings | Settings
Animator  My Work | Settings

Bookings
  list <-> calendar
  > Booking            slides in, back returns to the same place
      > Edit           full screen, closes with a cross
      > Drinks & snacks
      ^ Order food, Crew, Reschedule      bottom sheets
  > New booking        full screen, closes with a cross
Staff     Crew | Hours | Days off
Reports   Money | Parties | Stock | Products
      ^ Month, Bills, Stock entry         bottom sheets
```

- A booking opens **over** the list. The list stays alive underneath, which is what keeps
  its scroll position and the calendar month.
- Full-screen tasks cover the tab bar, so a stray tap cannot throw away a form.
- Android back closes the newest layer first (`src/lib/backStack.js`).

## Where things live

| What | File |
|---|---|
| Colour values, light and dark | `src/styles.css` |
| Token names, type scale, radius, `inkOn()` | `src/theme.js` |
| Shared parts (rows, fields, chips, sheets, states) | `src/components/ui.jsx` |
| Overlay screens | `src/components/Screen.jsx` |
| Short messages | `src/lib/toast.js`, `src/components/Toaster.jsx` |
| Unsaved-change guard | `src/lib/unsaved.js` |

## Decisions

### Colour
- **One accent, blue** (`#0b63ce`, dark `#7db4ff`): things you can tap and the current tab.
- **Three statuses.** Green is settled, orange needs someone to act, red is wrong or final.
- **Package and staff colours belong to the owner.** They appear as a bar, a dot, an avatar
  or a pale wash. When text sits on one, `inkOn()` picks black or white by contrast.
- Black (white in dark mode) marks the selected filter, so selection never looks like status.
- No gradients. Profit is green everywhere. Unconfirmed parties have a striped bar, so the
  difference does not depend on colour alone.
- Text tokens are at least 4.5:1. `faint` is for decoration only.

### Type and space
- System font, seven sizes: 12, 13, 14, 15, 17, 22, 32. Nothing outside them.
- One 32px figure per report. Figures use equal-width digits so columns line up.
- 16px screen margin. Radius 8, 12, 16 or pill.
- A number never wraps away from what it counts.

### Surfaces
- Plain page, sections split by hairlines. Cards are not the default container.
- A tinted panel means one of two things: this party matters now, or this needs attention.
- Only sheets and overlays cast a shadow. Icons are plain, with no coloured tiles.

### Screens
- **Header:** title and actions share one row. The line below it appears only after scrolling.
- **Booking row:** time, colour bar, name, package and size, then price and at most the
  states that need reading. Finished parties show no state.
- **Booking:** who and when, call and message, what needs doing, status, jobs, then details.
- **Forms:** total and Save stay on screen. A failed save says so, scrolls to the first
  problem and focuses it. Leaving with changes asks first; leaving without them does not.
- **Staff > Crew** starts at today. Earlier parties fold away.
- **Reports:** answer first, breakdown after. Empty months fold away.

### States
- Loading shows a skeleton, empty says what to do, failure offers "Try again".
- Losing signal shows a strip and keeps what is loaded.
- **Only the server refusing the login signs someone out** (400, 401 or 403). No signal and
  server faults keep the session.
- Failures are short messages. System dialogs are only for destructive or discard questions.

### Touch and motion
- Touch targets are at least 44px.
- Motion only explains where something came from. Numbers never count up.
- The phone's reduced-motion setting is honoured.

### Words
- Short and plain; the owner's own terms (parties, girls, needs call).
- No long dashes in text we write. Product names from the server are shown as they are.
- Staff screens are Macedonian, admin screens English.

## Removed on purpose
Value bars on stock, product and party rows; count-up numbers; icon tiles; the Email button
when a booking has no email; the second "Discard" button in forms (the cross does it).

## Must not change
Server requests, field names, stored keys (`nl_session`, `nl_push_token`), roles, tab order,
and the weekday and weekend slot times.

## Open proposals
1. Translate "My Work" and "Settings" for animators.
2. Move Settings out of the tab bar into a header button.
3. New launcher icon: the current artwork has a checkerboard baked in. Needs the original.
4. Keep the last loaded bookings readable offline.
5. Explain notifications before Android asks for permission.
6. Pull-to-refresh and light haptics.

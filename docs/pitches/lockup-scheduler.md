# Lockup Scheduler

**Level:** 🟢 Beginner-friendly (🟡 with Planning Center)

## PROBLEM / OPPORTUNITY

Celebration Church often asks Connect Group leaders to lock or unlock the building for their
evening Connect Groups. If a leader cancels their group, the building may not have someone to
lock up.

## APP USERS

- [ ] Connect Group Director, Facility Director
- [ ] Connect Group Leaders on lockup

## ADDITIONAL INFORMATION

Some kind of lockup scheduler.

- At a glance, see who is on lockup for the evening (on or off staff).
- We might be able to use the [PCO Groups Events API](https://developer.planning.center/docs/#/apps/groups)
  to check what group events are running that evening.
  - If a group is cancelled in PCO and that group was meant to lock up, alert an admin in the app.
  - If there are gaps between semesters, alert in the app.
  - Replace the current lockup spreadsheet.

_Hackathon day: use the [Practice Planning Center](https://github.com/Celebration-Dev-Connect/pco-practice-api) for made-up PCO data, never real church data._

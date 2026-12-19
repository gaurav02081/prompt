/** Realistic demo data so reviewers can try every feature in one click. */
export const SAMPLE_DOCS: { name: string; content: string }[] = [
  {
    name: "journal-2026.md",
    content: `2026-01-06 New year, new role as tech lead. Excited but nervous about managing 4 people.

2026-01-20 Shipped the onboarding revamp. Team celebrated. Slept well for the first time in weeks.

2026-02-11 Third weekend in a row answering Slack. Skipped gym again. Feeling stretched.

2026-03-04 Missed my sister's birthday dinner because of a production incident. Felt terrible.

2026-03-18 Burnt out. Told my manager I need help. She agreed to hire one more engineer.

2026-04-15 Started a 6am running habit. 3 runs this week. Mood noticeably better.

2026-05-09 Gave my first conference talk in Bangalore. Terrified, but people loved it.

2026-06-22 Running streak broke after travel. Back to late-night work.

2026-07-14 Took a full week off in Goa with no laptop. Best week of the year.

2026-08-30 New hire Priya is ramping up fast. Delegated the payments project to her.

2026-09-12 Therapy session: we talked about my fear of letting the team down. Private.

2026-10-05 Q3 review: team delivered 94% of commitments. Manager said I'm ready for promotion.

2026-11-02 Started learning Rust on weekends, dropped it after 2 weeks.

2026-12-01 Reflecting: the best months were when I protected mornings and took real breaks.`,
  },
  {
    name: "expenses-2026.csv",
    content: `date,category,amount_inr,note
2026-01-15,Food delivery,4200,Late night orders
2026-02-14,Food delivery,6800,Working weekends
2026-03-10,Food delivery,7900,Incident month
2026-04-08,Fitness,2500,Running shoes
2026-05-08,Travel,18000,Conference trip
2026-06-20,Food delivery,5600,Back to late nights
2026-07-10,Travel,32000,Goa vacation
2026-09-15,Health,6000,Therapy sessions
2026-10-20,Learning,3500,Rust course
2026-11-25,Food delivery,3100,Calmer month`,
  },
  {
    name: "calendar-2026.ics",
    content: `BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART:20260209T200000
SUMMARY:Late-night release call
END:VEVENT
BEGIN:VEVENT
DTSTART:20260303T230000
SUMMARY:P1 incident war room
END:VEVENT
BEGIN:VEVENT
DTSTART:20260512T090000
SUMMARY:Conference talk - Scaling small teams
END:VEVENT
BEGIN:VEVENT
DTSTART:20260818T110000
SUMMARY:1:1 with Priya - payments handover
END:VEVENT
BEGIN:VEVENT
DTSTART:20261008T150000
SUMMARY:Promotion discussion with manager
END:VEVENT
END:VCALENDAR`,
  },
];

/** Text snippets that the sample marks private by default, to show the privacy feature. */
export const SAMPLE_PRIVATE_MATCHES = ["Therapy", "Health"];

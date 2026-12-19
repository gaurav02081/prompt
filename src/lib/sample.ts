import type { ExtractedDoc, SourceDoc } from "./types";

/**
 * Realistic demo data so reviewers can try every feature in one click. The year tells one story
 * across every life category: a stressful Feb–Mar as a new tech lead, a Goa break in July and a
 * calmer, more deliberate second half.
 */

const PHONEPE_CSV = `Date,Transaction Details,Type,Amount
2026-01-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-01-03,Paid to House Rent - Landlord,DEBIT,32000
2026-01-09,Paid to Swiggy,DEBIT,640
2026-01-14,Paid to Cult.fit Gym Membership,DEBIT,2499
2026-01-18,Paid to Netflix,DEBIT,649
2026-01-22,Paid to Amazon,DEBIT,3890
2026-02-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-02-07,Paid to Zomato,DEBIT,1180
2026-02-11,Paid to Swiggy,DEBIT,1460
2026-02-15,Paid to Zomato,DEBIT,1320
2026-02-21,Paid to Swiggy,DEBIT,1740
2026-02-27,Paid to Uber,DEBIT,890
2026-03-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-03-04,Paid to Zomato,DEBIT,1950
2026-03-08,Paid to Swiggy,DEBIT,2210
2026-03-12,Paid to Ola,DEBIT,760
2026-03-19,Paid to Swiggy,DEBIT,1880
2026-03-24,Paid to Electricity Bill - CSPDCL,DEBIT,2340
2026-04-02,Paid to Flipkart - Running shoes,DEBIT,4999
2026-04-10,Paid to Spotify,DEBIT,119
2026-04-20,Transfer to Savings account,DEBIT,30000
2026-05-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-05-08,Paid to IndiGo - Raipur to Bangalore,DEBIT,7800
2026-05-10,Paid to Uber,DEBIT,1240
2026-06-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-06-18,Paid to MakeMyTrip - Goa flights,DEBIT,11400
2026-06-24,Paid to Swiggy,DEBIT,1320
2026-07-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-07-10,Paid to Goa Beach Resort - Hotel,DEBIT,24500
2026-07-13,Paid to Fisherman's Wharf Goa,DEBIT,2800
2026-08-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,145000
2026-08-12,Received from Rohan - trip split,CREDIT,6200
2026-08-19,Paid to Electricity Bill - CSPDCL,DEBIT,2780
2026-09-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,152000
2026-09-14,Paid to Amazon - Kindle Paperwhite,DEBIT,13999
2026-10-03,Paid to Cult.fit Gym Membership,DEBIT,2499
2026-10-20,Paid to Udemy - Rust course,DEBIT,499
2026-11-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,152000
2026-11-15,Paid to Zomato,DEBIT,560
2026-12-01,Salary credited from Acme Tech Pvt Ltd,CREDIT,152000
2026-12-05,Transfer to Mutual Fund SIP,DEBIT,25000
2026-12-12,Paid to Flipkart - Gifts,DEBIT,5400`;

/** Average daily minutes per app for each month (Jan → Dec); the CSV holds monthly totals. */
const SCREEN_TIME: Record<string, number[]> = {
  Instagram: [62, 70, 74, 58, 55, 66, 18, 52, 48, 45, 40, 42],
  YouTube: [48, 40, 38, 44, 46, 50, 22, 45, 42, 40, 44, 46],
  Slack: [95, 168, 182, 120, 105, 110, 4, 98, 92, 88, 84, 76],
  WhatsApp: [55, 52, 50, 54, 58, 60, 72, 56, 55, 54, 57, 60],
  Chrome: [80, 96, 102, 84, 82, 86, 20, 80, 78, 76, 74, 70],
  Kindle: [6, 4, 3, 12, 18, 22, 35, 26, 30, 34, 38, 40],
};

const DAYS_PER_MONTH = 30;

const SCREEN_TIME_CSV = [
  "Date,App,Minutes",
  ...Array.from({ length: 12 }, (_, m) => `2026-${String(m + 1).padStart(2, "0")}`).flatMap((month, m) =>
    Object.entries(SCREEN_TIME).map(([app, minutes]) => `${month},${app},${minutes[m] * DAYS_PER_MONTH}`),
  ),
].join("\n");

const PHOTOS: ExtractedDoc = {
  kind: "yearwise-extract",
  rows: [
    { date: "2026-01-20", text: "Photo: team cake celebrating the onboarding launch at the office", category: "photos" },
    { date: "2026-02-14", text: "Photo: laptop on the dining table late at night, takeaway boxes beside it", category: "photos" },
    { date: "2026-03-05", text: "Photo: belated birthday cake for a family member at home", category: "photos" },
    { date: "2026-04-16", text: "Photo: sunrise at the lake during a 6am run", category: "photos" },
    { date: "2026-04-28", text: "Photo: running app screenshot showing a 5 km personal best", category: "photos" },
    { date: "2026-05-09", text: "Photo: on stage giving a conference talk in Bangalore", category: "photos" },
    { date: "2026-07-11", text: "Photo: Goa beach at sunset, no laptop in sight", category: "photos" },
    { date: "2026-07-13", text: "Photo: seafood dinner by the sea in Goa", category: "photos" },
    { date: "2026-08-30", text: "Photo: whiteboard sketch of the payments project handover", category: "photos" },
    { date: "2026-10-05", text: "Photo: team lunch after the Q3 review", category: "photos" },
    { date: "2026-11-08", text: "Photo: stack of books and a Kindle on a quiet Sunday", category: "photos" },
    { date: "2026-12-01", text: "Photo: journal page titled 'protect mornings' on the desk", category: "photos" },
  ],
};

/** Unix seconds at noon UTC, as ChatGPT exports store `create_time`. */
const unix = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;

function chatGptConversation(id: string, title: string, day: string, ask: string, answer: string) {
  const t = unix(day);
  return {
    id,
    title,
    create_time: t,
    mapping: {
      [`${id}-u`]: { id: `${id}-u`, message: { author: { role: "user" }, create_time: t, content: { parts: [ask] } } },
      [`${id}-a`]: { id: `${id}-a`, message: { author: { role: "assistant" }, create_time: t + 30, content: { parts: [answer] } } },
    },
  };
}

const CONVERSATIONS_JSON = JSON.stringify([
  chatGptConversation(
    "c1",
    "Handling burnout as a new tech lead",
    "2026-03-16",
    "I lead 4 engineers and I've worked every weekend for a month. How do I stop burning out without letting the team down?",
    "Start by making the load visible to your manager, protect a few hours each week and delegate one ownership area.",
  ),
  chatGptConversation(
    "c2",
    "Beginner 5k running plan",
    "2026-04-12",
    "Give me a simple 6am running plan to get to 5 km in 8 weeks.",
    "Run three mornings a week, alternating run and walk intervals, and add one minute of running each week.",
  ),
  chatGptConversation(
    "c3",
    "Goa itinerary",
    "2026-06-20",
    "Plan a relaxed one-week Goa trip in July with no work, quiet beaches and good seafood.",
    "Stay in South Goa, keep mornings free for the beach and book one day trip to Old Goa.",
  ),
  chatGptConversation(
    "c4",
    "Rust ownership explained",
    "2026-11-03",
    "Explain Rust ownership and borrowing to a Go developer.",
    "Every value has one owner; borrowing lends access without moving it, and the compiler checks lifetimes.",
  ),
]);

export const SAMPLE_DOCS: SourceDoc[] = [
  {
    name: "journal-2026.md",
    category: "journal",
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
    category: "finance",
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
    category: "calendar",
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
  { name: "PhonePe_Statement_2026.csv", category: "finance", content: PHONEPE_CSV },
  { name: "screen-time-2026.csv", category: "screenTime", content: SCREEN_TIME_CSV },
  { name: "google-photos-2026", category: "photos", content: JSON.stringify(PHOTOS) },
  { name: "conversations.json", category: "aiChats", content: CONVERSATIONS_JSON },
  {
    name: "sprint-log-2026.csv",
    category: "productivity",
    content: `date,task,status
2026-01-19,Onboarding revamp,shipped
2026-02-25,Payments API v2,slipped two sprints
2026-03-30,Incident postmortem actions,done
2026-06-15,Hiring loop for backend engineer,done
2026-09-26,Payments handover to new hire,done
2026-10-02,Q3 commitments,94% delivered
2026-11-16,Rust side project,dropped after 2 weeks`,
  },
];

/** Text snippets that the sample marks private by default, to show the privacy feature. */
export const SAMPLE_PRIVATE_MATCHES = ["Therapy", "Health"];

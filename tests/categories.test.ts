import { describe, expect, it } from "vitest";
import { detectCategory, extractAmount, extractMinutes, isCategory } from "@/lib/categories";
import { MAX_CHATS, parseChatExport, spreadSample } from "@/lib/chatImport";
import { dateFromFileName, extractPrompt, normalizeExtraction } from "@/lib/extract";

describe("detectCategory", () => {
  it("trusts the source name first", () => {
    expect(detectCategory("PhonePe_Statement_2026.pdf", "went for a walk")).toBe("finance");
    expect(detectCategory("conversations.json")).toBe("aiChats");
    expect(detectCategory("calendar.ics")).toBe("calendar");
  });
  it("falls back to the record text, then journal", () => {
    expect(detectCategory("notes.txt", "Paid to Swiggy ₹450")).toBe("finance");
    expect(detectCategory("notes.txt", "Instagram 3h 20m today")).toBe("screenTime");
    expect(detectCategory("notes.txt", "shipped the sprint deadline")).toBe("productivity");
    expect(detectCategory("notes.txt", "felt calm by the river")).toBe("journal");
  });
  it("validates category values", () => {
    expect(isCategory("finance")).toBe(true);
    expect(isCategory("crypto")).toBe(false);
  });
});

describe("extractAmount", () => {
  it("signs spending negative and income positive", () => {
    expect(extractAmount("Mar 12 Paid to SWIGGY DEBIT ₹1,250.50")).toBe(-1250.5);
    expect(extractAmount("Received from Rahul CREDIT ₹500")).toBe(500);
    expect(extractAmount("Rs. 99 Netflix")).toBe(-99);
    expect(extractAmount("no money here")).toBeNull();
  });
});

describe("extractMinutes", () => {
  it("reads hours and minutes", () => {
    expect(extractMinutes("YouTube 2h 15m")).toBe(135);
    expect(extractMinutes("Instagram 3 hrs")).toBe(180);
    expect(extractMinutes("WhatsApp 45 min")).toBe(45);
    expect(extractMinutes("nothing")).toBeNull();
  });
});

describe("parseChatExport", () => {
  const chatgpt = [
    {
      title: "Resume for internship",
      create_time: 1767225600, // 2026-01-01
      mapping: {
        a: { message: { author: { role: "system" }, content: { parts: [""] }, create_time: 1 } },
        b: { message: { author: { role: "user" }, content: { parts: ["Help me write my resume"] }, create_time: 2 } },
        c: { message: { author: { role: "assistant" }, content: { parts: ["Sure!"] }, create_time: 3 } },
      },
    },
  ];
  const claude = [
    {
      name: "Burnout plan",
      created_at: "2026-06-10T08:00:00Z",
      chat_messages: [
        { sender: "human", text: "I feel drained every evening" },
        { sender: "assistant", text: "Let's look at it" },
      ],
    },
  ];

  it("reads ChatGPT exports", () => {
    const [draft] = parseChatExport(JSON.stringify(chatgpt), "conversations.json")!;
    expect(draft).toMatchObject({ date: "2026-01-01", category: "aiChats" });
    expect(draft.text).toContain("ChatGPT");
    expect(draft.text).toContain("Help me write my resume");
    expect(draft.text).toContain("2 messages");
  });
  it("reads Claude exports", () => {
    const [draft] = parseChatExport(JSON.stringify(claude), "claude.json")!;
    expect(draft.date).toBe("2026-06-10");
    expect(draft.text).toContain("I feel drained every evening");
  });
  it("returns null for anything that is not a chat export", () => {
    expect(parseChatExport("not json", "x.json")).toBeNull();
    expect(parseChatExport(JSON.stringify([{ amount: 5 }]), "x.json")).toBeNull();
  });
  it("samples large exports across the whole year", () => {
    const many = Array.from({ length: 500 }, (_, i) => ({
      ...claude[0],
      created_at: new Date(Date.UTC(2026, 0, 1) + i * 6e7).toISOString(),
    }));
    const drafts = parseChatExport(JSON.stringify(many), "c.json")!;
    expect(drafts).toHaveLength(MAX_CHATS);
    expect(drafts[0].date! < drafts[drafts.length - 1].date!).toBe(true);
  });
  it("spreadSample keeps short lists untouched", () => {
    expect(spreadSample([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(spreadSample([1, 2, 3, 4], 2)).toEqual([1, 3]);
  });
});

describe("normalizeExtraction", () => {
  it("keeps valid rows and repairs bad dates and categories", () => {
    const { drafts, note } = normalizeExtraction(
      {
        rows: [
          { date: "2026-03-12", text: "Paid to Swiggy DEBIT ₹450", category: "finance" },
          { date: "12 March", text: "Instagram 3h 20m", category: "made-up" },
          { date: null, text: "   " },
          "garbage",
        ],
        note: "Page 2 was blurry",
      },
      "screenshot.png",
      "screenTime",
    );
    expect(drafts).toEqual([
      { source: "screenshot.png", date: "2026-03-12", text: "Paid to Swiggy DEBIT ₹450", category: "finance" },
      { source: "screenshot.png", date: null, text: "Instagram 3h 20m", category: "screenTime" },
    ]);
    expect(note).toBe("Page 2 was blurry");
  });
  it("uses the expected category when nothing else is known", () => {
    expect(normalizeExtraction({ rows: [{ text: "beach at sunset" }] }, "a.jpg", "photos").drafts[0].category).toBe("photos");
    expect(normalizeExtraction(null, "a.jpg", "photos")).toEqual({ drafts: [], note: "" });
  });
  it("builds a prompt focused on the expected kind of file", () => {
    expect(extractPrompt("finance", "PhonePe.pdf").user).toContain("DEBIT or CREDIT");
    expect(extractPrompt("photos", "a.jpg").user).toContain("Never identify people");
  });
});

describe("photo batches and file-name dates", () => {
  it("reads dates from file names", () => {
    expect(dateFromFileName("2026-03-goa.jpg")).toBe("2026-03");
    expect(dateFromFileName("2026_07_14 beach.png")).toBe("2026-07-14");
    expect(dateFromFileName("IMG_0042.jpg")).toBeNull();
  });
  it("falls back to the row's own file name for the date", () => {
    const names = ["2026-03-goa.jpg", "2026-07-run.jpg"];
    const { drafts } = normalizeExtraction(
      {
        rows: [
          { file: "2026-07-run.jpg", date: null, text: "Morning run by the lake" },
          { date: null, text: "No file named" },
          { file: "invented.jpg", date: null, text: "Unknown file" },
        ],
      },
      names[0],
      "photos",
      names,
    );
    expect(drafts.map((d) => d.date)).toEqual(["2026-07", null, null]);
  });
  it("lists every file of a batch in the prompt", () => {
    expect(extractPrompt("photos", ["a.jpg", "b.jpg"]).user).toContain("Files, in order: a.jpg, b.jpg");
    expect(extractPrompt("productivity", "graph.png").user).toContain("GitHub contribution graph");
  });
});

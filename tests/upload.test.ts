import { describe, expect, it } from "vitest";
import {
  bytesToBase64,
  extractedDoc,
  fileKind,
  isEncryptedPdf,
  jsonToDoc,
  LOCKED_PDF_MESSAGE,
  MAX_PDF_BYTES,
  MAX_TEXT_BYTES,
  planBatches,
  scaledSize,
  sizeError,
  stripDataUrl,
} from "@/lib/upload";

const chatExport = JSON.stringify([
  {
    title: "Goa itinerary",
    create_time: 1781956800,
    mapping: { a: { message: { author: { role: "user" }, create_time: 1, content: { parts: ["Plan a Goa trip"] } } } },
  },
]);

describe("fileKind", () => {
  it("classifies by extension, then MIME type", () => {
    expect(fileKind("notes.md")).toBe("text");
    expect(fileKind("cal.ics")).toBe("text");
    expect(fileKind("conversations.json")).toBe("json");
    expect(fileKind("PhonePe.pdf")).toBe("pdf");
    expect(fileKind("IMG_001.HEIC")).toBe("image");
    expect(fileKind("shot", "image/png")).toBe("image");
    expect(fileKind("archive.zip", "application/zip")).toBe("unsupported");
  });
});

describe("sizeError", () => {
  it("allows big chat exports but caps text and PDFs", () => {
    expect(sizeError("c.json", "json", 60_000_000)).toBeNull();
    expect(sizeError("a.txt", "text", MAX_TEXT_BYTES + 1)).toMatch(/larger than 500 KB/);
    expect(sizeError("s.pdf", "pdf", MAX_PDF_BYTES + 1)).toMatch(/larger than 3 MB/);
    expect(sizeError("s.pdf", "pdf", 1000)).toBeNull();
    expect(sizeError("x.zip", "unsupported", 10)).toMatch(/not a supported/);
  });
});

describe("base64 helpers", () => {
  it("strips data-URL prefixes only", () => {
    expect(stripDataUrl("data:image/jpeg;base64,QUJD")).toBe("QUJD");
    expect(stripDataUrl("QUJD")).toBe("QUJD");
  });
  it("encodes bytes, including large buffers", () => {
    expect(bytesToBase64(new TextEncoder().encode("ABC"))).toBe("QUJD");
    const big = new Uint8Array(100_000).fill(65);
    expect(atob(bytesToBase64(big))).toHaveLength(100_000);
  });
});

describe("scaledSize", () => {
  it("fits the longest side and never upscales", () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(1000, 3200)).toEqual({ width: 500, height: 1600 });
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("jsonToDoc", () => {
  it("stores chat exports as a compact ExtractedDoc in the aiChats category", () => {
    const doc = jsonToDoc("conversations.json", chatExport, "journal");
    expect(doc?.category).toBe("aiChats");
    const parsed = JSON.parse(doc!.content);
    expect(parsed.kind).toBe("yearwise-extract");
    expect(parsed.rows[0]).toMatchObject({ date: "2026-06-20", category: "aiChats" });
    expect(parsed.rows[0].text).toContain("Goa itinerary");
  });
  it("keeps small non-chat JSON as text and drops huge non-chat JSON", () => {
    expect(jsonToDoc("log.json", '{"a":1}', "productivity")).toEqual({ name: "log.json", content: '{"a":1}', category: "productivity" });
    expect(jsonToDoc("big.json", `"${"x".repeat(MAX_TEXT_BYTES + 10)}"`)).toBeNull();
  });
  it("extractedDoc wraps rows with the marker kind", () => {
    const doc = extractedDoc("shot.png", [{ date: null, text: "Paid ₹40", category: "finance" }], "finance");
    expect(JSON.parse(doc.content)).toEqual({ kind: "yearwise-extract", rows: [{ date: null, text: "Paid ₹40", category: "finance" }] });
  });
});

describe("locked PDFs and image batches", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  it("detects password-protected PDFs", () => {
    expect(isEncryptedPdf(bytes("%PDF-1.7\ntrailer << /Root 1 0 R /Encrypt 5 0 R >>"))).toBe(true);
    expect(isEncryptedPdf(bytes("%PDF-1.7\ntrailer << /Root 1 0 R >>"))).toBe(false);
    expect(LOCKED_PDF_MESSAGE).toMatch(/password-protected/);
  });
  it("splits images by count and by size, keeping order", () => {
    const img = (n: number, size = 10) => ({ id: n, data: "A".repeat(size) });
    expect(
      planBatches(
        [1, 2, 3, 4, 5, 6, 7].map((n) => img(n)),
        3,
      ).map((b) => b.map((i) => i.id)),
    ).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(planBatches([img(1, 60), img(2, 60), img(3, 30)], 6, 100).map((b) => b.map((i) => i.id))).toEqual([[1], [2, 3]]);
    expect(planBatches([img(1, 500)], 6, 100)).toHaveLength(1); // one oversized image still gets its own request
    expect(planBatches([])).toEqual([]);
  });
});

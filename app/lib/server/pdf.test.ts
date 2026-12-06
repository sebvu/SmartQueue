import { beforeEach, describe, expect, it } from "vitest";
import { PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
import { decodePDFRawStream } from "pdf-lib/cjs/core/streams/decode";
import { resetStore } from "./store";
import * as repo from "./repo";
import { generateReport, type Report } from "./reportService";
import { pdfCell, pdfSafe, reportToPdf } from "./pdf";
import { GET as reportsGet } from "@/app/api/admin/reports/route";
import { POST as login } from "@/app/api/auth/login/route";
import { DEMO_PASSWORD } from "./config";

const text = (bytes: Uint8Array) => Buffer.from(bytes.slice(0, 5)).toString("latin1");
const pages = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPageCount();

// Decompresses the page content streams so a test can read the drawn text.
async function extractedText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  const chunks: string[] = [];
  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    const refs = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    for (const ref of refs) {
      const stream = doc.context.lookup(ref);
      if (stream instanceof PDFRawStream) {
        const raw = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
        chunks.push(raw.replace(/<([0-9A-Fa-f]*)>/g, (_, hex: string) => Buffer.from(hex, "hex").toString("latin1")));
      }
    }
  }
  return chunks.join("\n");
}

function sampleReport(rows: number, overrides: Partial<Report> = {}): Report {
  return {
    type: "history",
    title: "Visit history",
    description: "One row for every visit to a queue.",
    generatedAt: "2026-12-04T18:00:00.000Z",
    filters: { from: null, to: null, queueId: null, orgId: null },
    columns: [
      { key: "name", label: "Name" },
      { key: "joined", label: "Joined" },
      { key: "wait", label: "Wait (min)" },
    ],
    rows: Array.from({ length: rows }, (_, i) => ({ name: `Person ${i}`, joined: "2026-09-28T14:15:00.000Z", wait: i })),
    queues: [{ queueId: "q1", name: "General Advising", orgId: "o1" }],
    organizations: [{ orgId: "o1", name: "University Student Services" }],
    ...overrides,
  };
}

describe("pdfSafe and pdfCell", () => {
  it("swaps fancy punctuation and replaces characters the PDF font cannot draw", () => {
    expect(pdfSafe("“Hi” – it’s…")).toBe('"Hi" - it\'s...');
    expect(pdfSafe("Sam \u{1F600} 漢")).toBe("Sam ? ?");
    expect(pdfSafe("line\none\ttwo")).toBe("line one two");
  });
  it("formats cells", () => {
    expect(pdfCell(null)).toBe("");
    expect(pdfCell(undefined)).toBe("");
    expect(pdfCell(11.6)).toBe("11.6");
    expect(pdfCell("2026-09-28T14:15:00.000Z")).toBe("2026-09-28 14:15");
    expect(pdfCell("General Advising")).toBe("General Advising");
  });
});

describe("reportToPdf", () => {
  it("makes a real PDF file named after the report", async () => {
    const { filename, bytes } = await reportToPdf(sampleReport(3));
    expect(filename).toBe("queuesmart-history-2026-12-04.pdf");
    expect(text(bytes)).toBe("%PDF-");
    expect(await pages(bytes)).toBe(1);
  });
  it("adds pages when there are many rows", async () => {
    const { bytes } = await reportToPdf(sampleReport(200));
    expect(await pages(bytes)).toBeGreaterThan(1);
  });
  it("handles no rows, odd characters, long text and wide tables without failing", async () => {
    expect(await pages((await reportToPdf(sampleReport(0))).bytes)).toBe(1);
    const odd = sampleReport(1, {
      description: "A long description ".repeat(30),
      filters: { from: "2026-09-01", to: "2026-09-30", queueId: "q1", orgId: null },
      columns: Array.from({ length: 14 }, (_, i) => ({ key: `c${i}`, label: `Column number ${i}` })),
      rows: [Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`c${i}`, i === 0 ? "Sam \u{1F600} ".repeat(40) : null]))],
    });
    expect(await pages((await reportToPdf(odd)).bytes)).toBe(1);
  });
  it("names the queue in the filter line, or falls back to the id", async () => {
    const known = sampleReport(1, { filters: { from: null, to: null, queueId: "q1", orgId: null } });
    const unknown = sampleReport(1, { filters: { from: null, to: null, queueId: "zz", orgId: null } });
    expect(text((await reportToPdf(known)).bytes)).toBe("%PDF-");
    expect(text((await reportToPdf(unknown)).bytes)).toBe("%PDF-");
  });
  it("names the organization in the filter line instead of claiming all queues", async () => {
    const scoped = sampleReport(1, { filters: { from: null, to: null, queueId: null, orgId: "o1" } });
    const content = await extractedText((await reportToPdf(scoped)).bytes);
    expect(content).toContain("Organization: University Student Services");
    expect(content).not.toContain("Queue: All queues");

    const unknown = sampleReport(1, { filters: { from: null, to: null, queueId: null, orgId: "zz" } });
    expect(await extractedText((await reportToPdf(unknown)).bytes)).toContain("Organization: zz");
  });
  it("turns every real report type into a PDF", async () => {
    await resetStore();
    const admin = (await repo.findUserByEmail("admin@example.com"))!;
    for (const type of ["summary", "queues", "users", "history"]) {
      const { bytes } = await reportToPdf(await generateReport(admin, { type }));
      expect(text(bytes)).toBe("%PDF-");
    }
  });
});

describe("GET /api/admin/reports?format=pdf", () => {
  beforeEach(async () => {
    await resetStore();
  });
  async function cookieFor(email: string) {
    const res = await login(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password: DEMO_PASSWORD }),
      }),
    );
    return (res.headers.get("set-cookie") ?? "").split(";")[0];
  }
  const get = (query: string, cookie?: string) =>
    reportsGet(new Request(`http://localhost/api/admin/reports?${query}`, { headers: cookie ? { cookie } : {} }));

  it("downloads a PDF for an administrator", async () => {
    const res = await get("type=queues&format=pdf", await cookieFor("admin@example.com"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="queuesmart-queues-\d{4}-\d{2}-\d{2}\.pdf"$/);
    expect(text(new Uint8Array(await res.arrayBuffer()))).toBe("%PDF-");
  });
  it("keeps the same rules as the other formats", async () => {
    expect((await get("format=pdf")).status).toBe(401);
    expect((await get("format=pdf", await cookieFor("sam@example.com"))).status).toBe(200);
    expect((await get("format=xlsx", await cookieFor("admin@example.com"))).status).toBe(400);
    expect((await get("format=pdf&from=2026-10-01&to=2026-09-01", await cookieFor("admin@example.com"))).status).toBe(400);
  });
});
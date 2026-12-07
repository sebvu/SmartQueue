import { requireUser } from "@/app/lib/server/auth";
import { ApiError, handle, ok } from "@/app/lib/server/http";
import { reportToPdf } from "@/app/lib/server/pdf";
import { generateReport, reportToCsv } from "@/app/lib/server/reportService";

// GET /api/admin/reports?type=summary|queues|users|history&from=YYYY-MM-DD&to=YYYY-MM-DD&orgId=...&queueId=...&format=json|csv|pdf
// Any signed-in account; reports cover the organizations they own or administer. Every parameter is optional (type defaults to summary, format to json).
// format=csv downloads the report as a CSV file, format=pdf as a PDF file.
export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  const params = new URL(request.url).searchParams;

  const format = params.get("format") ?? "json";
  if (format !== "json" && format !== "csv" && format !== "pdf") {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      format: "Format must be json, csv or pdf.",
    });
  }

  const report = await generateReport(user, {
    type: params.get("type"),
    from: params.get("from"),
    to: params.get("to"),
    queueId: params.get("queueId"),
    orgId: params.get("orgId"),
  });

  if (format === "csv") {
    const { filename, text } = reportToCsv(report);
    return new Response(text, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }
  if (format === "pdf") {
    const { filename, bytes } = await reportToPdf(report);
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return ok(report);
});

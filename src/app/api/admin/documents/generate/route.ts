import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { generatePdf, generateCsv, generateExcel, generateHtmlReport } from "@/lib/document-gen";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const wsId = (session.user as any).workspaceId;

  const body = await req.json();
  const format = (body.format as string) || "pdf";
  const title = (body.title as string) || "Document";
  const content = body.content || { title, summary: "", sections: [] };
  const filename = body.filename || title.toLowerCase().replace(/\s+/g, "-");

  const profile = await db.CompanyProfile.get({ workspaceId: wsId }).catch(() => null);

  try {
    if (format === "csv") {
      const headers = body.headers as string[] || [];
      const rows = body.rows as string[][] || [];
      const csv = generateCsv(headers, rows);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${filename}.csv"`,
        },
      });
    }

    if (format === "xlsx") {
      const headers = body.headers as string[] || [];
      const rows = body.rows as string[][] || [];
      const buf = await generateExcel(headers, rows);
      return new NextResponse(buf, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
        },
      });
    }

    if (format === "html") {
      const html = generateHtmlReport(content, profile);
      return new NextResponse(html, {
        headers: {
          "Content-Type": "text/html",
          "Content-Disposition": `inline; filename="${filename}.html"`,
        },
      });
    }

    const pdf = await generatePdf(content, profile);
    return new NextResponse(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Document generation failed" }, { status: 500 });
  }
}

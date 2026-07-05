import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { stringify } from "csv-stringify/sync";
import type { CompanyProfile } from "@/models/companyProfile";

type DocSection = {
  title: string;
  findings: string[];
  data?: unknown;
};

type DocTable = {
  headers: string[];
  rows: string[][];
};

type DocContent = {
  title: string;
  summary?: string;
  sections: DocSection[];
  tables?: DocTable[];
  type?: "report" | "letter" | "proposal" | "invoice" | "summary";
  recipientName?: string;
  recipientAddress?: string;
  date?: string;
};

function letterheadHtml(profile: CompanyProfile | null): string {
  if (!profile) return "";
  const name = profile.companyName || "";
  const logo = profile.logoBase64
    ? `<img src="data:image/png;base64,${profile.logoBase64}" style="max-height:60px;max-width:200px;object-fit:contain" alt="Logo" />`
    : profile.logoUrl
      ? `<img src="${profile.logoUrl}" style="max-height:60px;max-width:200px;object-fit:contain" alt="Logo" />`
      : "";
  const align = profile.letterheadLogoAlign || "left";
  const color = profile.brandColor || "#2563eb";
  return `
  <div style="border-bottom:2px solid ${color};padding-bottom:12px;margin-bottom:24px;text-align:${align}">
    ${logo ? `<div style="margin-bottom:8px">${logo}</div>` : ""}
    <div style="font-size:20px;font-weight:700;color:${color}">${profile.letterheadTitle || name}</div>
    ${profile.letterheadSubtitle ? `<div style="font-size:13px;color:#6b7280">${profile.letterheadSubtitle}</div>` : ""}
    <div style="font-size:12px;color:#9ca3af;margin-top:4px">
      ${[profile.address, profile.phone, profile.email].filter(Boolean).join(" | ")}
    </div>
  </div>`;
}

function letterheadFooterHtml(profile: CompanyProfile | null): string {
  if (!profile || !profile.letterheadFooter) return "";
  return `<div style="border-top:1px solid #e5e7eb;padding-top:8px;margin-top:32px;font-size:11px;color:#9ca3af;text-align:center">${profile.letterheadFooter}</div>`;
}

function sectionsHtml(sections: DocSection[]): string {
  return sections.map((s) => `
    <div style="margin-bottom:20px">
      <h2 style="font-size:16px;font-weight:600;color:#1f2937;margin:0 0 8px">${s.title}</h2>
      ${Array.isArray(s.findings) ? s.findings.map((f) => `<p style="font-size:13px;color:#374151;margin:4px 0;line-height:1.5">${f}</p>`).join("") : ""}
    </div>
  `).join("");
}

function tablesHtml(tables?: DocTable[]): string {
  if (!tables || tables.length === 0) return "";
  return tables.map((t) => `
    <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px">
      <thead>
        <tr style="background:#f3f4f6">
          ${t.headers.map((h) => `<th style="padding:8px 12px;text-align:left;font-weight:600;color:#374151;border:1px solid #e5e7eb">${h}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${t.rows.map((r) => `<tr>${r.map((c) => `<td style="padding:8px 12px;border:1px solid #e5e7eb;color:#4b5563">${c}</td>`).join("")}</tr>`).join("")}
      </tbody>
    </table>
  `).join("");
}

export function generateHtmlReport(content: DocContent, profile: CompanyProfile | null): string {
  const color = profile?.brandColor || "#2563eb";
  const recipientSection = content.recipientName ? `
    <div style="margin-bottom:24px">
      <p style="font-size:13px;color:#374151;margin:2px 0">${content.recipientName}</p>
      ${content.recipientAddress ? `<p style="font-size:13px;color:#374151;margin:2px 0">${content.recipientAddress}</p>` : ""}
    </div>` : "";
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:40px;color:#1f2937;background:#fff;max-width:800px;margin:0 auto }
  h1 { font-size:22px;color:${color};margin:0 0 4px }
  .meta { font-size:12px;color:#9ca3af;margin-bottom:24px }
  ul { padding-left:20px } li { font-size:13px;color:#374151;margin:4px 0 }
</style></head><body>
  ${letterheadHtml(profile)}
  <h1>${content.title}</h1>
  <div class="meta">${content.date || new Date().toLocaleDateString()}${content.type ? ` &middot; ${content.type.charAt(0).toUpperCase() + content.type.slice(1)}` : ""}</div>
  ${recipientSection}
  ${content.summary ? `<p style="font-size:14px;color:#4b5563;margin-bottom:20px;line-height:1.6">${content.summary}</p>` : ""}
  ${sectionsHtml(content.sections)}
  ${tablesHtml(content.tables)}
  ${letterheadFooterHtml(profile)}
</body></html>`;
}

export async function generatePdf(content: DocContent, profile: CompanyProfile | null): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  let page = pdfDoc.addPage([612, 792]);
  const { width, height } = page.getSize();
  const margin = 50;
  let y = height - margin;
  const fs = 10;
  const lh = 14;

  function addText(text: string, size: number, opts?: { bold?: boolean; color?: number[]; x?: number }) {
    const f = opts?.bold ? boldFont : font;
    const c = opts?.color || [0.12, 0.18, 0.29];
    page.drawText(text, { x: opts?.x ?? margin, y, size, font: f, color: rgb(c[0], c[1], c[2]) });
    y -= size + 4;
  }

  function checkPage() {
    if (y < margin + 100) {
      page = pdfDoc.addPage([612, 792]);
      y = height - margin;
    }
  }

  if (profile) {
    const color = profile.brandColor || "#2563eb";
    const c = [parseInt(color.slice(1, 3), 16) / 255, parseInt(color.slice(3, 5), 16) / 255, parseInt(color.slice(5, 7), 16) / 255];
    if (profile.companyName) {
      addText(profile.companyName, 16, { bold: true, color: c });
      checkPage();
    }
    page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 1.5, color: rgb(c[0], c[1], c[2]) });
    y -= 4;
    if (profile.address) { addText(profile.address, 8, { color: [0.42, 0.45, 0.5] }); checkPage(); }
    if (profile.phone) { addText(profile.phone, 8, { color: [0.42, 0.45, 0.5] }); checkPage(); }
    y -= 8;
    checkPage();
  }

  addText(content.title, 14, { bold: true });
  checkPage();
  addText(content.date || new Date().toLocaleDateString(), 8, { color: [0.6, 0.63, 0.68] });
  checkPage();
  y -= 4;

  if (content.recipientName) {
    addText(content.recipientName, 10, { bold: true });
    checkPage();
    if (content.recipientAddress) { addText(content.recipientAddress, 9, { color: [0.42, 0.45, 0.5] }); checkPage(); }
    y -= 4;
    checkPage();
  }

  if (content.summary) {
    checkPage();
    const words = content.summary.split(" ");
    let line = "";
    for (const w of words) {
      if ((line + " " + w).length > 80) { addText(line, fs); checkPage(); line = w; }
      else line = line ? line + " " + w : w;
    }
    if (line) { addText(line, fs); checkPage(); }
    y -= 4;
    checkPage();
  }

  for (const section of content.sections) {
    checkPage();
    addText(section.title, 12, { bold: true });
    checkPage();
    for (const finding of section.findings) {
      checkPage();
      const words = finding.split(" ");
      let line = "";
      for (const w of words) {
        if ((line + " " + w).length > 85) { addText(line, fs); checkPage(); line = w; }
        else line = line ? line + " " + w : w;
      }
      if (line) { addText(line, fs); checkPage(); }
    }
    y -= 4;
    checkPage();
  }

  if (content.tables) {
    for (const table of content.tables) {
      checkPage();
      const colW = (width - margin * 2) / Math.max(table.headers.length, 1);
      y -= 4;
      page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.5, color: rgb(0.6, 0.63, 0.68) });
      y -= 2;
      table.headers.forEach((h, i) => {
        page.drawText(h, { x: margin + i * colW + 2, y, size: 9, font: boldFont, color: rgb(0.2, 0.22, 0.29) });
      });
      y -= 12;
      for (const row of table.rows) {
        checkPage();
        row.forEach((c, i) => {
          page.drawText(c.slice(0, Math.floor(colW / 5)), { x: margin + i * colW + 2, y, size: 8, font, color: rgb(0.3, 0.33, 0.38) });
        });
        y -= 10;
      }
      y -= 4;
      checkPage();
    }
  }

  if (profile?.letterheadFooter) {
    y = margin + 20;
    page.drawLine({ start: { x: margin, y: y + 4 }, end: { x: width - margin, y: y + 4 }, thickness: 0.5, color: rgb(0.6, 0.63, 0.68) });
    addText(profile.letterheadFooter, 7, { color: [0.6, 0.63, 0.68] });
  }

  return Buffer.from(await pdfDoc.save());
}

export function generateCsv(headers: string[], rows: string[][]): string {
  return stringify([headers, ...rows]);
}

export async function generateExcel(headers: string[], rows: string[][]): Promise<Buffer> {
  const mod = await import("exceljs");
  const ExcelJS = mod.default || mod;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report");
  ws.addRow(headers).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => { if (c) c.width = 20; });
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

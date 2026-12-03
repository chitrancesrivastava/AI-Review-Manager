import ExcelJS from 'exceljs';
import type {
  ActionTask,
  BusinessProfile,
  CustomerReview,
  WeeklyReport,
} from '../../shared/types';
import type { WorkspaceBootstrap } from './api';

export type ExportScope = 'all' | 'reviews' | 'tasks' | 'reports';
export type DateRangePreset = 'all' | '7d' | '30d' | 'custom';

export interface ExportOptions {
  scope: ExportScope;
  datePreset: DateRangePreset;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  modeLabel: 'Production (Supabase)' | 'Demo Mode';
}

export interface ExportResult {
  filename: string;
  sheetsCreated: string[];
  rowCount: number;
}

function resolveDateBounds(options: ExportOptions): { startMs?: number; endMs?: number; label: string } {
  const now = new Date();
  if (options.datePreset === '7d') {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return {
      startMs: start.getTime(),
      endMs: now.getTime(),
      label: `Last 7 Days (${start.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)})`,
    };
  }
  if (options.datePreset === '30d') {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      startMs: start.getTime(),
      endMs: now.getTime(),
      label: `Last 30 Days (${start.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)})`,
    };
  }
  if (options.datePreset === 'custom') {
    const startMs = options.startDate ? new Date(`${options.startDate}T00:00:00`).getTime() : undefined;
    const endMs = options.endDate ? new Date(`${options.endDate}T23:59:59.999`).getTime() : undefined;
    return {
      startMs,
      endMs,
      label: `${options.startDate || 'Start'} to ${options.endDate || 'Present'}`,
    };
  }
  return { label: 'All Dates' };
}

function inRange(isoOrDate: string | undefined, startMs?: number, endMs?: number): boolean {
  if (!startMs && !endMs) return true;
  if (!isoOrDate) return true;
  const t = new Date(isoOrDate).getTime();
  if (Number.isNaN(t)) return true;
  if (startMs && t < startMs) return false;
  if (endMs && t > endMs) return false;
  return true;
}

function styleMetadataAndHeader(
  ws: ExcelJS.Worksheet,
  business: BusinessProfile,
  sheetTitle: string,
  dateLabel: string,
  modeLabel: string,
  headers: string[],
  widths: number[]
) {
  ws.views = [{ state: 'frozen', ySplit: 4 }];

  // Row 1: Business & Sheet Title
  const r1 = ws.addRow([`${business.businessName} (${business.businessType}${business.city ? ` · ${business.city}` : ''}) — ${sheetTitle}`]);
  r1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  r1.height = 22;

  // Row 2: Export Metadata & Timestamp (strictly non-sensitive info only)
  const r2 = ws.addRow([
    `Exported At: ${new Date().toLocaleString('en-IN')} | Date Filter: ${dateLabel} | Mode: ${modeLabel}`,
  ]);
  r2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  r2.height = 18;

  // Row 3: Spacer
  ws.addRow([]);

  // Row 4: Formatted Column Headings
  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0D9488' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0F766E' } },
      bottom: { style: 'medium', color: { argb: 'FF0F766E' } },
    };
  });

  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });
}

function styleDataRow(row: ExcelJS.Row, isAlt: boolean) {
  row.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    if (isAlt) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF3FAF8' },
      };
    }
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFE2ECE9' } },
    };
  });
}

function appendReviewsSheet(
  wb: ExcelJS.Workbook,
  reviews: CustomerReview[],
  business: BusinessProfile,
  dateLabel: string,
  modeLabel: string
) {
  const ws = wb.addWorksheet('Reviews');
  styleMetadataAndHeader(
    ws,
    business,
    'Customer Reviews',
    dateLabel,
    modeLabel,
    ['Review ID', 'Date', 'Rating', 'Review Text', 'Language', 'Sentiment', 'Detected Issues'],
    [22, 18, 10, 52, 14, 14, 42]
  );

  reviews.forEach((r, idx) => {
    const issues = [
      r.analysis?.mainComplaint,
      ...(r.analysis?.secondaryComplaints || []),
      ...(r.analysis?.riskReasons || []),
    ]
      .filter(Boolean)
      .join('; ');

    const row = ws.addRow([
      r.googleReviewId || r.id,
      new Date(r.reviewCreatedAt).toLocaleDateString('en-IN'),
      r.rating,
      r.comment,
      r.analysis?.detectedLanguage || 'Not Analyzed',
      r.analysis?.sentiment || 'Pending',
      issues || 'None detected',
    ]);
    styleDataRow(row, idx % 2 === 1);
  });
}

function appendAIResponsesSheet(
  wb: ExcelJS.Workbook,
  reviews: CustomerReview[],
  business: BusinessProfile,
  dateLabel: string,
  modeLabel: string
) {
  const ws = wb.addWorksheet('AI Responses');
  styleMetadataAndHeader(
    ws,
    business,
    'AI Responses & Approvals',
    dateLabel,
    modeLabel,
    ['Original Review', 'Generated Reply', 'Approval Status', 'Publication Status'],
    [48, 56, 22, 24]
  );

  reviews.forEach((r, idx) => {
    const reply = r.googleReplyText || r.approvedReplyText || r.aiDraftReply || 'No draft generated yet';
    const approvalStatus = r.ownerApproved
      ? `Approved${r.ownerApprovedAt ? ` (${new Date(r.ownerApprovedAt).toLocaleDateString('en-IN')})` : ''}`
      : r.analysis?.requiresManualApproval
        ? 'Pending Mandatory Owner Approval (High Risk)'
        : 'Pending Owner Approval';
    const pubStatus =
      r.replyStatus === 'published'
        ? `Published${r.googleReplyUpdatedAt ? ` (${new Date(r.googleReplyUpdatedAt).toLocaleDateString('en-IN')})` : ''}`
        : r.replyStatus === 'failed'
          ? `Failed (${r.publishError || 'Error'})`
          : r.replyStatus === 'approved'
            ? 'Ready to Publish'
            : r.replyStatus === 'draft_ready'
              ? 'Draft Only'
              : 'Not Started';

    const row = ws.addRow([r.comment, reply, approvalStatus, pubStatus]);
    styleDataRow(row, idx % 2 === 1);
  });
}

function appendActionTasksSheet(
  wb: ExcelJS.Workbook,
  tasks: ActionTask[],
  business: BusinessProfile,
  dateLabel: string,
  modeLabel: string
) {
  const ws = wb.addWorksheet('Action Tasks');
  styleMetadataAndHeader(
    ws,
    business,
    'Action Center Tasks',
    dateLabel,
    modeLabel,
    ['Task Title', 'Description', 'Department', 'Priority', 'Deadline', 'Status'],
    [34, 52, 24, 14, 15, 16]
  );

  tasks.forEach((t, idx) => {
    const desc = `${t.problemDescription}${t.suggestedSolution ? `\nSuggested Fix: ${t.suggestedSolution}` : ''}`;
    const row = ws.addRow([
      t.title,
      desc,
      t.assignedDepartment,
      t.priority.toUpperCase(),
      t.deadline || 'Unscheduled',
      t.status.replace('_', ' ').toUpperCase(),
    ]);
    styleDataRow(row, idx % 2 === 1);
  });
}

function appendAnalyticsSheet(
  wb: ExcelJS.Workbook,
  reviews: CustomerReview[],
  business: BusinessProfile,
  dateLabel: string,
  modeLabel: string
) {
  const ws = wb.addWorksheet('Analytics');
  styleMetadataAndHeader(
    ws,
    business,
    'Business Analytics Summary',
    dateLabel,
    modeLabel,
    ['Total Reviews', 'Average Rating', 'Sentiment Distribution', 'Common Complaints'],
    [18, 18, 40, 56]
  );

  const total = reviews.length;
  const avg =
    total > 0 ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(2)) : 0;

  const pos = reviews.filter(
    (r) => (r.analysis?.sentiment || (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral')) === 'Positive'
  ).length;
  const neu = reviews.filter(
    (r) => (r.analysis?.sentiment || (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral')) === 'Neutral'
  ).length;
  const neg = reviews.filter(
    (r) => (r.analysis?.sentiment || (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral')) === 'Negative'
  ).length;

  const sentimentDist =
    total > 0
      ? `Positive: ${pos} (${Math.round((pos / total) * 100)}%) | Neutral: ${neu} (${Math.round((neu / total) * 100)}%) | Negative: ${neg} (${Math.round((neg / total) * 100)}%)`
      : 'No reviews in selected date range';

  const complaintCounts = new Map<string, number>();
  reviews.forEach((r) => {
    if (r.analysis?.mainComplaint && r.rating <= 3) {
      complaintCounts.set(
        r.analysis.mainComplaint,
        (complaintCounts.get(r.analysis.mainComplaint) || 0) + 1
      );
    }
  });
  const commonComplaints =
    complaintCounts.size > 0
      ? Array.from(complaintCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([issue, cnt]) => `${issue} (${cnt}x)`)
          .join('\n')
      : 'No recurring complaints in selected date range';

  const summaryRow = ws.addRow([total, total > 0 ? `${avg} / 5.0` : 'N/A', sentimentDist, commonComplaints]);
  styleDataRow(summaryRow, false);
}

function appendWeeklyReportsSheet(
  wb: ExcelJS.Workbook,
  reports: WeeklyReport[],
  business: BusinessProfile,
  dateLabel: string,
  modeLabel: string
) {
  const ws = wb.addWorksheet('Weekly Reports');
  styleMetadataAndHeader(
    ws,
    business,
    'Weekly Business Reports',
    dateLabel,
    modeLabel,
    ['Reporting Period', 'Summary', 'Key Issues', 'Recommendations'],
    [28, 52, 42, 50]
  );

  reports.forEach((rep, idx) => {
    const period = `${rep.weekLabel}\n(${rep.weekStart} to ${rep.weekEnd})`;
    const keyIssues =
      rep.topComplaints.length > 0
        ? rep.topComplaints
            .map((c) => `• ${c.topic} (${c.count}x · ${c.department})`)
            .join('\n')
        : 'None reported';
    const recs =
      rep.recommendations.length > 0
        ? rep.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')
        : 'No recommendations';

    const row = ws.addRow([period, rep.executiveSummary, keyIssues, recs]);
    styleDataRow(row, idx % 2 === 1);
  });
}

export async function generateAndDownloadExcel(
  workspace: WorkspaceBootstrap,
  options: ExportOptions
): Promise<ExportResult> {
  const { startMs, endMs, label: dateLabel } = resolveDateBounds(options);

  const filteredReviews = workspace.reviews.filter((r) =>
    inRange(r.reviewCreatedAt, startMs, endMs)
  );
  const filteredTasks = workspace.tasks.filter((t) =>
    inRange(t.createdAt, startMs, endMs)
  );
  const filteredReports = workspace.reports.filter((rep) =>
    inRange(rep.createdAt || rep.weekEnd, startMs, endMs)
  );

  // Validate non-empty data for the requested scope
  if (options.scope === 'reviews' && filteredReviews.length === 0) {
    throw new Error('No reviews match the selected date range to export.');
  }
  if (options.scope === 'tasks' && filteredTasks.length === 0) {
    throw new Error('No action tasks match the selected date range to export.');
  }
  if (options.scope === 'reports' && filteredReports.length === 0) {
    throw new Error('No weekly reports match the selected date range to export.');
  }
  if (
    options.scope === 'all' &&
    filteredReviews.length === 0 &&
    filteredTasks.length === 0 &&
    filteredReports.length === 0
  ) {
    throw new Error('No business data found in the selected date range to export.');
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'AI Review Manager';
  wb.created = new Date();
  wb.modified = new Date();

  const sheetsCreated: string[] = [];
  let rowCount = 0;

  if (options.scope === 'all') {
    appendReviewsSheet(wb, filteredReviews, workspace.business, dateLabel, options.modeLabel);
    appendAIResponsesSheet(wb, filteredReviews, workspace.business, dateLabel, options.modeLabel);
    appendActionTasksSheet(wb, filteredTasks, workspace.business, dateLabel, options.modeLabel);
    appendAnalyticsSheet(wb, filteredReviews, workspace.business, dateLabel, options.modeLabel);
    appendWeeklyReportsSheet(wb, filteredReports, workspace.business, dateLabel, options.modeLabel);
    sheetsCreated.push('Reviews', 'AI Responses', 'Action Tasks', 'Analytics', 'Weekly Reports');
    rowCount = filteredReviews.length + filteredTasks.length + filteredReports.length;
  } else if (options.scope === 'reviews') {
    appendReviewsSheet(wb, filteredReviews, workspace.business, dateLabel, options.modeLabel);
    sheetsCreated.push('Reviews');
    rowCount = filteredReviews.length;
  } else if (options.scope === 'tasks') {
    appendActionTasksSheet(wb, filteredTasks, workspace.business, dateLabel, options.modeLabel);
    sheetsCreated.push('Action Tasks');
    rowCount = filteredTasks.length;
  } else if (options.scope === 'reports') {
    appendWeeklyReportsSheet(wb, filteredReports, workspace.business, dateLabel, options.modeLabel);
    sheetsCreated.push('Weekly Reports');
    rowCount = filteredReports.length;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const safeSlug = (workspace.business.businessName || 'business')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${safeSlug}-${options.scope}-${stamp}.xlsx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  return { filename, sheetsCreated, rowCount };
}

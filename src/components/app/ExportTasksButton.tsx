import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { subWeeks, subMonths, isAfter, format } from "date-fns";
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, HeadingLevel, AlignmentType, WidthType, BorderStyle, ShadingType, ImageRun, Header, Footer, PageNumber, TabStopType, TabStopPosition } from "docx";
import { saveAs } from "file-saver";
import type { Task } from "@/hooks/useTasks";
import type { Project } from "@/hooks/useProjects";
import sotasLogo from "@/assets/sotas-logo.png";
import { useProGate } from "./ProGate";

const SOTAS_PRIMARY = "0F1B3D";
const SOTAS_INK = "0F172A";
const SOTAS_MUTED = "64748B";
const SOTAS_BORDER = "E2E8F0";
const SOTAS_SOFT = "EEF1F8";

const PERIOD_OPTIONS = [
  { label: "This week", value: "1w", fn: () => subWeeks(new Date(), 1) },
  { label: "Last 2 weeks", value: "2w", fn: () => subWeeks(new Date(), 2) },
  { label: "Last 3 weeks", value: "3w", fn: () => subWeeks(new Date(), 3) },
  { label: "This month", value: "1m", fn: () => subMonths(new Date(), 1) },
] as const;

interface Props {
  tasks: Task[];
  projects: Project[];
}

export function ExportTasksButton({ tasks, projects }: Props) {
  const [exporting, setExporting] = useState(false);
  const { gate: gatePro, modal: proModal } = useProGate();

  const handleExport = async (periodLabel: string, since: Date) => {
    if (gatePro("PDF reports & exports")) return;
    const completed = tasks
      .filter((t) => t.completed && t.completed_at && isAfter(new Date(t.completed_at), since))
      .sort((a, b) => new Date(b.completed_at!).getTime() - new Date(a.completed_at!).getTime());

    if (completed.length === 0) {
      toast.info("No completed tasks", { description: `No tasks completed in "${periodLabel}".` });
      return;
    }

    setExporting(true);
    try {
      const projectMap = new Map(projects.map((p) => [p.id, p.name]));

      // Load logo as ArrayBuffer for ImageRun
      const logoBuf = await fetch(sotasLogo).then((r) => r.arrayBuffer());

      const cellBorder = { style: BorderStyle.SINGLE, size: 1, color: SOTAS_BORDER };
      const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };
      const cellMargins = { top: 80, bottom: 80, left: 120, right: 120 };

      const headerShading = { fill: SOTAS_PRIMARY, type: ShadingType.CLEAR, color: "auto" };
      const altShading = { fill: "F8FAFC", type: ShadingType.CLEAR, color: "auto" };

      const headerCellProps = (width: number) => ({
        width: { size: width, type: WidthType.DXA },
        borders,
        margins: cellMargins,
        shading: headerShading,
        verticalAlign: "center" as const,
      });

      const headerText = (text: string) =>
        new Paragraph({
          children: [new TextRun({ text: text.toUpperCase(), bold: true, color: "FFFFFF", font: "Consolas", size: 18, characterSpacing: 20 })],
        });

      const bodyText = (text: string, color = SOTAS_INK) =>
        new Paragraph({
          children: [new TextRun({ text, font: "Inter", size: 20, color })],
        });

      // Priority badge with colored dot
      const priorityCell = (p: number) => {
        const colors = ["94A3B8", "3B82F6", "F59E0B", "EF4444", "DC2626"];
        const labels = ["None", "Low", "Medium", "High", "Urgent"];
        return new Paragraph({
          children: [
            new TextRun({ text: "● ", color: colors[p] ?? colors[0], font: "Arial", size: 22 }),
            new TextRun({ text: labels[p] ?? "None", font: "Inter", size: 20, color: SOTAS_INK }),
          ],
        });
      };

      const colWidths = [4200, 1700, 1700, 1760];

      const tableRows = [
        new TableRow({
          tableHeader: true,
          children: [
            new TableCell({ ...headerCellProps(colWidths[0]), children: [headerText("Task")] }),
            new TableCell({ ...headerCellProps(colWidths[1]), children: [headerText("Completed")] }),
            new TableCell({ ...headerCellProps(colWidths[2]), children: [headerText("Priority")] }),
            new TableCell({ ...headerCellProps(colWidths[3]), children: [headerText("Folder")] }),
          ],
        }),
        ...completed.map(
          (t, i) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: colWidths[0], type: WidthType.DXA },
                  borders,
                  margins: cellMargins,
                  shading: i % 2 === 1 ? altShading : undefined,
                  children: [bodyText(t.title)],
                }),
                new TableCell({
                  width: { size: colWidths[1], type: WidthType.DXA },
                  borders,
                  margins: cellMargins,
                  shading: i % 2 === 1 ? altShading : undefined,
                  children: [bodyText(t.completed_at ? format(new Date(t.completed_at), "MMM d, yyyy") : "—", SOTAS_MUTED)],
                }),
                new TableCell({
                  width: { size: colWidths[2], type: WidthType.DXA },
                  borders,
                  margins: cellMargins,
                  shading: i % 2 === 1 ? altShading : undefined,
                  children: [priorityCell(t.priority ?? 0)],
                }),
                new TableCell({
                  width: { size: colWidths[3], type: WidthType.DXA },
                  borders,
                  margins: cellMargins,
                  shading: i % 2 === 1 ? altShading : undefined,
                  children: [bodyText(t.project_id ? projectMap.get(t.project_id) ?? "—" : "—", SOTAS_MUTED)],
                }),
              ],
            })
        ),
      ];

      const brandHeader = new Header({
        children: [
          new Paragraph({
            tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
            border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: SOTAS_PRIMARY, space: 6 } },
            children: [
              new ImageRun({
                type: "png",
                data: logoBuf,
                transformation: { width: 28, height: 28 },
                altText: { title: "Sotas", description: "Sotas logo", name: "sotas-logo" },
              }),
              new TextRun({ text: "  Sotas", bold: true, font: "Calibri", size: 28, color: SOTAS_INK }),
              new TextRun({ text: "   Master Your Time", font: "Consolas", size: 14, color: SOTAS_MUTED, characterSpacing: 20 }),
              new TextRun({ text: "\tCompleted Tasks Report", font: "Consolas", size: 14, color: SOTAS_PRIMARY, characterSpacing: 20 }),
            ],
          }),
        ],
      });

      const brandFooter = new Footer({
        children: [
          new Paragraph({
            tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
            children: [
              new TextRun({ text: "GENERATED BY ", font: "Consolas", size: 14, color: SOTAS_MUTED, characterSpacing: 20 }),
              new TextRun({ text: "SOTAS", bold: true, font: "Consolas", size: 14, color: SOTAS_PRIMARY, characterSpacing: 20 }),
              new TextRun({ text: `\tPAGE `, font: "Consolas", size: 14, color: SOTAS_MUTED, characterSpacing: 20 }),
              new TextRun({ children: [PageNumber.CURRENT], font: "Consolas", size: 14, color: SOTAS_MUTED }),
              new TextRun({ text: " / ", font: "Consolas", size: 14, color: SOTAS_MUTED }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], font: "Consolas", size: 14, color: SOTAS_MUTED }),
            ],
          }),
        ],
      });

      // Summary cards row (3 cells)
      const summaryCell = (label: string, value: string) =>
        new TableCell({
          width: { size: 3120, type: WidthType.DXA },
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
          },
          margins: { top: 160, bottom: 160, left: 200, right: 200 },
          shading: { fill: SOTAS_SOFT, type: ShadingType.CLEAR, color: "auto" },
          children: [
            new Paragraph({
              spacing: { after: 80 },
              children: [new TextRun({ text: label.toUpperCase(), font: "Consolas", size: 14, color: SOTAS_MUTED, characterSpacing: 20 })],
            }),
            new Paragraph({
              children: [new TextRun({ text: value, bold: true, font: "Calibri", size: 28, color: SOTAS_PRIMARY })],
            }),
          ],
        });

      const summaryTable = new Table({
        width: { size: 9360, type: WidthType.DXA },
        columnWidths: [3120, 3120, 3120],
        rows: [
          new TableRow({
            children: [
              summaryCell("Period", periodLabel),
              summaryCell("Completed", String(completed.length)),
              summaryCell("Generated", format(new Date(), "MMM d, yyyy")),
            ],
          }),
        ],
      });

      const doc = new Document({
        styles: {
          default: { document: { run: { font: "Inter", size: 22, color: SOTAS_INK } } },
        },
        sections: [
          {
            properties: {
              page: {
                size: { width: 12240, height: 15840 },
                margin: { top: 1800, right: 1440, bottom: 1440, left: 1440 },
              },
            },
            headers: { default: brandHeader },
            footers: { default: brandFooter },
            children: [
              new Paragraph({
                spacing: { before: 200, after: 240 },
                children: [
                  new TextRun({ text: "Completed Tasks", bold: true, font: "Calibri", size: 44, color: SOTAS_INK }),
                ],
              }),
              summaryTable,
              new Paragraph({ spacing: { after: 240 }, children: [new TextRun("")] }),
              new Table({
                width: { size: 9360, type: WidthType.DXA },
                columnWidths: colWidths,
                rows: tableRows,
              }),
            ],
          },
        ],
      });

      const buffer = await Packer.toBlob(doc);
      const filename = `sotas-report-${format(new Date(), "yyyy-MM-dd")}.docx`;
      saveAs(buffer, filename);
      toast.success("Report exported", { description: filename });
    } catch (err) {
      console.error(err);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50"
            disabled={exporting}
            aria-label="Export"
            title="Export"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Export</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {PERIOD_OPTIONS.map((p) => (
            <DropdownMenuItem key={p.value} onClick={() => handleExport(p.label, p.fn())}>
              {p.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {proModal}
    </>
  );
}

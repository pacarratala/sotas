import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, Download } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  DEFAULT_REPORT_CONFIG,
  INTRO_NOTE_MAX,
  formatPeriodLabel,
  normalizeForFormat,
  type ReportConfig,
  type ReportFormat,
  type ReportPeriod,
  type ReportSections,
} from "@/lib/report-config";
import { buildReportData } from "@/lib/report-data";
import { ReportPreview, type ReportPreviewData } from "./ReportPreview";

interface ExportReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientName: string;
  data: ReportPreviewData;
}

const PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
  { value: "this-week", label: "This week" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "custom", label: "Custom range" },
];

const SECTION_OPTIONS: {
  key: keyof ReportSections;
  label: string;
  hint?: string;
  requires?: keyof ReportSections;
}[] = [
  { key: "summary", label: "Summary", hint: "Hours, completed tasks, completion rate" },
  { key: "timeByProject", label: "Time breakdown by project" },
  { key: "completedTasks", label: "Completed tasks list" },
  { key: "includeChecklists", label: "Include task checklists", hint: "Show checklist items under each completed task", requires: "completedTasks" },
  { key: "activityLog", label: "Activity log" },
  { key: "timeEntries", label: "Time entries detail" },
];

export function ExportReportDialog({
  open,
  onOpenChange,
  clientName,
  data,
}: ExportReportDialogProps) {
  const [config, setConfig] = useState<ReportConfig>(DEFAULT_REPORT_CONFIG);

  // Reset on open so each export is a fresh session.
  useEffect(() => {
    if (open) setConfig(DEFAULT_REPORT_CONFIG);
  }, [open]);

  const effectiveConfig = useMemo(() => normalizeForFormat(config), [config]);
  const isCsv = config.format === "csv";

  const handlePeriod = (value: ReportPeriod) =>
    setConfig((c) => ({ ...c, period: value }));

  const handleFormat = (value: ReportFormat) =>
    setConfig((c) => ({ ...c, format: value }));

  const handleSection = (key: keyof ReportSections, checked: boolean) =>
    setConfig((c) => ({ ...c, sections: { ...c.sections, [key]: checked } }));

  const handleIntro = (v: string) =>
    setConfig((c) => ({ ...c, introNote: v.slice(0, INTRO_NOTE_MAX) }));

  const handleDownload = async () => {
    if (effectiveConfig.format === "csv") {
      console.log("[Export report] CSV not implemented yet", effectiveConfig);
      toast("CSV export will be implemented next.");
      return;
    }
    try {
      const report = buildReportData({ ...data, clientName }, effectiveConfig);
      if (effectiveConfig.sections.completedTasks && effectiveConfig.sections.includeChecklists) {
        const { fetchReportChecklists } = await import("@/lib/report-data");
        report.checklistsByTaskId = await fetchReportChecklists(
          report.completedTasks.map((t) => t.id),
        );
      }
      const { generateReportPdf } = await import("@/lib/report-pdf");
      const filename = generateReportPdf(report, effectiveConfig);
      toast.success("Report downloaded", { description: filename });
      onOpenChange(false);
    } catch (err) {
      console.error("[Export report] failed", err);
      toast.error("Could not generate the report.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="p-0 gap-0 w-full h-[100dvh] max-w-none rounded-none border-0 sm:w-[calc(100vw-32px)] sm:max-w-[1100px] sm:h-[min(720px,calc(100vh-48px))] sm:rounded-lg sm:border overflow-hidden flex flex-col"
      >
        <DialogHeader className="px-4 sm:px-5 py-3 border-b" style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.75rem)" }}>
          <DialogTitle className="text-[14px] font-medium pr-8">
            Export report — {clientName}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[360px_1fr] overflow-y-auto md:overflow-hidden">
          {/* Left: configuration */}
          <ScrollArea className="border-r min-h-0">
            <div className="p-5 space-y-6">
              {/* Period */}
              <section className="space-y-2">
                <Label className="text-[12px] font-medium text-muted-foreground uppercase tracking-wide">
                  Period
                </Label>
                <RadioGroup
                  value={config.period}
                  onValueChange={(v) => handlePeriod(v as ReportPeriod)}
                  className="space-y-1.5"
                >
                  {PERIOD_OPTIONS.map((o) => (
                    <div key={o.value} className="flex items-center gap-2">
                      <RadioGroupItem value={o.value} id={`period-${o.value}`} />
                      <Label
                        htmlFor={`period-${o.value}`}
                        className="text-[13px] font-normal cursor-pointer"
                      >
                        {o.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>

                {config.period === "custom" && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <DateField
                      label="From"
                      value={config.customStart}
                      onChange={(d) => setConfig((c) => ({ ...c, customStart: d }))}
                    />
                    <DateField
                      label="To"
                      value={config.customEnd}
                      onChange={(d) => setConfig((c) => ({ ...c, customEnd: d }))}
                    />
                  </div>
                )}
              </section>

              {/* Sections */}
              <section className="space-y-2">
                <Label className="text-[12px] font-medium text-muted-foreground uppercase tracking-wide">
                  Content sections
                </Label>
                <div className="space-y-1.5">
                  {SECTION_OPTIONS.map((s) => {
                    const requiresOff = s.requires ? !config.sections[s.requires] : false;
                    const disabled = (isCsv && s.key !== "timeEntries") || requiresOff;
                    const checked = disabled ? false : config.sections[s.key];
                    return (
                      <div key={s.key} className={cn("flex items-start gap-2", s.requires && "ml-5")}>
                        <Checkbox
                          id={`sec-${s.key}`}
                          checked={checked}
                          disabled={disabled}
                          onCheckedChange={(v) => handleSection(s.key, !!v)}
                          className="mt-0.5"
                        />
                        <Label
                          htmlFor={`sec-${s.key}`}
                          className={cn(
                            "text-[13px] font-normal cursor-pointer leading-tight",
                            disabled && "text-muted-foreground/60 cursor-not-allowed",
                          )}
                        >
                          {s.label}
                          {s.hint && (
                            <span className="block text-[11px] text-muted-foreground mt-0.5">
                              {s.hint}
                            </span>
                          )}
                        </Label>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Intro note */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="intro-note"
                    className={cn(
                      "text-[12px] font-medium uppercase tracking-wide",
                      isCsv ? "text-muted-foreground/50" : "text-muted-foreground",
                    )}
                  >
                    Intro note
                  </Label>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {config.introNote.length}/{INTRO_NOTE_MAX}
                  </span>
                </div>
                <Textarea
                  id="intro-note"
                  value={config.introNote}
                  onChange={(e) => handleIntro(e.target.value)}
                  disabled={isCsv}
                  maxLength={INTRO_NOTE_MAX}
                  placeholder="Optional intro for your client — e.g. 'Monthly recap for May 2026'"
                  className="text-[13px] resize-none min-h-[80px]"
                />
              </section>

              {/* Format */}
              <section className="space-y-2">
                <Label className="text-[12px] font-medium text-muted-foreground uppercase tracking-wide">
                  Format
                </Label>
                <div
                  role="radiogroup"
                  aria-label="Format"
                  className="inline-flex items-center bg-secondary rounded-md p-0.5"
                >
                  {(["pdf", "csv"] as const).map((f) => {
                    const active = config.format === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleFormat(f)}
                        className={cn(
                          "rounded-[5px] transition-colors text-[12px] font-medium px-3 py-1.5 uppercase tracking-wide",
                          active
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
                {isCsv && (
                  <p className="text-[11px] text-muted-foreground">
                    CSV exports only raw time entries.
                  </p>
                )}
              </section>
            </div>
          </ScrollArea>

          {/* Right: preview */}
          <div className="bg-muted/40 min-h-0 overflow-hidden flex flex-col">
            <div className="px-4 py-2 border-b text-[11px] text-muted-foreground flex items-center justify-between">
              <span className="uppercase tracking-wide font-medium">Preview</span>
              <span className="tabular-nums">{formatPeriodLabel(effectiveConfig)}</span>
            </div>
            <ScrollArea className="flex-1 min-h-0">
              <div
                className="p-6 flex justify-center"
                style={
                  effectiveConfig.format === "pdf"
                    ? {
                        // Scale the A4 preview to ~60%.
                        transform: "scale(0.6)",
                        transformOrigin: "top center",
                        width: "calc(210mm * 0.6 + 48px)",
                        margin: "0 auto",
                      }
                    : undefined
                }
              >
                <div
                  style={
                    effectiveConfig.format === "pdf"
                      ? { width: "210mm" }
                      : { width: "100%", maxWidth: 640 }
                  }
                >
                  <ReportPreview
                    config={effectiveConfig}
                    data={{ ...data, clientName }}
                    variant="preview"
                  />
                </div>
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t px-4 sm:px-5 py-3 flex items-center justify-end gap-2" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-[13px] h-8"
          >
            Cancel
          </Button>
          <Button
            onClick={handleDownload}
            className="text-[13px] h-8 gap-1.5"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={2} />
            Download
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Date | null;
  onChange: (d: Date | null) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-[11px] text-muted-foreground">{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "w-full h-8 justify-start text-left font-normal text-[13px] px-2",
              !value && "text-muted-foreground",
            )}
          >
            <CalendarIcon className="h-3.5 w-3.5 mr-1.5" strokeWidth={1.75} />
            {value ? format(value, "MMM d, yyyy") : "Pick a date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={value ?? undefined}
            onSelect={(d) => onChange(d ?? null)}
            initialFocus
            className={cn("p-3 pointer-events-auto")}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

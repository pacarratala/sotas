import { CaptureTriageView } from "./CaptureTriageView";

export function CapturesPanel() {
  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-background">
      <CaptureTriageView embedded />
    </div>
  );
}

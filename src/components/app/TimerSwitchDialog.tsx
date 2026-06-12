import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useTimer } from "@/hooks/useTimer";

/** Global confirm dialog when starting a timer while another is running. */
export function TimerSwitchDialog() {
  const { pendingStart, confirmPendingStart, cancelPendingStart } = useTimer();
  const open = !!pendingStart;
  return (
    <AlertDialog open={open} onOpenChange={(v) => { if (!v) cancelPendingStart(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>A timer is already running</AlertDialogTitle>
          <AlertDialogDescription>
            A timer is currently running on <span className="font-medium text-foreground">{pendingStart?.currentTaskTitle}</span>.
            Stop it and start a new one{pendingStart?.taskTitle ? <> on <span className="font-medium text-foreground">{pendingStart.taskTitle}</span></> : null}?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={cancelPendingStart}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => { void confirmPendingStart(); }}>Stop and switch</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

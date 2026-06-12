import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Sparkles, KeyRound } from "lucide-react";
import { useNavigate } from "react-router-dom";

export function UpgradeModal({
  open,
  onOpenChange,
  feature,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  feature?: string;
}) {
  const navigate = useNavigate();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="mx-auto h-10 w-10 rounded-full bg-gradient-to-br from-primary to-[hsl(210,80%,55%)] flex items-center justify-center mb-2">
            <Sparkles className="h-5 w-5 text-primary-foreground" />
          </div>
          <DialogTitle className="text-center">Upgrade to Pro</DialogTitle>
          <DialogDescription className="text-center">
            {feature ?? "This feature"} is part of Sotas Pro. Upgrade to unlock it along with the rest of the Pro toolkit.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-center gap-2 flex-col sm:flex-row">
          <Button
            variant="outline"
            onClick={() => { onOpenChange(false); navigate("/redeem"); }}
            className="gap-2"
          >
            <KeyRound className="h-4 w-4" />
            I have a Pro key
          </Button>
          <Button onClick={() => onOpenChange(false)} className="bg-sotas text-primary-foreground">
            Maybe later
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

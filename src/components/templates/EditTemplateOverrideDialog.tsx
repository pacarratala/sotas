import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onClose: () => void;
  templateId: string | null;
  originalName: string;
  originalDescription: string | null;
  currentName: string;
  currentDescription: string | null;
  hasOverride: boolean;
}

export function EditTemplateOverrideDialog({
  open, onClose, templateId, originalName, originalDescription,
  currentName, currentDescription, hasOverride,
}: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState(currentName);
  const [description, setDescription] = useState(currentDescription ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(currentName);
      setDescription(currentDescription ?? "");
    }
  }, [open, currentName, currentDescription]);

  const handleSave = async () => {
    if (!user?.id || !templateId) return;
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      const isNameOverridden = name.trim() !== originalName;
      const isDescOverridden = (description.trim() || null) !== (originalDescription ?? null);
      if (!isNameOverridden && !isDescOverridden) {
        // Same as default → delete any existing override
        await (supabase as any).from("template_overrides")
          .delete()
          .eq("user_id", user.id)
          .eq("template_id", templateId);
      } else {
        const { error } = await (supabase as any).from("template_overrides")
          .upsert({
            user_id: user.id,
            template_id: templateId,
            name: isNameOverridden ? name.trim().slice(0, 80) : null,
            description: isDescOverridden ? (description.trim().slice(0, 300) || null) : null,
          }, { onConflict: "user_id,template_id" });
        if (error) throw error;
      }
      toast.success("Template updated");
      qc.invalidateQueries({ queryKey: ["template-overrides", user.id] });
      qc.invalidateQueries({ queryKey: ["templates"] });
      onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!user?.id || !templateId) return;
    setSaving(true);
    try {
      const { error } = await (supabase as any).from("template_overrides")
        .delete()
        .eq("user_id", user.id)
        .eq("template_id", templateId);
      if (error) throw error;
      toast.success("Reset to default");
      qc.invalidateQueries({ queryKey: ["template-overrides", user.id] });
      onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to reset");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Customize template</DialogTitle>
          <DialogDescription>
            Personal changes — they only apply to you. The original template is not modified.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 80))}
              maxLength={80}
              placeholder={originalName}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 300))}
              maxLength={300}
              rows={4}
              placeholder={originalDescription ?? "Add a description…"}
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          {hasOverride && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              disabled={saving}
              className="mr-auto text-destructive hover:text-destructive hover:bg-destructive/10"
            >
              Reset to default
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

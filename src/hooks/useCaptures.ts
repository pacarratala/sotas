import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type CaptureKind = "voice" | "text" | "link" | "image";
export type CaptureStatus = "pending" | "triaged" | "discarded";

export interface Capture {
  id: string;
  user_id: string;
  kind: CaptureKind;
  title: string | null;
  body: string | null;
  file_path: string | null;
  url: string | null;
  link_meta: Record<string, unknown> | null;
  transcript: string | null;
  duration_seconds: number | null;
  workspace: string;
  status: CaptureStatus;
  triaged_at: string | null;
  created_at: string;
  updated_at: string;
}

export type NewCapture = Partial<Omit<Capture, "id" | "user_id" | "created_at" | "updated_at">> & {
  kind: CaptureKind;
};

export function useCaptures(userId: string | null, opts?: { status?: CaptureStatus | "all" }) {
  const status = opts?.status ?? "pending";
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [loading, setLoading] = useState(false);
  const channelIdRef = useRef<string>(`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const refresh = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    let q = supabase.from("captures").select("*").eq("user_id", userId).order("created_at", { ascending: false });
    if (status !== "all") q = q.eq("status", status);
    const { data, error } = await q;
    if (!error && data) setCaptures(data as Capture[]);
    setLoading(false);
  }, [userId, status]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`captures-${userId}-${channelIdRef.current}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "captures", filter: `user_id=eq.${userId}` }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId, refresh]);

  const create = useCallback(async (input: NewCapture): Promise<Capture | null> => {
    if (!userId) return null;
    const { data, error } = await supabase
      .from("captures")
      .insert({ user_id: userId, ...input } as never)
      .select("*")
      .single();
    if (error || !data) { console.error("Capture insert error:", error); return null; }
    setCaptures((p) => [data as Capture, ...p]);
    return data as Capture;
  }, [userId]);

  const update = useCallback(async (id: string, patch: Partial<Capture>) => {
    const { error } = await supabase.from("captures").update(patch as never).eq("id", id);
    if (error) throw error;
    setCaptures((p) => p.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const remove = useCallback(async (c: Capture) => {
    setCaptures((p) => p.filter((x) => x.id !== c.id));
    if (c.file_path) {
      const bucket = c.kind === "image" ? "capture-images" : "voice-recordings";
      await supabase.storage.from(bucket).remove([c.file_path]);
    }
    await supabase.from("captures").delete().eq("id", c.id);
  }, []);

  const markTriaged = useCallback(async (id: string) => {
    await update(id, { status: "triaged", triaged_at: new Date().toISOString() } as Partial<Capture>);
    setCaptures((p) => p.filter((c) => c.id !== id));
  }, [update]);

  const uploadImage = useCallback(async (blob: Blob, ext = "png"): Promise<string | null> => {
    if (!userId) return null;
    const path = `${userId}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("capture-images").upload(path, blob, { contentType: blob.type || "image/png" });
    if (error) { console.error(error); return null; }
    return path;
  }, [userId]);

  const uploadVoice = useCallback(async (blob: Blob): Promise<string | null> => {
    if (!userId) return null;
    const path = `${userId}/capture_${Date.now()}.webm`;
    const { error } = await supabase.storage.from("voice-recordings").upload(path, blob, { contentType: "audio/webm" });
    if (error) { console.error(error); return null; }
    return path;
  }, [userId]);

  const signedUrl = useCallback(async (kind: CaptureKind, path: string): Promise<string | null> => {
    const bucket = kind === "image" ? "capture-images" : "voice-recordings";
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    if (error) return null;
    return data.signedUrl;
  }, []);

  return { captures, loading, create, update, remove, markTriaged, uploadImage, uploadVoice, signedUrl, refresh };
}

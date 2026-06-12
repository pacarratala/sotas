import { useCallback } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Category {
  id: string;
  user_id: string;
  name: string;
  color: string;
  position: number;
  created_at: string;
  updated_at: string;
}

const CATEGORIES_KEY = "categories";

async function fetchCategories(userId: string): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("position", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return data as Category[];
}

export function useCategories(userId: string | null) {
  const qc = useQueryClient();
  const queryKey = [CATEGORIES_KEY, userId] as const;

  const { data: categories = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => fetchCategories(userId!),
    enabled: !!userId,
  });

  const createMutation = useMutation({
    mutationFn: async ({ name, color }: { name: string; color: string }) => {
      if (!userId) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("categories")
        .insert({ user_id: userId, name, color, position: categories.length })
        .select()
        .single();
      if (error) throw error;
      return data as Category;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...patch }: { id: string; name?: string; color?: string; position?: number }) => {
      const { error } = await supabase.from("categories").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });

  const createCategory = useCallback(
    (name: string, color: string) => createMutation.mutateAsync({ name, color }),
    [createMutation]
  );

  const updateCategory = useCallback(
    (id: string, patch: { name?: string; color?: string; position?: number }) =>
      updateMutation.mutateAsync({ id, ...patch }),
    [updateMutation]
  );

  const deleteCategory = useCallback(
    (id: string) => deleteMutation.mutateAsync(id),
    [deleteMutation]
  );

  return { categories, isLoading, createCategory, updateCategory, deleteCategory };
}

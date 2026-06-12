export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_logs: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          ip: string | null
          metadata: Json | null
          target_id: string | null
          target_type: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      admin_sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          ip: string | null
          revoked_at: string | null
          token: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          ip?: string | null
          revoked_at?: string | null
          token: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          ip?: string | null
          revoked_at?: string | null
          token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      captures: {
        Row: {
          body: string | null
          created_at: string
          duration_seconds: number | null
          file_path: string | null
          id: string
          kind: string
          link_meta: Json | null
          status: string
          title: string | null
          transcript: string | null
          triaged_at: string | null
          updated_at: string
          url: string | null
          user_id: string
          workspace: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          duration_seconds?: number | null
          file_path?: string | null
          id?: string
          kind: string
          link_meta?: Json | null
          status?: string
          title?: string | null
          transcript?: string | null
          triaged_at?: string | null
          updated_at?: string
          url?: string | null
          user_id: string
          workspace?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          duration_seconds?: number | null
          file_path?: string | null
          id?: string
          kind?: string
          link_meta?: Json | null
          status?: string
          title?: string | null
          transcript?: string | null
          triaged_at?: string | null
          updated_at?: string
          url?: string | null
          user_id?: string
          workspace?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          position?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_briefs: {
        Row: {
          content: Json
          date: string
          generated_at: string
          id: string
          user_id: string
        }
        Insert: {
          content: Json
          date: string
          generated_at?: string
          id?: string
          user_id: string
        }
        Update: {
          content?: Json
          date?: string
          generated_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      demo_seed_attempts: {
        Row: {
          created_at: string
          id: string
          ip: string
        }
        Insert: {
          created_at?: string
          id?: string
          ip: string
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          admin_notes: string | null
          category: string
          created_at: string
          email: string | null
          id: string
          message: string
          page_url: string | null
          rating: number | null
          status: string
          subject: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          category?: string
          created_at?: string
          email?: string | null
          id?: string
          message: string
          page_url?: string | null
          rating?: number | null
          status?: string
          subject?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          category?: string
          created_at?: string
          email?: string | null
          id?: string
          message?: string
          page_url?: string | null
          rating?: number | null
          status?: string
          subject?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      feedback_attachments: {
        Row: {
          created_at: string
          feedback_id: string
          id: string
          mime_type: string | null
          name: string
          path: string
          size: number | null
          user_id: string
        }
        Insert: {
          created_at?: string
          feedback_id: string
          id?: string
          mime_type?: string | null
          name: string
          path: string
          size?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          feedback_id?: string
          id?: string
          mime_type?: string | null
          name?: string
          path?: string
          size?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_attachments_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
        ]
      }
      impersonation_sessions: {
        Row: {
          admin_id: string
          ended_at: string | null
          expires_at: string
          id: string
          ip: string | null
          started_at: string
          target_user_id: string
          token: string
          user_agent: string | null
        }
        Insert: {
          admin_id: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          ip?: string | null
          started_at?: string
          target_user_id: string
          token: string
          user_agent?: string | null
        }
        Update: {
          admin_id?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          ip?: string | null
          started_at?: string
          target_user_id?: string
          token?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      notes: {
        Row: {
          archived: boolean
          archived_at: string | null
          content: string | null
          created_at: string
          id: string
          pinned: boolean
          position: number
          project_id: string | null
          task_id: string | null
          team_id: string | null
          title: string
          updated_at: string
          user_id: string
          workspace: string
        }
        Insert: {
          archived?: boolean
          archived_at?: string | null
          content?: string | null
          created_at?: string
          id?: string
          pinned?: boolean
          position?: number
          project_id?: string | null
          task_id?: string | null
          team_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
          workspace?: string
        }
        Update: {
          archived?: boolean
          archived_at?: string | null
          content?: string | null
          created_at?: string
          id?: string
          pinned?: boolean
          position?: number
          project_id?: string | null
          task_id?: string | null
          team_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          workspace?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      planner_preferences: {
        Row: {
          created_at: string
          daily_task_goal: number
          default_focus_minutes: number
          energy_peak: string
          lunch_duration_minutes: number
          lunch_start: string
          updated_at: string
          user_id: string
          weekly_task_goal: number
          work_end: string
          work_start: string
        }
        Insert: {
          created_at?: string
          daily_task_goal?: number
          default_focus_minutes?: number
          energy_peak?: string
          lunch_duration_minutes?: number
          lunch_start?: string
          updated_at?: string
          user_id: string
          weekly_task_goal?: number
          work_end?: string
          work_start?: string
        }
        Update: {
          created_at?: string
          daily_task_goal?: number
          default_focus_minutes?: number
          energy_peak?: string
          lunch_duration_minutes?: number
          lunch_start?: string
          updated_at?: string
          user_id?: string
          weekly_task_goal?: number
          work_end?: string
          work_start?: string
        }
        Relationships: []
      }
      pro_key_redemptions: {
        Row: {
          granted_until: string | null
          id: string
          plan_type: Database["public"]["Enums"]["pro_plan_type"]
          pro_key_id: string
          redeemed_at: string
          reverted_at: string | null
          user_id: string
        }
        Insert: {
          granted_until?: string | null
          id?: string
          plan_type: Database["public"]["Enums"]["pro_plan_type"]
          pro_key_id: string
          redeemed_at?: string
          reverted_at?: string | null
          user_id: string
        }
        Update: {
          granted_until?: string | null
          id?: string
          plan_type?: Database["public"]["Enums"]["pro_plan_type"]
          pro_key_id?: string
          redeemed_at?: string
          reverted_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_key_redemptions_pro_key_id_fkey"
            columns: ["pro_key_id"]
            isOneToOne: false
            referencedRelation: "pro_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_keys: {
        Row: {
          code: string
          created_at: string
          created_by: string
          current_uses: number
          expires_at: string | null
          id: string
          is_revoked: boolean
          label: string | null
          max_uses: number
          notes: string | null
          plan_duration_days: number | null
          plan_type: Database["public"]["Enums"]["pro_plan_type"]
          revoked_at: string | null
          revoked_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by: string
          current_uses?: number
          expires_at?: string | null
          id?: string
          is_revoked?: boolean
          label?: string | null
          max_uses?: number
          notes?: string | null
          plan_duration_days?: number | null
          plan_type: Database["public"]["Enums"]["pro_plan_type"]
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          current_uses?: number
          expires_at?: string | null
          id?: string
          is_revoked?: boolean
          label?: string | null
          max_uses?: number
          notes?: string | null
          plan_duration_days?: number | null
          plan_type?: Database["public"]["Enums"]["pro_plan_type"]
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          anonymized_at: string | null
          avatar_url: string | null
          checklist_dismissed_at: string | null
          created_at: string
          default_workspace: string
          deleted_at: string | null
          display_name: string | null
          first_plan_at: string | null
          id: string
          last_shutdown_at: string | null
          onboarded_at: string | null
          onboarding_tour_completed: boolean
          onboarding_tour_current_step: number
          plan: string
          plan_expires_at: string | null
          plan_source: string | null
          suspended_at: string | null
          suspended_by: string | null
          suspended_reason: string | null
          tour_completed_at: string | null
          updated_at: string
        }
        Insert: {
          anonymized_at?: string | null
          avatar_url?: string | null
          checklist_dismissed_at?: string | null
          created_at?: string
          default_workspace?: string
          deleted_at?: string | null
          display_name?: string | null
          first_plan_at?: string | null
          id: string
          last_shutdown_at?: string | null
          onboarded_at?: string | null
          onboarding_tour_completed?: boolean
          onboarding_tour_current_step?: number
          plan?: string
          plan_expires_at?: string | null
          plan_source?: string | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspended_reason?: string | null
          tour_completed_at?: string | null
          updated_at?: string
        }
        Update: {
          anonymized_at?: string | null
          avatar_url?: string | null
          checklist_dismissed_at?: string | null
          created_at?: string
          default_workspace?: string
          deleted_at?: string | null
          display_name?: string | null
          first_plan_at?: string | null
          id?: string
          last_shutdown_at?: string | null
          onboarded_at?: string | null
          onboarding_tour_completed?: boolean
          onboarding_tour_current_step?: number
          plan?: string
          plan_expires_at?: string | null
          plan_source?: string | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspended_reason?: string | null
          tour_completed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          archived: boolean
          color: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_demo: boolean
          name: string
          parent_id: string | null
          position: number
          prefix: string | null
          team_id: string | null
          updated_at: string
          user_id: string
          workspace: string
        }
        Insert: {
          archived?: boolean
          color?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_demo?: boolean
          name: string
          parent_id?: string | null
          position?: number
          prefix?: string | null
          team_id?: string | null
          updated_at?: string
          user_id: string
          workspace?: string
        }
        Update: {
          archived?: boolean
          color?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          parent_id?: string | null
          position?: number
          prefix?: string | null
          team_id?: string | null
          updated_at?: string
          user_id?: string
          workspace?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          created_at: string
          id: number
          scope: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: number
          scope: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: number
          scope?: string
          user_id?: string
        }
        Relationships: []
      }
      roadmap_items: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          sort_order: number
          status: string
          title: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          sort_order?: number
          status?: string
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          sort_order?: number
          status?: string
          title?: string
        }
        Relationships: []
      }
      roadmap_suggestions: {
        Row: {
          created_at: string
          description: string
          id: string
          status: string
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          status?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      roadmap_votes: {
        Row: {
          created_at: string
          id: string
          item_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadmap_votes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "roadmap_items"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      task_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      task_checklist_items: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          is_done: boolean
          sort_order: number
          task_id: string
          title: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          is_done?: boolean
          sort_order?: number
          task_id: string
          title: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          is_done?: boolean
          sort_order?: number
          task_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_checklist_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          task_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          task_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      task_dependencies: {
        Row: {
          created_at: string
          depends_on_task_id: string
          id: string
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          depends_on_task_id: string
          id?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          depends_on_task_id?: string
          id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      task_history: {
        Row: {
          created_at: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      task_ref_counters: {
        Row: {
          last_seq: number
          prefix: string
          user_id: string
        }
        Insert: {
          last_seq?: number
          prefix: string
          user_id: string
        }
        Update: {
          last_seq?: number
          prefix?: string
          user_id?: string
        }
        Relationships: []
      }
      task_tags: {
        Row: {
          created_at: string
          id: string
          tag_id: string
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          tag_id: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tag_id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      task_updates: {
        Row: {
          body: string
          created_at: string
          id: string
          progress: number | null
          task_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          progress?: number | null
          task_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          progress?: number | null
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_updates_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          archived: boolean
          archived_at: string | null
          assignee_id: string | null
          bucket: Database["public"]["Enums"]["task_bucket"]
          category_id: string | null
          completed: boolean
          completed_at: string | null
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          linked_note_id: string | null
          position: number
          priority: number
          project_id: string | null
          recurrence: string
          reference_id: string | null
          reference_seq: number | null
          reminder_at: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          snoozed_until: string | null
          source_note_id: string | null
          status: Database["public"]["Enums"]["task_status"]
          team_id: string | null
          ticket_label: string | null
          time_of_day: string | null
          time_spent: number
          timer_started_at: string | null
          title: string
          updated_at: string
          user_id: string
          workspace: string
        }
        Insert: {
          archived?: boolean
          archived_at?: string | null
          assignee_id?: string | null
          bucket?: Database["public"]["Enums"]["task_bucket"]
          category_id?: string | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          linked_note_id?: string | null
          position?: number
          priority?: number
          project_id?: string | null
          recurrence?: string
          reference_id?: string | null
          reference_seq?: number | null
          reminder_at?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          snoozed_until?: string | null
          source_note_id?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          team_id?: string | null
          ticket_label?: string | null
          time_of_day?: string | null
          time_spent?: number
          timer_started_at?: string | null
          title: string
          updated_at?: string
          user_id: string
          workspace?: string
        }
        Update: {
          archived?: boolean
          archived_at?: string | null
          assignee_id?: string | null
          bucket?: Database["public"]["Enums"]["task_bucket"]
          category_id?: string | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          linked_note_id?: string | null
          position?: number
          priority?: number
          project_id?: string | null
          recurrence?: string
          reference_id?: string | null
          reference_seq?: number | null
          reminder_at?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          snoozed_until?: string | null
          source_note_id?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          team_id?: string | null
          ticket_label?: string | null
          time_of_day?: string | null
          time_spent?: number
          timer_started_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          workspace?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_source_note_id_fkey"
            columns: ["source_note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string | null
          expires_at: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["team_role"]
          team_id: string
          token: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["team_role"]
          team_id: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["team_role"]
          team_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          id: string
          joined_at: string
          role: Database["public"]["Enums"]["team_role"]
          team_id: string
          user_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          role?: Database["public"]["Enums"]["team_role"]
          team_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          role?: Database["public"]["Enums"]["team_role"]
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          owner_id?: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      template_favorites: {
        Row: {
          created_at: string
          id: string
          template_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          template_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          template_id?: string
          user_id?: string
        }
        Relationships: []
      }
      template_overrides: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string | null
          template_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string | null
          template_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string | null
          template_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_overrides_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_schedules: {
        Row: {
          anchor_day: number
          created_at: string
          frequency: string
          id: string
          is_active: boolean
          last_run_at: string | null
          next_run_at: string
          owner_id: string
          target_client_id: string
          template_id: string
          updated_at: string
        }
        Insert: {
          anchor_day: number
          created_at?: string
          frequency: string
          id?: string
          is_active?: boolean
          last_run_at?: string | null
          next_run_at: string
          owner_id: string
          target_client_id: string
          template_id: string
          updated_at?: string
        }
        Update: {
          anchor_day?: number
          created_at?: string
          frequency?: string
          id?: string
          is_active?: boolean
          last_run_at?: string | null
          next_run_at?: string
          owner_id?: string
          target_client_id?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      template_task_checklist_items: {
        Row: {
          created_at: string
          id: string
          sort_order: number
          template_task_id: string
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          sort_order?: number
          template_task_id: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          sort_order?: number
          template_task_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_task_checklist_items_template_task_id_fkey"
            columns: ["template_task_id"]
            isOneToOne: false
            referencedRelation: "template_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      template_tasks: {
        Row: {
          created_at: string
          default_status: string
          description: string | null
          due_offset_days: number
          id: string
          priority: string
          sort_order: number
          sub_project_label: string | null
          template_id: string
          title: string
        }
        Insert: {
          created_at?: string
          default_status?: string
          description?: string | null
          due_offset_days?: number
          id?: string
          priority?: string
          sort_order?: number
          sub_project_label?: string | null
          template_id: string
          title: string
        }
        Update: {
          created_at?: string
          default_status?: string
          description?: string | null
          due_offset_days?: number
          id?: string
          priority?: string
          sort_order?: number
          sub_project_label?: string | null
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      templates: {
        Row: {
          applied_count: number
          category: string
          color: string
          created_at: string
          description: string | null
          icon: string
          id: string
          is_archived: boolean
          last_applied_at: string | null
          name: string
          origin: string
          owner_id: string | null
          updated_at: string
        }
        Insert: {
          applied_count?: number
          category?: string
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          is_archived?: boolean
          last_applied_at?: string | null
          name: string
          origin?: string
          owner_id?: string | null
          updated_at?: string
        }
        Update: {
          applied_count?: number
          category?: string
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          is_archived?: boolean
          last_applied_at?: string | null
          name?: string
          origin?: string
          owner_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      time_entries: {
        Row: {
          client_id: string | null
          created_at: string
          duration_seconds: number | null
          ended_at: string | null
          id: string
          kind: string
          note: string | null
          project_id: string | null
          started_at: string
          task_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          project_id?: string | null
          started_at?: string
          task_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          project_id?: string | null
          started_at?: string
          task_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          metadata: Json
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          metadata?: Json
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          metadata?: Json
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      voice_notes: {
        Row: {
          created_at: string
          duration_seconds: number
          file_path: string
          id: string
          read_at: string | null
          task_id: string
          transcript: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          duration_seconds?: number
          file_path: string
          id?: string
          read_at?: string | null
          task_id: string
          transcript?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number
          file_path?: string
          id?: string
          read_at?: string | null
          task_id?: string
          transcript?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _actor_display_name: { Args: { _user_id: string }; Returns: string }
      accept_team_invitation: { Args: { _token: string }; Returns: string }
      allocate_project_prefix: {
        Args: { _base: string; _user_id: string }
        Returns: string
      }
      can_write_team: {
        Args: { _team_id: string; _user_id: string }
        Returns: boolean
      }
      check_and_record_rate_limit: {
        Args: {
          _max: number
          _scope: string
          _user_id: string
          _window_seconds: number
        }
        Returns: boolean
      }
      cleanup_old_rate_limits: { Args: never; Returns: undefined }
      derive_project_prefix: { Args: { _name: string }; Returns: string }
      get_invitation_by_token: {
        Args: { _token: string }
        Returns: {
          accepted_at: string
          expires_at: string
          invitation_id: string
          role: string
          team_color: string
          team_id: string
          team_name: string
        }[]
      }
      get_my_ai_usage: {
        Args: never
        Returns: {
          max_allowed: number
          scope: string
          used: number
          window_seconds: number
        }[]
      }
      get_roadmap_vote_counts: {
        Args: never
        Returns: {
          item_id: string
          vote_count: number
        }[]
      }
      get_team_activity: {
        Args: { _limit?: number; _team_id: string }
        Returns: {
          actor_avatar: string
          actor_id: string
          actor_name: string
          created_at: string
          field: string
          id: string
          new_value: string
          old_value: string
          task_id: string
          task_title: string
        }[]
      }
      get_team_stats: {
        Args: { _from: string; _team_id: string; _to: string }
        Returns: {
          avatar_url: string
          daily_done: Json
          display_name: string
          done_count: number
          in_progress_count: number
          overdue_count: number
          planned_minutes: number
          role: string
          tracked_seconds: number
          upcoming_count: number
          user_id: string
        }[]
      }
      get_teammate_profiles: {
        Args: { _ids: string[] }
        Returns: {
          avatar_url: string
          display_name: string
          id: string
        }[]
      }
      has_active_admin_session: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_template_usage: {
        Args: { p_template_id: string }
        Returns: undefined
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_pro: { Args: { _user_id: string }; Returns: boolean }
      is_team_admin: {
        Args: { _team_id: string; _user_id: string }
        Returns: boolean
      }
      is_team_member: {
        Args: { _team_id: string; _user_id: string }
        Returns: boolean
      }
      is_team_owner: {
        Args: { _team_id: string; _user_id: string }
        Returns: boolean
      }
      team_role_of: {
        Args: { _team_id: string; _user_id: string }
        Returns: string
      }
    }
    Enums: {
      app_role: "user" | "admin" | "super_admin"
      pro_plan_type:
        | "pro_monthly"
        | "pro_annual"
        | "pro_lifetime"
        | "team_monthly"
        | "team_annual"
      task_bucket:
        | "inbox"
        | "today"
        | "this_week"
        | "next_week"
        | "this_month"
        | "next_month"
        | "someday"
      task_status: "todo" | "on_hold" | "in_progress" | "review" | "done"
      team_role: "owner" | "admin" | "member" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["user", "admin", "super_admin"],
      pro_plan_type: [
        "pro_monthly",
        "pro_annual",
        "pro_lifetime",
        "team_monthly",
        "team_annual",
      ],
      task_bucket: [
        "inbox",
        "today",
        "this_week",
        "next_week",
        "this_month",
        "next_month",
        "someday",
      ],
      task_status: ["todo", "on_hold", "in_progress", "review", "done"],
      team_role: ["owner", "admin", "member", "viewer"],
    },
  },
} as const

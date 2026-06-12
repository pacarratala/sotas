---
name: Task updates
description: Short progress notes posted on a task while it stays in the same status — timeline shown in task drawer, optional 0–100% progress
type: feature
---
Task "Updates" = single-line progress notes (max 280 chars) with an optional 0–100% progress value, separate from comments and history.

- Table `task_updates(task_id, user_id, body, progress, created_at, updated_at)`. RLS mirrors `task_comments` (own + team-task members can read/insert; owner edits/deletes own). Realtime enabled.
- Hook `useTaskUpdates(taskId, userId)`: realtime, `addUpdate`, `updateUpdate`, `deleteUpdate`. Sanitizes body (strips newlines), clamps progress 0–100.
- Component `TaskUpdates` mounted in `TaskDetailDrawer` as a JiraField labeled "Updates", right after Checklist. Composer = single-line Input + "%" toggle + Send. Timeline = reverse-chrono with avatar dot, relative time, progress chip.
- v1 scope: drawer-only. **No card UI** on Kanban or List, no notifications, no attachments, no mentions. Do not re-add unless explicitly asked.

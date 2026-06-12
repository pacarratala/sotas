## Goal

Bring voice-note parity to the List View by reusing the existing `KanbanVoiceControl` on `TaskCard.tsx`, while keeping the row visually calm (Akiflow-style density preserved).

## UX behavior

- **No voice notes yet** → mic button is hidden by default and appears only on row hover (opacity 0 → 100 on `group-hover`). One click starts recording inline; the row shows the red `RecorderPill` (timer + cancel + stop) until the user saves.
- **At least one voice note** → permanent compact pill `🎙️ N` (always visible, even without hover) so users know a recording exists. Click opens the popover with the full list (playback, transcribe, delete, "Record another") — same as Kanban.
- **Recording** stops row navigation/drag (already handled by `KanbanVoiceControl` via `stopPropagation`).
- Hidden when `task.completed` (consistent with priority/timer badges).
- Hidden in `compact` mode (Today drawer left list) — too dense.
- Hidden in `showInlineColumns` grid mode? → **Show**, placed in the existing right-side metadata strip before the assignee/status cells. Falls under the same hover rule.

## Placement on the row

Inside `TaskCard.tsx`, in the title's inline icon cluster (around line ~306, right after `ChecklistBadge`, where the old voice-note indicator used to live — comment confirms it was intentionally removed but we now want it back, scoped to hover).

```
<ChecklistBadge />
{userIdFromCtx && !task.completed && !compact && (
  <span className={cn(voiceNoteCount === 0 && "opacity-0 group-hover:opacity-100 transition-opacity")}>
    <KanbanVoiceControl taskId={task.id} userId={userIdFromCtx} count={voiceNoteCount} />
  </span>
)}
```

Update the obsolete comment on line ~307 (`voice-note indicator intentionally removed`).

## Technical notes

- `KanbanVoiceControl` is already self-contained (own popover, recorder, upload via `useVoiceNotes`) → no refactor needed.
- `voiceNoteCount` is already exposed by `useTaskCardContext()` (line 99/102 of TaskCard.tsx) — no new wiring.
- No DB / backend changes.
- No new memory entries; existing voice-notes feature memory still applies.

## Out of scope

- Bulk record, drag-to-reorder voice notes, transcription UI changes — unchanged.
- TodayDrawer compact list rows — left untouched.
- Kanban behavior — unchanged.

## Files to edit

- `src/components/app/TaskCard.tsx` — insert `KanbanVoiceControl` in the title inline cluster, hover-gated when count is 0; update stale comment.

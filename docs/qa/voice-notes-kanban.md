# QA — Kanban voice notes

Manual checklist for the inline mic on Kanban task cards
(`KanbanVoiceControl`).

## Happy path — first recording from a card

- [ ] Open a Kanban view containing a task that has **no** existing voice note.
- [ ] The card shows the mic icon (no waveform/audio icon).
- [ ] Click the mic → the recorder pill appears with a live chronometer
      (`0:01`, `0:02`, …) and a red pulse dot.
- [ ] Speak for ~2 s, then click **Stop**.
- [ ] The waveform/audio icon (`AudioLines`) appears immediately on the card,
      to the left of the mic — without opening the task modal.
- [ ] Click the waveform → popover opens with one `NoteRow`; press Play and
      hear the recording.
- [ ] Reload the page → the waveform/audio icon is still present and the
      audio still plays.

## Multiple notes

- [ ] On the same card, click the mic again, record ~1 s, Stop.
- [ ] The waveform pill shows the count `2`.
- [ ] Open the popover → both notes are listed in chronological order.

## Cancel during recording

- [ ] Click the mic, record ~2 s, click **Cancel** (`X`) instead of Stop.
- [ ] Pill disappears, no waveform/audio icon appears, no toast.
- [ ] No new row in the popover for the cancelled attempt.

## Cancel right after Stop (race)

- [ ] Click the mic, speak for ~2 s.
- [ ] Press **Stop** and, within the same frame, click anywhere else /
      navigate away.
- [ ] Either the audio appears on the card, or no audio appears AND no
      partial/empty row is created. Never a half-saved row with broken
      playback.
- [ ] Refresh the page → state matches the previous check (saved or absent,
      never broken).

## Microphone unavailable

For each scenario below, click the mic on a card and verify behaviour.

- [ ] **Permission denied** (browser site settings → Microphone = Block):
      a destructive toast `Microphone access denied` is shown, the pill does
      not appear, the card stays on the mic-only state.
- [ ] **No input device** (unplug headset / disable mic in OS settings):
      same destructive toast, same fallback to mic-only state.
- [ ] **Browser without `mediaDevices`** (very old browser or insecure
      `http://` context): clicking the mic does not crash the page; the toast
      is shown.
- [ ] In all three cases, other cards on the board remain interactive.

## Upload failure

- [ ] Throttle the network to *Offline* in DevTools, click the mic, record
      ~2 s, Stop.
- [ ] A destructive toast `Could not save voice note` is shown.
- [ ] No phantom waveform/audio icon appears on the card.
- [ ] Restore the network and retry — the recording saves normally.

## Realtime / multi-tab

- [ ] Open the same board in two tabs. Record a voice note from tab A on a
      card. Within ~2 s the waveform/audio icon appears on the same card in
      tab B (realtime subscription on `voice_notes`).

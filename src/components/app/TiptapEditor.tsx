import { useEditor, EditorContent, Extension } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { wrappingInputRule } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";
import {
  Bold, Italic, Code, Link2, List, ListOrdered, CheckSquare, Quote,
  Heading1, Heading2, Heading3, Underline as UnderlineIcon, Strikethrough,
  Minus, Table as TableIcon, Image as ImageIcon, Code2, Rows3, Columns3,
  Trash2, Plus, ArrowRightCircle,
} from "lucide-react";
import { useEffect, useCallback, useRef, useState, useMemo } from "react";
import { TaskLink, type TaskSuggestion } from "./TaskLinkExtension";
import { TaskChip } from "./TaskChipExtension";
import "./tiptap.css";

interface TiptapEditorProps {
  content: string;
  onChange: (html: string) => void;
  editable?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  tasks?: TaskSuggestion[];
  toolbar?: boolean;
  /** When set, enables the "Convert checkbox to task" affordance. */
  onConvertCheckbox?: (text: string) => Promise<{ id: string; title: string } | null>;
}

// ── Slash command items ─────────────────────────────────────────────
type SlashItem = {
  id: string;
  label: string;
  hint?: string;
  icon: JSX.Element;
  keywords: string;
  run: (ed: any) => void;
};

const SLASH_ITEMS: SlashItem[] = [
  { id: "h1", label: "Heading 1", hint: "Large section title", icon: <Heading1 className="h-4 w-4" />, keywords: "h1 heading title large", run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { id: "h2", label: "Heading 2", hint: "Medium section title", icon: <Heading2 className="h-4 w-4" />, keywords: "h2 heading title medium", run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: "h3", label: "Heading 3", hint: "Small section title", icon: <Heading3 className="h-4 w-4" />, keywords: "h3 heading title small", run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { id: "bullet", label: "Bullet list", icon: <List className="h-4 w-4" />, keywords: "bullet list ul unordered", run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: "ordered", label: "Numbered list", icon: <ListOrdered className="h-4 w-4" />, keywords: "ordered numbered list ol", run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: "task", label: "Checklist", hint: "Tick tasks off", icon: <CheckSquare className="h-4 w-4" />, keywords: "checklist task todo check box", run: (e) => e.chain().focus().toggleTaskList().run() },
  { id: "quote", label: "Quote", icon: <Quote className="h-4 w-4" />, keywords: "quote blockquote cite", run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: "divider", label: "Divider", hint: "Horizontal rule", icon: <Minus className="h-4 w-4" />, keywords: "divider hr horizontal rule separator line", run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: "code", label: "Code block", icon: <Code2 className="h-4 w-4" />, keywords: "code block pre snippet", run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { id: "table", label: "Table", hint: "3×3 grid", icon: <TableIcon className="h-4 w-4" />, keywords: "table grid cells rows columns", run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
];

// ── Custom input rule: "[]" + space → task list ─────────────────────
function CustomInputRules() {
  return Extension.create({
    name: "customInputRules",
    addInputRules() {
      const taskListType = this.editor.schema.nodes.taskList;
      if (!taskListType) return [];
      return [
        wrappingInputRule({
          find: /^\s*\[\]\s$/,
          type: taskListType,
        }),
      ];
    },
  });
}

export function TiptapEditor({
  content,
  onChange,
  editable = true,
  placeholder = "Add notes, checklists, links...",
  autoFocus = false,
  tasks = [],
  toolbar = false,
  onConvertCheckbox,
}: TiptapEditorProps) {
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const onConvertCheckboxRef = useRef(onConvertCheckbox);
  onConvertCheckboxRef.current = onConvertCheckbox;
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [convertHover, setConvertHover] = useState<{
    top: number;
    left: number;
    itemPos: number;
    text: string;
  } | null>(null);
  const [converting, setConverting] = useState(false);

  const [taskSuggest, setTaskSuggest] = useState<{
    active: boolean;
    query: string;
    coords: { top: number; left: number } | null;
  }>({ active: false, query: "", coords: null });

  const [slash, setSlash] = useState<{
    active: boolean;
    query: string;
    coords: { top: number; left: number } | null;
    from: number; // position of the `/`
    selectedIndex: number;
  }>({ active: false, query: "", coords: null, from: 0, selectedIndex: 0 });

  const [linkPopover, setLinkPopover] = useState<{
    open: boolean;
    coords: { top: number; left: number } | null;
    value: string;
    existing: boolean;
  }>({ open: false, coords: null, value: "", existing: false });

  const extensions = useMemo(
    () => [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, underline: false }),
      Underline,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true, HTMLAttributes: { class: "tiptap-table" } }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({
        openOnClick: true,
        autolink: true,
        HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
      }),
      Placeholder.configure({
        includeChildren: true,
        showOnlyWhenEditable: true,
        placeholder: ({ node, editor: ed, pos }) => {
          if (node.type.name !== "paragraph" || node.content.size > 0) return "";
          try {
            const $pos = ed.state.doc.resolve(pos);
            let listDepth = -1;
            for (let d = $pos.depth; d >= 0; d--) {
              const n = $pos.node(d);
              if (
                n.type.name === "bulletList" ||
                n.type.name === "orderedList" ||
                n.type.name === "taskList"
              ) {
                listDepth = d;
                break;
              }
            }
            if (listDepth <= 0) return placeholder;
            const parent = $pos.node(listDepth - 1);
            const indexInParent = $pos.index(listDepth - 1);
            let headingText = "";
            for (let i = indexInParent - 1; i >= 0; i--) {
              const sib = parent.child(i);
              if (sib.type.name === "heading") {
                headingText = sib.textContent.toLowerCase();
                break;
              }
            }
            if (headingText.includes("agenda")) return "Add an agenda item...";
            if (headingText.includes("discussion")) return "Add a discussion point...";
            if (headingText.includes("action")) return "Add an action item...";
            if (headingText.includes("next step")) return "Add a next step...";
            if (headingText.includes("idea")) return "Add an idea...";
            if (headingText === "pros") return "Add a pro...";
            if (headingText === "cons") return "Add a con...";
            return "";
          } catch {
            return placeholder;
          }
        },
      }),
      TaskLink,
      TaskChip,
      CustomInputRules(),
    ],
    [placeholder]
  );

  const editor = useEditor({
    extensions,
    content,
    editable,
    autofocus: autoFocus ? "end" : false,
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      if (html === "<p></p>" || html === "") {
        onChange("");
      } else {
        onChange(html);
      }
      checkForBrackets(ed);
      checkForSlash(ed);
    },
    editorProps: {
      attributes: { class: "tiptap-editor" },
      handleKeyDown: (_view, event) => {
        // Slash menu navigation
        if (slash.active && filteredSlashRef.current.length > 0) {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setSlash((s) => ({
              ...s,
              selectedIndex: (s.selectedIndex + 1) % filteredSlashRef.current.length,
            }));
            return true;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setSlash((s) => ({
              ...s,
              selectedIndex: (s.selectedIndex - 1 + filteredSlashRef.current.length) % filteredSlashRef.current.length,
            }));
            return true;
          }
          if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            runSlashAtRef.current?.(filteredSlashRef.current[slash.selectedIndex]);
            return true;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setSlash((s) => ({ ...s, active: false }));
            return true;
          }
        }
        if (taskSuggest.active && event.key === "Escape") {
          setTaskSuggest({ active: false, query: "", coords: null });
          return true;
        }
        // Cmd/Ctrl + K → link prompt
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          openLinkPopover();
          return true;
        }
        return false;
      },
    },
  });

  const checkForBrackets = useCallback(
    (ed: any) => {
      if (!ed) return;
      const { from } = ed.state.selection;
      const $from = ed.state.doc.resolve(from);
      const textBefore = $from.parent.textBetween(
        Math.max(0, $from.parentOffset - 100),
        $from.parentOffset,
        undefined,
        "\ufffc"
      );
      const bracketIndex = textBefore.lastIndexOf("[[");
      if (bracketIndex === -1 || textBefore.indexOf("]]", bracketIndex) !== -1) {
        if (taskSuggest.active) setTaskSuggest({ active: false, query: "", coords: null });
        return;
      }
      const query = textBefore.slice(bracketIndex + 2);
      const coords = ed.view.coordsAtPos(from);
      setTaskSuggest({ active: true, query, coords: { top: coords.bottom + 4, left: coords.left } });
    },
    [taskSuggest.active]
  );

  // ── Slash menu detection ────────────────────────────────────────────
  const checkForSlash = useCallback(
    (ed: any) => {
      if (!ed) return;
      const { from } = ed.state.selection;
      const $from = ed.state.doc.resolve(from);
      // Only inside top-level paragraphs / headings, not inside code blocks
      if ($from.parent.type.name === "codeBlock") {
        if (slash.active) setSlash((s) => ({ ...s, active: false }));
        return;
      }
      const textBefore = $from.parent.textBetween(
        Math.max(0, $from.parentOffset - 50),
        $from.parentOffset,
        undefined,
        "\ufffc"
      );
      // match "/" at start, or after whitespace
      const m = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
      if (!m) {
        if (slash.active) setSlash((s) => ({ ...s, active: false }));
        return;
      }
      const query = m[1];
      const slashPos = from - query.length - 1; // position of "/"
      const coords = ed.view.coordsAtPos(from);
      setSlash((s) => ({
        active: true,
        query,
        coords: { top: coords.bottom + 4, left: coords.left },
        from: slashPos,
        selectedIndex: s.active && s.query === query ? s.selectedIndex : 0,
      }));
    },
    [slash.active, slash.query]
  );

  const filteredSlash = useMemo(() => {
    if (!slash.active) return [];
    const q = slash.query.toLowerCase().trim();
    if (!q) return SLASH_ITEMS;
    return SLASH_ITEMS.filter(
      (it) => it.label.toLowerCase().includes(q) || it.keywords.includes(q)
    );
  }, [slash.active, slash.query]);

  const filteredSlashRef = useRef(filteredSlash);
  filteredSlashRef.current = filteredSlash;

  const runSlashItem = useCallback(
    (item: SlashItem) => {
      if (!editor) return;
      const deleteFrom = slash.from;
      const deleteTo = editor.state.selection.from;
      editor.chain().focus().deleteRange({ from: deleteFrom, to: deleteTo }).run();
      item.run(editor);
      setSlash({ active: false, query: "", coords: null, from: 0, selectedIndex: 0 });
    },
    [editor, slash.from]
  );

  const runSlashAtRef = useRef(runSlashItem);
  runSlashAtRef.current = runSlashItem;

  // Clamp selected index if list shrinks
  useEffect(() => {
    if (slash.active && slash.selectedIndex >= filteredSlash.length) {
      setSlash((s) => ({ ...s, selectedIndex: 0 }));
    }
  }, [slash.active, slash.selectedIndex, filteredSlash.length]);

  useEffect(() => {
    if (!editor) return;
    const handler = () => {
      checkForBrackets(editor);
      checkForSlash(editor);
    };
    editor.on("selectionUpdate", handler);
    return () => { editor.off("selectionUpdate", handler); };
  }, [editor, checkForBrackets, checkForSlash]);

  const insertTaskLink = useCallback(
    (task: TaskSuggestion) => {
      if (!editor) return;
      const { from } = editor.state.selection;
      const $from = editor.state.doc.resolve(from);
      const textBefore = $from.parent.textBetween(
        Math.max(0, $from.parentOffset - 100),
        $from.parentOffset,
        undefined,
        "\ufffc"
      );
      const bracketIndex = textBefore.lastIndexOf("[[");
      if (bracketIndex === -1) return;
      const deleteFrom = from - (textBefore.length - bracketIndex);
      const deleteTo = from;
      editor
        .chain()
        .focus()
        .deleteRange({ from: deleteFrom, to: deleteTo })
        .insertContent({ type: "taskLink", attrs: { taskId: task.id, taskTitle: task.title } })
        .insertContent(" ")
        .run();
      setTaskSuggest({ active: false, query: "", coords: null });
    },
    [editor]
  );

  const filteredTasks = useMemo(() => {
    if (!taskSuggest.active || !taskSuggest.query) return tasksRef.current.slice(0, 8);
    const q = taskSuggest.query.toLowerCase();
    return tasksRef.current.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 8);
  }, [taskSuggest.active, taskSuggest.query, tasks]);

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable);
  }, [editor, editable]);

  useEffect(() => {
    if (editor && !editor.isFocused) {
      const currentHtml = editor.getHTML();
      const normalizedCurrent = currentHtml === "<p></p>" ? "" : currentHtml;
      const normalizedNew = content || "";
      if (normalizedCurrent !== normalizedNew) {
        editor.commands.setContent(content || "");
      }
    }
  }, [editor, content]);

  // ── Link popover ────────────────────────────────────────────────────
  const openLinkPopover = useCallback(() => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to && !editor.isActive("link")) return; // require selection or existing link
    const existing = editor.getAttributes("link").href ?? "";
    try {
      const coords = editor.view.coordsAtPos(from);
      setLinkPopover({
        open: true,
        coords: { top: coords.bottom + 6, left: coords.left },
        value: existing,
        existing: !!existing,
      });
    } catch {
      setLinkPopover({ open: true, coords: null, value: existing, existing: !!existing });
    }
  }, [editor]);

  const applyLink = useCallback(() => {
    if (!editor) return;
    const url = linkPopover.value.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      const normalized = /^https?:\/\//i.test(url) || url.startsWith("mailto:") ? url : `https://${url}`;
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    }
    setLinkPopover({ open: false, coords: null, value: "", existing: false });
  }, [editor, linkPopover.value]);

  const removeLink = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkPopover({ open: false, coords: null, value: "", existing: false });
  }, [editor]);

  // Open link popover when clicking an existing link
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom as HTMLElement;
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const anchor = target.closest("a");
      if (anchor && dom.contains(anchor) && editor.isEditable) {
        // Let users edit via popover with modifier-less click
        if (!(e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          const rect = anchor.getBoundingClientRect();
          setLinkPopover({
            open: true,
            coords: { top: rect.bottom + 6, left: rect.left },
            value: anchor.getAttribute("href") ?? "",
            existing: true,
          });
        }
      }
    };
    dom.addEventListener("click", onClick);
    return () => dom.removeEventListener("click", onClick);
  }, [editor]);

  // ── "Convert checkbox to task" hover affordance ──────────────────
  useEffect(() => {
    if (!editor || !onConvertCheckbox) return;
    const dom = editor.view.dom as HTMLElement;

    const computeFor = (li: HTMLElement) => {
      if (!wrapperRef.current) return null;
      // Skip items already converted to a chip
      if (li.querySelector("[data-task-chip]")) return null;
      const text = (li.textContent ?? "").trim();
      if (!text) return null;
      try {
        const inside = editor.view.posAtDOM(li, 0);
        if (inside == null || inside < 0) return null;
        // posAtDOM returns a position *inside* the node; step back one to land on the node itself
        const itemPos = Math.max(0, inside - 1);
        const node = editor.state.doc.nodeAt(itemPos);
        if (!node || node.type.name !== "taskItem") return null;
        const liRect = li.getBoundingClientRect();
        const wrapRect = wrapperRef.current.getBoundingClientRect();
        return {
          top: liRect.top - wrapRect.top + 2,
          left: liRect.right - wrapRect.left - 24,
          itemPos,
          text,
        };
      } catch {
        return null;
      }
    };

    const onMove = (e: MouseEvent) => {
      if (!editor.isEditable) return;
      const target = e.target as HTMLElement;
      const li = target?.closest?.('li[data-type="taskItem"]') as HTMLElement | null;
      if (!li || !dom.contains(li)) {
        setConvertHover((cur) => (cur ? null : cur));
        return;
      }
      const next = computeFor(li);
      setConvertHover(next);
    };
    const onLeave = () => setConvertHover(null);

    dom.addEventListener("mousemove", onMove);
    dom.addEventListener("mouseleave", onLeave);
    return () => {
      dom.removeEventListener("mousemove", onMove);
      dom.removeEventListener("mouseleave", onLeave);
    };
  }, [editor, onConvertCheckbox]);

  const replaceCheckboxWithChip = useCallback(
    (itemPos: number, task: { id: string; title: string }) => {
      if (!editor) return;
      editor
        .chain()
        .command(({ tr, state, dispatch }) => {
          const node = state.doc.nodeAt(itemPos);
          if (!node || node.type.name !== "taskItem") return false;
          const taskItemType = state.schema.nodes.taskItem;
          const paragraphType = state.schema.nodes.paragraph;
          const chipType = state.schema.nodes.taskChip;
          if (!taskItemType || !paragraphType || !chipType) return false;
          const chip = chipType.create({ taskId: task.id, taskTitle: task.title });
          const paragraph = paragraphType.create(null, [chip]);
          const newItem = taskItemType.create(
            { ...node.attrs, checked: false },
            [paragraph],
          );
          tr.replaceRangeWith(itemPos, itemPos + node.nodeSize, newItem);
          if (dispatch) dispatch(tr);
          return true;
        })
        .run();
    },
    [editor],
  );

  const handleConvertClick = useCallback(async () => {
    if (!convertHover || converting) return;
    const cb = onConvertCheckboxRef.current;
    if (!cb) return;
    setConverting(true);
    const { text, itemPos } = convertHover;
    try {
      const task = await cb(text);
      if (task) replaceCheckboxWithChip(itemPos, task);
    } finally {
      setConverting(false);
      setConvertHover(null);
    }
  }, [convertHover, converting, replaceCheckboxWithChip]);

  if (!editor) return null;

  const inTable = editor.isActive("table");

  return (
    <div
      ref={wrapperRef}
      className={toolbar
        ? "relative rounded-lg bg-transparent"
        : "relative rounded-lg border border-primary/30 bg-muted/30 transition-colors focus-within:ring-2 focus-within:ring-primary/40"}>


      {editable && (
        <BubbleMenu editor={editor} className="tiptap-bubble-menu">
          {inTable ? (
            <>
              <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="tiptap-bubble-btn" title="Add row below">
                <Rows3 className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="tiptap-bubble-btn" title="Add column right">
                <Columns3 className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleHeaderRow().run()} className="tiptap-bubble-btn" title="Toggle header row">
                <Plus className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="tiptap-bubble-btn" title="Delete row">
                <Rows3 className="h-3.5 w-3.5 text-destructive" />
              </button>
              <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="tiptap-bubble-btn" title="Delete column">
                <Columns3 className="h-3.5 w-3.5 text-destructive" />
              </button>
              <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="tiptap-bubble-btn" title="Delete table">
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} className={`tiptap-bubble-btn ${editor.isActive("bold") ? "is-active" : ""}`} title="Bold (⌘B)">
                <Bold className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} className={`tiptap-bubble-btn ${editor.isActive("italic") ? "is-active" : ""}`} title="Italic (⌘I)">
                <Italic className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleUnderline().run()} className={`tiptap-bubble-btn ${editor.isActive("underline") ? "is-active" : ""}`} title="Underline (⌘U)">
                <UnderlineIcon className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleStrike().run()} className={`tiptap-bubble-btn ${editor.isActive("strike") ? "is-active" : ""}`} title="Strikethrough (⌘⇧X)">
                <Strikethrough className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleCode().run()} className={`tiptap-bubble-btn ${editor.isActive("code") ? "is-active" : ""}`} title="Code (⌘E)">
                <Code className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={openLinkPopover} className={`tiptap-bubble-btn ${editor.isActive("link") ? "is-active" : ""}`} title="Link (⌘K)">
                <Link2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <span className="tiptap-bubble-sep" />
              <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={`tiptap-bubble-btn ${editor.isActive("heading", { level: 1 }) ? "is-active" : ""}`} title="Heading 1">
                <Heading1 className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={`tiptap-bubble-btn ${editor.isActive("heading", { level: 2 }) ? "is-active" : ""}`} title="Heading 2">
                <Heading2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} className={`tiptap-bubble-btn ${editor.isActive("heading", { level: 3 }) ? "is-active" : ""}`} title="Heading 3">
                <Heading3 className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} className={`tiptap-bubble-btn ${editor.isActive("bulletList") ? "is-active" : ""}`} title="Bullet list">
                <List className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={`tiptap-bubble-btn ${editor.isActive("orderedList") ? "is-active" : ""}`} title="Numbered list">
                <ListOrdered className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleTaskList().run()} className={`tiptap-bubble-btn ${editor.isActive("taskList") ? "is-active" : ""}`} title="Checklist">
                <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={`tiptap-bubble-btn ${editor.isActive("blockquote") ? "is-active" : ""}`} title="Quote">
                <Quote className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </>
          )}
        </BubbleMenu>
      )}
      {editable && toolbar && (
        <div className="tiptap-toolbar">
          <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} className={`tiptap-tb-btn ${editor.isActive("bold") ? "is-active" : ""}`} title="Bold (⌘B)">
            <Bold className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} className={`tiptap-tb-btn ${editor.isActive("italic") ? "is-active" : ""}`} title="Italic (⌘I)">
            <Italic className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleUnderline().run()} className={`tiptap-tb-btn ${editor.isActive("underline") ? "is-active" : ""}`} title="Underline (⌘U)">
            <UnderlineIcon className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleStrike().run()} className={`tiptap-tb-btn ${editor.isActive("strike") ? "is-active" : ""}`} title="Strikethrough (⌘⇧X)">
            <Strikethrough className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleCode().run()} className={`tiptap-tb-btn ${editor.isActive("code") ? "is-active" : ""}`} title="Code (⌘E)">
            <Code className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={openLinkPopover} className={`tiptap-tb-btn ${editor.isActive("link") ? "is-active" : ""}`} title="Link (⌘K)">
            <Link2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <span className="tiptap-tb-sep" />
          <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={`tiptap-tb-btn ${editor.isActive("heading", { level: 1 }) ? "is-active" : ""}`} title="Heading 1">
            <Heading1 className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={`tiptap-tb-btn ${editor.isActive("heading", { level: 2 }) ? "is-active" : ""}`} title="Heading 2">
            <Heading2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} className={`tiptap-tb-btn ${editor.isActive("heading", { level: 3 }) ? "is-active" : ""}`} title="Heading 3">
            <Heading3 className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <span className="tiptap-tb-sep" />
          <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} className={`tiptap-tb-btn ${editor.isActive("bulletList") ? "is-active" : ""}`} title="Bullet list">
            <List className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={`tiptap-tb-btn ${editor.isActive("orderedList") ? "is-active" : ""}`} title="Numbered list">
            <ListOrdered className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleTaskList().run()} className={`tiptap-tb-btn ${editor.isActive("taskList") ? "is-active" : ""}`} title="Checklist">
            <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={`tiptap-tb-btn ${editor.isActive("blockquote") ? "is-active" : ""}`} title="Quote">
            <Quote className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={`tiptap-tb-btn ${editor.isActive("codeBlock") ? "is-active" : ""}`} title="Code block">
            <Code2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <span className="tiptap-tb-sep" />
          <button type="button" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} className="tiptap-tb-btn" title="Insert table">
            <TableIcon className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={() => editor.chain().focus().setHorizontalRule().run()} className="tiptap-tb-btn" title="Divider">
            <Minus className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      )}
      <EditorContent editor={editor} />

      {/* Task link suggestion dropdown */}
      {editable && taskSuggest.active && taskSuggest.coords && (
        <div
          className="task-link-dropdown"
          style={{ position: "fixed", top: taskSuggest.coords.top, left: taskSuggest.coords.left, zIndex: 9999 }}
        >
          {filteredTasks.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted-foreground">No matching tasks</div>
          ) : (
            filteredTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                className="task-link-option"
                onMouseDown={(e) => { e.preventDefault(); insertTaskLink(t); }}
              >
                {t.title}
              </button>
            ))
          )}
        </div>
      )}

      {/* Slash command menu */}
      {editable && slash.active && slash.coords && filteredSlash.length > 0 && (
        <div
          className="slash-menu"
          style={{ position: "fixed", top: slash.coords.top, left: slash.coords.left, zIndex: 9999 }}
        >
          {filteredSlash.map((it, idx) => (
            <button
              key={it.id}
              type="button"
              className={`slash-menu-option ${idx === slash.selectedIndex ? "is-selected" : ""}`}
              onMouseEnter={() => setSlash((s) => ({ ...s, selectedIndex: idx }))}
              onMouseDown={(e) => { e.preventDefault(); runSlashItem(it); }}
            >
              <span className="slash-menu-icon">{it.icon}</span>
              <span className="slash-menu-label">
                <span className="slash-menu-title">{it.label}</span>
                {it.hint && <span className="slash-menu-hint">{it.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Link popover */}
      {editable && linkPopover.open && linkPopover.coords && (
        <>
          <div
            className="fixed inset-0 z-[9998]"
            onMouseDown={() => setLinkPopover({ open: false, coords: null, value: "", existing: false })}
          />
          <div
            className="link-popover"
            style={{ position: "fixed", top: linkPopover.coords.top, left: linkPopover.coords.left, zIndex: 9999 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              type="url"
              value={linkPopover.value}
              placeholder="Paste link or type URL"
              onChange={(e) => setLinkPopover((p) => ({ ...p, value: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); applyLink(); }
                if (e.key === "Escape") { e.preventDefault(); setLinkPopover({ open: false, coords: null, value: "", existing: false }); }
              }}
              className="link-popover-input"
            />
            <button type="button" className="link-popover-btn" onMouseDown={(e) => { e.preventDefault(); applyLink(); }}>
              {linkPopover.existing ? "Update" : "Add"}
            </button>
            {linkPopover.existing && (
              <button type="button" className="link-popover-btn link-popover-btn-danger" onMouseDown={(e) => { e.preventDefault(); removeLink(); }}>
                Remove
              </button>
            )}
          </div>
        </>
      )}

      {/* Convert checkbox to task button (hover-activated) */}
      {editable && onConvertCheckbox && convertHover && (
        <button
          type="button"
          className="tiptap-convert-task-btn"
          style={{ top: convertHover.top, left: convertHover.left }}
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={handleConvertClick}
          disabled={converting}
          title="Convert to task"
          aria-label="Convert checkbox to task"
        >
          <ArrowRightCircle className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      )}
    </div>
  );
}

import React, { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onBlur?: () => void;
  placeholder?: string;
}

/** Convert legacy plain/Markdown text (e.g. from Phase 1) into clean HTML for TipTap. */
function normalizeToHtml(raw: string): string {
  if (!raw || !raw.trim()) return '';
  if (/<(p|h1|h2|h3|ul|ol|blockquote|pre|div)\b/i.test(raw)) {
    return raw;
  }
  const lines = raw.split('\n');
  const out: string[] = [];
  let inList = false;

  const inlineMd = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (t.startsWith('## ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2>${inlineMd(t.slice(3))}</h2>`);
    } else if (t.startsWith('# ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h1>${inlineMd(t.slice(2))}</h1>`);
    } else if (t.startsWith('- ') || t.startsWith('* ')) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inlineMd(t.slice(2))}</li>`);
    } else if (/^\d+\.\s+/.test(t)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inlineMd(t.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${inlineMd(t)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('');
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  onBlur,
  placeholder = 'Write lore, character details, scenes, or notes…',
}) => {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder }),
      Link.configure({ openOnClick: false }),
    ],
    content: normalizeToHtml(value),
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    onBlur: () => {
      onBlur?.();
    },
  });

  // Sync external updates (switching docs or restoring a version snapshot)
  useEffect(() => {
    if (!editor) return;
    const target = normalizeToHtml(value);
    if (editor.getHTML() !== target) {
      editor.commands.setContent(target || '', { emitUpdate: false });
    }
  }, [value, editor]);

  if (!editor) return null;

  const btn = (active: boolean) =>
    `flex h-7 w-7 items-center justify-center rounded-md border text-xs transition ${
      active
        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
        : 'border-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-100'
    }`;

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0d121c]/65">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-800/80 px-2 py-1.5">
        <button type="button" title="Bold" onClick={() => editor.chain().focus().toggleBold().run()} className={btn(editor.isActive('bold'))}>
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Italic" onClick={() => editor.chain().focus().toggleItalic().run()} className={btn(editor.isActive('italic'))}>
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Strikethrough" onClick={() => editor.chain().focus().toggleStrike().run()} className={btn(editor.isActive('strike'))}>
          <Strikethrough className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Inline Code" onClick={() => editor.chain().focus().toggleCode().run()} className={btn(editor.isActive('code'))}>
          <Code className="h-3.5 w-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-800" />
        <button type="button" title="Heading 1" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={btn(editor.isActive('heading', { level: 1 }))}>
          <Heading1 className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Heading 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={btn(editor.isActive('heading', { level: 2 }))}>
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Bullet List" onClick={() => editor.chain().focus().toggleBulletList().run()} className={btn(editor.isActive('bulletList'))}>
          <List className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Numbered List" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={btn(editor.isActive('orderedList'))}>
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Quote" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={btn(editor.isActive('blockquote'))}>
          <Quote className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()} className={btn(false)}>
          <Minus className="h-3.5 w-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-800" />
        <button type="button" title="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} className={`${btn(false)} disabled:opacity-30`}>
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button type="button" title="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} className={`${btn(false)} disabled:opacity-30`}>
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="px-4 py-3">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};

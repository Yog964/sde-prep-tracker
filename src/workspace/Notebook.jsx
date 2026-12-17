import React from 'react';
import { Bold, Italic, List, ListOrdered, Heading2, Undo2, Redo2 } from 'lucide-react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

const tools = [
  ['Bold', Bold, 'bold', (chain) => chain.toggleBold()],
  ['Italic', Italic, 'italic', (chain) => chain.toggleItalic()],
  ['Heading', Heading2, 'heading', (chain) => chain.toggleHeading({ level: 2 })],
  ['Bulleted list', List, 'bulletList', (chain) => chain.toggleBulletList()],
  ['Numbered list', ListOrdered, 'orderedList', (chain) => chain.toggleOrderedList()],
  ['Undo', Undo2, null, (chain) => chain.undo()],
  ['Redo', Redo2, null, (chain) => chain.redo()],
];

export default function Notebook({ resource, onSave, onSelection }) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: false })],
    content: resource.content || '',
    editorProps: { attributes: { 'aria-label': 'Study notebook', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor: current }) => onSave(resource.id, current.getJSON(), current.getText()),
    onSelectionUpdate: ({ editor: current }) => {
      const { from, to } = current.state.selection;
      if (from !== to) {
        const text = current.state.doc.textBetween(from, to, '\n').trim().slice(0, 5000);
        if (text) onSelection?.({ text, resourceId: resource.id });
      }
    },
  });
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => tools.map(([, , mark]) => Boolean(mark && current?.isActive(mark))),
  });

  return (
    <div className="focus-viewer">
      <div className="focus-reader-toolbar" aria-label="Notebook formatting">
        {tools.map(([label, Icon, mark, command], index) => (
          <button type="button" key={label} className="focus-icon" title={label} aria-label={label}
            aria-pressed={mark ? Boolean(active?.[index]) : undefined} onClick={() => editor && command(editor.chain().focus()).run()}>
            <Icon size={16} />
          </button>
        ))}
      </div>
      <EditorContent editor={editor} className="focus-notebook" />
    </div>
  );
}

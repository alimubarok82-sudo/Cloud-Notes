import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Heading from '@tiptap/extension-heading';
import Underline from '@tiptap/extension-underline';
import Strike from '@tiptap/extension-strike';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import { Color } from '@tiptap/extension-color';
import { TextStyle } from '@tiptap/extension-text-style';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';

import { getFileMeta, getFileContent, updateFile } from '../lib/api';
import { User } from 'firebase/auth';
import { 
  ArrowLeft, Save, Loader2, Bold, Italic, Underline as UnderlineIcon, 
  Strikethrough, List, ListOrdered, CheckSquare, AlignLeft, AlignCenter, 
  AlignRight, AlignJustify, Heading1, Heading2, Highlighter, Link as LinkIcon, Image as ImageIcon
} from 'lucide-react';
import debounce from 'lodash/debounce';

export default function Editor({ user }: { user: User }) {
  const { id } = useParams<{id: string}>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [docName, setDocName] = useState('Untitled Document');
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const { data: meta } = useQuery({
    queryKey: ['fileMeta', id],
    queryFn: () => getFileMeta(id!),
    enabled: !!id,
  });

  const { data: initialContent, isLoading: isContentLoading } = useQuery({
    queryKey: ['fileContent', id],
    queryFn: () => getFileContent(id!),
    enabled: !!id,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (meta?.name) setDocName(meta.name);
  }, [meta]);

  const saveMutation = useMutation({
    mutationFn: (updates: { name?: string; content?: any }) => updateFile(id!, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['files'] });
      setLastSaved(new Date());
    },
    onSettled: () => setIsSaving(false)
  });

  const debouncedSave = useCallback(
    debounce((content: any) => {
      saveMutation.mutate({ content });
    }, 2000),
    [id]
  );

  const editor = useEditor({
    extensions: [
      StarterKit,
      Heading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
      Underline,
      Strike,
      TaskList,
      TaskItem.configure({ nested: true }),
      Highlight,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      Link.configure({ openOnClick: false }),
      Image,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialContent || '',
    editorProps: {
      attributes: {
        class: 'prose prose-sm sm:prose-base dark:prose-invert prose-blue max-w-none focus:outline-none min-h-[700px] text-slate-700 dark:text-gray-300 leading-relaxed',
      },
    },
    onUpdate: ({ editor }) => {
      setIsSaving(true);
      debouncedSave(editor.getJSON());
    },
  });

  useEffect(() => {
    if (editor && initialContent && editor.isEmpty) {
      editor.commands.setContent(initialContent);
    }
  }, [editor, initialContent]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDocName(e.target.value);
    setIsSaving(true);
    saveMutation.mutate({ name: e.target.value });
  };

  if (isContentLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-gray-950 flex flex-col font-sans text-slate-800">
      {/* Header */}
      <header className="h-16 bg-white dark:bg-gray-900 border-b border-slate-200 dark:border-gray-800 flex items-center px-6 gap-4 shrink-0 sticky top-0 z-20">
        <button 
          onClick={() => navigate('/')}
          className="p-2 hover:bg-slate-100 dark:hover:bg-gray-800 rounded-full text-slate-500 transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 flex items-center gap-4">
          <input 
            type="text" 
            value={docName}
            onChange={handleNameChange}
            className="text-lg font-bold bg-transparent border-transparent hover:border-slate-200 dark:hover:border-gray-700 focus:border-blue-200 focus:ring-0 rounded px-2 py-1 transition-colors w-full max-w-md text-slate-900 dark:text-white"
          />
          <div className="flex items-center text-xs text-slate-500 dark:text-gray-400 gap-2">
            {isSaving ? (
              <span className="flex items-center gap-1"><Loader2 size={12} className="animate-spin"/> Saving...</span>
            ) : lastSaved ? (
              <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500"></span> Saved to Drive</span>
            ) : (
              <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500"></span> All changes saved in Drive</span>
            )}
          </div>
        </div>
      </header>

      {/* Toolbar */}
      {editor && (
        <div className="h-12 sticky top-16 z-10 border-b border-slate-100 dark:border-gray-800 bg-white dark:bg-gray-900/90 backdrop-blur flex items-center gap-2 px-6 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1 border-r border-slate-200 dark:border-gray-700 pr-2 mr-1">
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('heading', { level: 1 }) ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Heading 1"
            ><Heading1 size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('heading', { level: 2 }) ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Heading 2"
            ><Heading2 size={18} /></button>
          </div>
          
          <div className="flex items-center gap-1 border-r border-slate-200 dark:border-gray-700 pr-2 mr-1">
            <button
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('bold') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Bold"
            ><Bold size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('italic') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Italic"
            ><Italic size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('underline') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Underline"
            ><UnderlineIcon size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('strike') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Strikethrough"
            ><Strikethrough size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleHighlight().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('highlight') ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-500' : 'text-slate-600 dark:text-gray-300'}`}
              title="Highlight"
            ><Highlighter size={18} /></button>
          </div>

          <div className="flex items-center gap-1 border-r border-slate-200 dark:border-gray-700 pr-2 mr-1">
            <button
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive({ textAlign: 'left' }) ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Align Left"
            ><AlignLeft size={18} /></button>
            <button
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive({ textAlign: 'center' }) ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Align Center"
            ><AlignCenter size={18} /></button>
            <button
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive({ textAlign: 'right' }) ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Align Right"
            ><AlignRight size={18} /></button>
            <button
              onClick={() => editor.chain().focus().setTextAlign('justify').run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive({ textAlign: 'justify' }) ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Justify"
            ><AlignJustify size={18} /></button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('bulletList') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Bullet List"
            ><List size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('orderedList') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Ordered List"
            ><ListOrdered size={18} /></button>
            <button
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors ${editor.isActive('taskList') ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30' : 'text-slate-600 dark:text-gray-300'}`}
              title="Checklist"
            ><CheckSquare size={18} /></button>
          </div>
          
        </div>
      )}

      {/* Editor Canvas */}
      <main className="flex-1 overflow-auto p-4 sm:p-8 flex justify-center">
        <div className="w-full max-w-[816px] bg-white dark:bg-gray-900 shadow-[0_2px_15px_rgba(0,0,0,0.05)] rounded-sm p-10 sm:p-16 mb-20 relative border border-slate-100 dark:border-gray-800"> 
          <EditorContent editor={editor} />
        </div>
      </main>
    </div>
  );
}

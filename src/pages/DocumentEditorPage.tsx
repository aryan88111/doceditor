import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { ArrowLeft, CheckCircle2, CloudOff, Eye, Loader2, Save, Users } from 'lucide-react';
import { getDocument, updateDocument } from '../api/generated/sdk.gen';
import type { DocumentDetailDto } from '../api/generated/types.gen';
import { EditorToolbar } from '../components/EditorToolbar';
import { ShareModal } from '../components/ShareModal';
import { extractApiError } from '../lib/api-client';

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

export function DocumentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [doc, setDoc] = useState<DocumentDetailDto | null>(null);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [shareOpen, setShareOpen] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const titleRef = useRef(title);
  titleRef.current = title;

  const isReadOnly = doc?.role === 'VIEWER';

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: 'Start writing your document...',
      }),
    ],
    editable: !isReadOnly,
    editorProps: {
      attributes: {
        class:
          'prose prose-slate max-w-none focus:outline-none prose-headings:font-semibold prose-p:leading-relaxed',
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (isReadOnly) return;
      scheduleSave(titleRef.current, ed.getJSON() as Record<string, unknown>);
    },
  });

  const performSave = useCallback(
    async (nextTitle: string, nextContent: Record<string, unknown>) => {
      if (!id) return;
      setSaveStatus('saving');
      try {
        const res = await updateDocument({
          path: { id },
          body: {
            title: nextTitle.trim() || 'Untitled Document',
            content: nextContent,
          },
        });
        if (res.error || !res.data) {
          setSaveStatus('error');
          return;
        }
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    },
    [id],
  );

  const scheduleSave = useCallback(
    (nextTitle: string, nextContent: Record<string, unknown>) => {
      setSaveStatus('unsaved');
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        performSave(nextTitle, nextContent);
      }, 800);
    },
    [performSave],
  );

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);

    getDocument({ path: { id } })
      .then((res) => {
        if (res.error || !res.data) {
          setLoadError(extractApiError(res.error, 'Document not found or access denied'));
          return;
        }
        setDoc(res.data);
        setTitle(res.data.title);
        if (editor) {
          editor.setEditable(res.data.role !== 'VIEWER');
          editor.commands.setContent(res.data.content);
        }
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Failed to load document');
      })
      .finally(() => setLoading(false));
  }, [id, editor]);

  // Warn before leaving tab if unsaved
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === 'unsaved' || saveStatus === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  // Ctrl/Cmd + S shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isReadOnly && editor) {
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          performSave(titleRef.current, editor.getJSON() as Record<string, unknown>);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReadOnly, editor, performSave]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading document...
      </div>
    );
  }

  if (loadError || !doc) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <p className="text-base font-medium text-red-600">{loadError || 'Document not found'}</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Back to Documents
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            title="Back to Documents"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <input
            type="text"
            value={title}
            disabled={isReadOnly}
            onChange={(e) => {
              const val = e.target.value;
              setTitle(val);
              if (!isReadOnly && editor) {
                scheduleSave(val, editor.getJSON() as Record<string, unknown>);
              }
            }}
            onBlur={() => {
              if (!title.trim()) {
                setTitle('Untitled Document');
              }
            }}
            maxLength={200}
            className="min-w-0 flex-1 max-w-md rounded-md px-2 py-1 text-base font-semibold text-slate-900 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-transparent"
          />

          {doc.sourceFileName && (
            <span className="hidden rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-500 md:inline">
              Imported from {doc.sourceFileName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {isReadOnly ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              <Eye className="h-3.5 w-3.5" />
              Read-only (Viewer)
            </span>
          ) : (
            <>
              <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex">
                {saveStatus === 'saving' && (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                    Saving...
                  </>
                )}
                {saveStatus === 'saved' && (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Saved
                  </>
                )}
                {saveStatus === 'unsaved' && 'Unsaved changes'}
                {saveStatus === 'error' && (
                  <span className="inline-flex items-center gap-1 text-red-600">
                    <CloudOff className="h-3.5 w-3.5" />
                    Save failed
                  </span>
                )}
              </span>

              <button
                type="button"
                onClick={() => {
                  if (editor) {
                    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
                    performSave(title, editor.getJSON() as Record<string, unknown>);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Save className="h-4 w-4" />
                Save
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Users className="h-4 w-4" />
            Share
          </button>
        </div>
      </header>

      {!isReadOnly && <EditorToolbar editor={editor} />}

      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="min-h-[680px] rounded-xl border border-slate-200 bg-white px-8 py-10 shadow-sm sm:px-14 sm:py-12">
          <EditorContent editor={editor} />
        </div>
      </main>

      <ShareModal
        open={shareOpen}
        documentId={doc.id}
        documentTitle={title || doc.title}
        owner={doc.owner}
        isOwner={doc.role === 'OWNER'}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpDown,
  Clock,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileUp,
  LayoutGrid,
  List as ListIcon,
  LogOut,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  createDocument,
  deleteDocument,
  listDocuments,
} from '../api/generated/sdk.gen';
import type { DocumentListItemDto } from '../api/generated/types.gen';
import { FileImportModal } from '../components/FileImportModal';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../lib/api-client';

type FilterTab = 'all' | 'owned' | 'shared';
type ViewMode = 'grid' | 'list';
type SortBy = 'updated' | 'title';

interface QuickTemplate {
  id: string;
  label: string;
  subtitle: string;
  title: string;
  icon: typeof FileText;
  accent: string;
  content?: Record<string, unknown>;
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    id: 'blank',
    label: 'Blank document',
    subtitle: 'Start from scratch',
    title: 'Untitled Document',
    icon: Plus,
    accent: 'bg-indigo-600 text-white',
  },
  {
    id: 'meeting',
    label: 'Meeting notes',
    subtitle: 'Agenda & action items',
    title: 'Team Meeting Notes',
    icon: FileSpreadsheet,
    accent: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Team Meeting Notes' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Agenda' }] },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Updates & blockers' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Key decisions' }] }] },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Action Items' }] },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Owner — Next step' }] }] },
          ],
        },
      ],
    },
  },
  {
    id: 'spec',
    label: 'Project brief',
    subtitle: 'Goals, scope & risks',
    title: 'Project Brief',
    icon: FileCode2,
    accent: 'bg-amber-50 text-amber-600 border border-amber-200',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Project Brief' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Objective' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Summarize the problem and desired outcome.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Scope & Milestones' }] },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Phase 1: Core delivery' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Phase 2: Polish & rollout' }] }] },
          ],
        },
      ],
    },
  },
];

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [allDocs, setAllDocs] = useState<DocumentListItemDto[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortBy>('updated');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDocuments({ query: { filter: 'all' } });
      if (res.error) {
        setError(extractApiError(res.error, 'Failed to load documents'));
        return;
      }
      setAllDocs(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  const handleCreateTemplate = async (tpl: QuickTemplate) => {
    setCreatingId(tpl.id);
    setError(null);
    try {
      const res = await createDocument({
        body: {
          title: tpl.title,
          ...(tpl.content ? { content: tpl.content } : {}),
        },
      });
      if (res.error || !res.data) {
        setError(extractApiError(res.error, 'Could not create document'));
        return;
      }
      navigate(`/docs/${res.data.id}`);
    } finally {
      setCreatingId(null);
    }
  };

  const handleDelete = async (e: React.MouseEvent, doc: DocumentListItemDto) => {
    e.stopPropagation();
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;

    const res = await deleteDocument({ path: { id: doc.id } });
    if (res.error) {
      setError(extractApiError(res.error, 'Could not delete document'));
      return;
    }
    setAllDocs((prev) => prev.filter((d) => d.id !== doc.id));
  };

  const counts = useMemo(
    () => ({
      all: allDocs.length,
      owned: allDocs.filter((d) => d.role === 'OWNER').length,
      shared: allDocs.filter((d) => d.role !== 'OWNER').length,
    }),
    [allDocs],
  );

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDocs
      .filter((doc) => {
        if (filter === 'owned' && doc.role !== 'OWNER') return false;
        if (filter === 'shared' && doc.role === 'OWNER') return false;
        if (!q) return true;
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.plainTextPreview.toLowerCase().includes(q) ||
          doc.owner.name.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [allDocs, filter, search, sortBy]);

  const roleBadge = (role: DocumentListItemDto['role']) => {
    if (role === 'OWNER') {
      return (
        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
          Owner
        </span>
      );
    }
    if (role === 'EDITOR') {
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          Shared · Editor
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
        Shared · Viewer
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">Ajaia Docs</span>
              <span className="ml-2 hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 sm:inline">
                Workspace
              </span>
            </div>
          </div>

          {/* Header Search */}
          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents by title, content, or owner..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                {getInitials(user?.name || 'U')}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-sm font-medium leading-tight text-slate-900">{user?.name}</p>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch User
            </button>
          </div>
        </div>
      </header>

      {/* Quick Start Template Strip */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-slate-100/80 to-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              Start a new document
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {QUICK_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              const isBusy = creatingId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={creatingId !== null}
                  onClick={() => handleCreateTemplate(tpl)}
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md disabled:opacity-60"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tpl.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600">
                      {isBusy ? 'Creating...' : tpl.label}
                    </p>
                    <p className="truncate text-xs text-slate-500">{tpl.subtitle}</p>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="group flex items-center gap-3.5 rounded-xl border border-dashed border-slate-300 bg-white/70 p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-white hover:shadow-md"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600">
                <FileUp className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600">
                  Import file
                </p>
                <p className="truncate text-xs text-slate-500">.txt, .md, .docx</p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Main Document Browser */}
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        {/* Mobile search */}
        <div className="relative mb-4 md:hidden">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, content, owner..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {/* Filter Tabs + View/Sort Controls */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            {(
              [
                { id: 'all', label: 'All Documents', count: counts.all },
                { id: 'owned', label: 'Owned by Me', count: counts.owned },
                { id: 'shared', label: 'Shared with Me', count: counts.shared },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  filter === tab.id
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    filter === tab.id
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="updated">Last modified</option>
                <option value="title">Title (A–Z)</option>
              </select>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Grid view"
                className={`rounded-md p-1.5 transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                className={`rounded-md p-1.5 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <ListIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {loading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="h-5 w-2/3 rounded bg-slate-200" />
                <div className="mt-3 h-3.5 w-full rounded bg-slate-100" />
                <div className="mt-2 h-3.5 w-4/5 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : visibleDocs.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">No documents found</h3>
            <p className="mt-1 text-sm text-slate-500">
              {search
                ? `No matches for "${search}". Try a different search term.`
                : filter === 'shared'
                  ? 'No documents have been shared with you yet.'
                  : 'Create a document from a template above or import a .txt, .md, or .docx file.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDocs.map((doc) => (
              <div
                key={doc.id}
                onClick={() => navigate(`/docs/${doc.id}`)}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600">
                        <FileText className="h-4 w-4" />
                      </div>
                      <h2 className="truncate text-base font-semibold text-slate-900 group-hover:text-indigo-600">
                        {doc.title}
                      </h2>
                    </div>

                    {doc.role === 'OWNER' && (
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, doc)}
                        title="Delete document"
                        className="rounded-md p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-slate-500">
                    {doc.plainTextPreview || 'Empty document — click to start writing.'}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {roleBadge(doc.role)}
                      {doc.shareCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          <Users className="h-3 w-3" />
                          {doc.shareCount}
                        </span>
                      )}
                      {doc.sourceFileName && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                          Imported
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatRelativeTime(doc.updatedAt)}
                    </span>
                  </div>

                  {doc.role !== 'OWNER' && (
                    <p className="text-xs text-slate-400">Owner: {doc.owner.name}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Access</th>
                  <th className="hidden px-4 py-3 md:table-cell">Owner</th>
                  <th className="px-4 py-3 text-right">Modified</th>
                  <th className="w-12 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => navigate(`/docs/${doc.id}`)}
                    className="group cursor-pointer transition-colors hover:bg-indigo-50/40"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900 group-hover:text-indigo-600">
                            {doc.title}
                          </p>
                          <p className="truncate text-xs text-slate-400 max-w-md">
                            {doc.plainTextPreview || 'Empty document'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-3.5 sm:table-cell">{roleBadge(doc.role)}</td>
                    <td className="hidden px-4 py-3.5 text-slate-600 md:table-cell">
                      {doc.role === 'OWNER' ? 'You' : doc.owner.name}
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs text-slate-500">
                      {formatRelativeTime(doc.updatedAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {doc.role === 'OWNER' && (
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, doc)}
                          title="Delete document"
                          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <FileImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(docId) => {
          setImportOpen(false);
          navigate(`/docs/${docId}`);
        }}
      />
    </div>
  );
}

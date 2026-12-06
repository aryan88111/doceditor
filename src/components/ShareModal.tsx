import { useEffect, useState } from 'react';
import { Trash2, UserPlus, Users, X } from 'lucide-react';
import {
  listDocumentShares,
  revokeDocumentShare,
  searchUsers,
  shareDocument,
} from '../api/generated/sdk.gen';
import type { DocumentShareItemDto, UserProfileDto } from '../api/generated/types.gen';
import { extractApiError } from '../lib/api-client';

interface ShareModalProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  owner: UserProfileDto;
  isOwner: boolean;
  onClose: () => void;
}

export function ShareModal({
  open,
  documentId,
  documentTitle,
  owner,
  isOwner,
  onClose,
}: ShareModalProps) {
  const [shares, setShares] = useState<DocumentShareItemDto[]>([]);
  const [suggestions, setSuggestions] = useState<UserProfileDto[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setLoading(true);
    Promise.all([
      listDocumentShares({ path: { id: documentId } }),
      isOwner ? searchUsers() : Promise.resolve({ data: [] as UserProfileDto[] }),
    ])
      .then(([sharesRes, usersRes]) => {
        if (sharesRes.data) setShares(sharesRes.data);
        if (usersRes.data) setSuggestions(usersRes.data);
      })
      .finally(() => setLoading(false));
  }, [open, documentId, isOwner]);

  if (!open) return null;

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await shareDocument({
        path: { id: documentId },
        body: { email: email.trim(), role },
      });
      if (res.error || !res.data) {
        setError(extractApiError(res.error, 'Could not share document'));
        return;
      }
      const savedShare = res.data;
      setShares((prev) => {
        const exists = prev.some((s) => s.userId === savedShare.userId);
        return exists
          ? prev.map((s) => (s.userId === savedShare.userId ? savedShare : s))
          : [...prev, savedShare];
      });
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share document');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (share: DocumentShareItemDto, newRole: 'EDITOR' | 'VIEWER') => {
    setError(null);
    const res = await shareDocument({
      path: { id: documentId },
      body: { email: share.user.email, role: newRole },
    });
    if (res.error || !res.data) {
      setError(extractApiError(res.error, 'Could not update role'));
      return;
    }
    setShares((prev) => prev.map((s) => (s.userId === share.userId ? res.data! : s)));
  };

  const handleRevoke = async (targetUserId: string) => {
    setError(null);
    const res = await revokeDocumentShare({
      path: { id: documentId, userId: targetUserId },
    });
    if (res.error) {
      setError(extractApiError(res.error, 'Could not revoke access'));
      return;
    }
    setShares((prev) => prev.filter((s) => s.userId !== targetUserId));
  };

  const availableSuggestions = suggestions.filter(
    (u) => !shares.some((s) => s.userId === u.id),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-900">Share "{documentTitle}"</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isOwner && (
          <form onSubmit={handleShare} className="mt-4 space-y-3">
            <div className="flex gap-2">
              <input
                type="email"
                required
                list="share-user-suggestions"
                placeholder="Enter teammate email (e.g. bob@ajaia.dev)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <datalist id="share-user-suggestions">
                {availableSuggestions.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.name}
                  </option>
                ))}
              </datalist>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'EDITOR' | 'VIEWER')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                Share
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            People with access
          </h3>
          {loading ? (
            <p className="mt-3 text-sm text-slate-500">Loading collaborators...</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              <li className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">{owner.name}</p>
                  <p className="text-xs text-slate-500">{owner.email}</p>
                </div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                  Owner
                </span>
              </li>

              {shares.map((share) => (
                <li key={share.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{share.user.name}</p>
                    <p className="text-xs text-slate-500">{share.user.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isOwner ? (
                      <>
                        <select
                          value={share.role}
                          onChange={(e) =>
                            handleRoleChange(share, e.target.value as 'EDITOR' | 'VIEWER')
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                        >
                          <option value="EDITOR">Editor</option>
                          <option value="VIEWER">Viewer</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRevoke(share.userId)}
                          title="Revoke access"
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {share.role === 'EDITOR' ? 'Editor' : 'Viewer'}
                      </span>
                    )}
                  </div>
                </li>
              ))}

              {shares.length === 0 && (
                <li className="py-3 text-sm text-slate-500">
                  Not shared with anyone else yet.
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

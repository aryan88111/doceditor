import { useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import { importDocument } from '../api/generated/sdk.gen';
import { extractApiError } from '../lib/api-client';

interface FileImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (docId: string) => void;
}

const ALLOWED_EXTS = ['.txt', '.md', '.docx'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function FileImportModal({ open, onClose, onImported }: FileImportModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  if (!open) return null;

  const validateFile = (file: File): string | null => {
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTS.includes(ext)) {
      return `Unsupported file type "${ext}". Please choose a .txt, .md, or .docx file.`;
    }
    if (file.size === 0) {
      return 'The selected file is empty.';
    }
    if (file.size > MAX_SIZE_BYTES) {
      return 'File exceeds the 5 MB size limit.';
    }
    return null;
  };

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError(null);

    try {
      const res = await importDocument({
        body: { file: selectedFile },
      });
      if (res.error || !res.data) {
        setError(extractApiError(res.error, 'Failed to import file'));
        return;
      }
      setSelectedFile(null);
      onImported(res.data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Import File as Document</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-sm text-slate-500">
          Supported formats: <span className="font-medium text-slate-700">.txt, .md, .docx</span>{' '}
          (max 5 MB). Headings, lists, and text formatting will be converted into an editable
          document.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFilePick(e.dataTransfer.files[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
            dragOver
              ? 'border-indigo-500 bg-indigo-50'
              : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
          }`}
        >
          <FileUp className="h-8 w-8 text-indigo-600" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            {selectedFile ? selectedFile.name : 'Click to browse or drag & drop a file'}
          </p>
          {selectedFile && (
            <p className="mt-1 text-xs text-slate-500">
              {(selectedFile.size / 1024).toFixed(1)} KB
            </p>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.md,.docx"
            className="hidden"
            onChange={(e) => handleFilePick(e.target.files?.[0])}
          />
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedFile || uploading}
            onClick={handleUpload}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? 'Importing...' : 'Import & Open'}
          </button>
        </div>
      </div>
    </div>
  );
}

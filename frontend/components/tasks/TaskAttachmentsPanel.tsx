'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Paperclip,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  File,
  Download,
  ExternalLink,
  Eye,
  Trash2,
  Upload,
  AlertCircle,
  Pencil,
  CheckCircle2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { Button } from '../ui/button';
import { ExcelSheetModal } from './ExcelSheetModal';

export interface TaskAttachmentItem {
  _id?: string;
  name: string;
  url: string;
  mimeType?: string;
  fileType?: 'pdf' | 'excel' | 'image' | 'other';
  size?: number;
  uploadedAt?: string;
  uploadedBy?: {
    firstName?: string;
    lastName?: string;
  };
}

interface TaskAttachmentsPanelProps {
  taskId?: string;
  taskKey?: string;
  attachments: TaskAttachmentItem[];
  stages?: any[];
  users?: any[];
  defaultRecipientId?: string;
  canManage?: boolean;
  canUpload?: boolean;
  compact?: boolean;
  onDraftAdd?: (item: TaskAttachmentItem) => void;
  onDraftRemove?: (index: number) => void;
  onTaskUpdated?: (updatedTask: any) => void;
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per clearance document

function detectFileType(name: string, mime?: string): 'pdf' | 'excel' | 'image' | 'other' {
  const lowerName = (name || '').toLowerCase();
  const lowerMime = (mime || '').toLowerCase();
  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) return 'pdf';
  if (
    lowerMime.includes('spreadsheet') ||
    lowerMime.includes('excel') ||
    lowerMime.includes('csv') ||
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv')
  ) {
    return 'excel';
  }
  if (lowerMime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName)) {
    return 'image';
  }
  return 'other';
}

function formatBytes(bytes = 0): string {
  if (!bytes || bytes <= 0) return 'Reference file';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function dataUrlToBlobUrl(dataUrl: string, fallbackMime = 'application/octet-stream'): { url: string; revoke: boolean } {
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    return { url: dataUrl, revoke: false };
  }
  const [header, b64] = dataUrl.split(',');
  if (!b64) return { url: dataUrl, revoke: false };
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch?.[1] || fallbackMime;
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  return { url: URL.createObjectURL(blob), revoke: true };
}

export const TaskAttachmentsPanel: React.FC<TaskAttachmentsPanelProps> = ({
  taskId,
  taskKey,
  attachments = [],
  stages = [],
  users = [],
  defaultRecipientId,
  canManage = false,
  canUpload = false,
  compact = false,
  onDraftAdd,
  onDraftRemove,
  onTaskUpdated,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingExcel, setEditingExcel] = useState<TaskAttachmentItem | null>(null);
  const [previewItem, setPreviewItem] = useState<{ item: TaskAttachmentItem; type: 'pdf' | 'image'; viewUrl: string; revoke: boolean } | null>(null);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const allowUpload = canManage || canUpload;

  useEffect(() => {
    return () => {
      if (previewItem?.revoke && previewItem.viewUrl) {
        URL.revokeObjectURL(previewItem.viewUrl);
      }
    };
  }, [previewItem]);

  const openPreview = (att: TaskAttachmentItem, resolvedType: 'pdf' | 'image') => {
    if (!att.url) {
      setError('File content is still loading or unavailable. Refresh the task page and try again.');
      return;
    }
    const { url: viewUrl, revoke } = dataUrlToBlobUrl(
      att.url,
      resolvedType === 'pdf' ? 'application/pdf' : att.mimeType || 'image/png'
    );
    setPreviewItem({ item: att, type: resolvedType, viewUrl, revoke });
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setError(null);
    setIsUploading(true);
    try {
      for (const file of files) {
        if (file.size > MAX_BYTES) {
          setError(
            `"${file.name}" (${formatBytes(file.size)}) exceeds the 10 MB per-file upload limit.`
          );
          continue;
        }
        const dataUrl = await readFileAsDataUrl(file);
        const payload: TaskAttachmentItem = {
          name: file.name,
          url: dataUrl,
          mimeType: file.type || undefined,
          fileType: detectFileType(file.name, file.type),
          size: file.size,
        };

        if (taskId) {
          const res: any = await api.post(`/tasks/${taskId}/attachments`, payload);
          if (res.success && res.data && onTaskUpdated) {
            onTaskUpdated(res.data);
          }
        } else if (onDraftAdd) {
          onDraftAdd(payload);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Could not attach reference document');
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async (item: TaskAttachmentItem, index: number) => {
    setError(null);
    if (taskId && item._id) {
      try {
        setIsUploading(true);
        const res: any = await api.delete(`/tasks/${taskId}/attachments/${item._id}`);
        if (res.success && res.data && onTaskUpdated) {
          onTaskUpdated(res.data);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to remove attachment');
      } finally {
        setIsUploading(false);
      }
    } else if (onDraftRemove) {
      onDraftRemove(index);
    }
  };

  const renderBadgeIcon = (type?: string) => {
    switch (type) {
      case 'pdf':
        return <FileText className="h-4 w-4 text-red-600 shrink-0" />;
      case 'excel':
        return <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />;
      case 'image':
        return <ImageIcon className="h-4 w-4 text-blue-600 shrink-0" />;
      default:
        return <File className="h-4 w-4 text-slate-500 shrink-0" />;
    }
  };

  const getTypePill = (type?: string) => {
    switch (type) {
      case 'pdf':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'excel':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'image':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className={`rounded-xl border border-slate-200 bg-white ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-[#2563EB]" />
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#172033]">
              Task Clearance Documents &amp; Reference Files ({attachments.length})
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Attach PDF specs, Excel sheets (.xlsx/.xls/.csv), or reference photos so assignees have full task clarity.{' '}
              <span className="font-semibold text-[#172033]">Max 10 MB per file</span> (up to 12 files).
            </p>
          </div>
        </div>

        {allowUpload && (
          <div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.xlsx,.xls,.csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,image/*"
              onChange={handleFilesSelected}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isUploading}
              onClick={() => inputRef.current?.click()}
              className="text-xs gap-1.5 border-blue-200 text-[#2563EB] hover:bg-blue-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {isUploading ? 'Uploading...' : canManage ? 'Attach PDF / Excel / Photo' : 'Upload Completed Work (PDF / Excel / Photo)'}
            </Button>
          </div>
        )}
      </div>

      {submitBanner && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {submitBanner}
          </span>
          <button type="button" onClick={() => setSubmitBanner(null)} className="text-[11px] font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {attachments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-center text-[11px] text-slate-500">
          No clearance PDF, Excel sheet, or photo attached to this task yet. (Allowed: PDF, Excel, CSV, Images &bull; Max 10 MB per file)
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {attachments.map((att, idx) => {
            const resolvedType = att.fileType || detectFileType(att.name, att.mimeType);
            return (
              <div
                key={att._id || `${att.name}_${idx}`}
                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] p-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {resolvedType === 'image' ? (
                    <button
                      type="button"
                      onClick={() => openPreview(att, 'image')}
                      className="block h-11 w-11 rounded border border-slate-200 overflow-hidden bg-white shrink-0 cursor-pointer hover:ring-2 hover:ring-[#2563EB]/40"
                      title={`Preview ${att.name}`}
                    >
                      <img src={att.url} alt={att.name} className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <div className="h-10 w-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0">
                      {renderBadgeIcon(resolvedType)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate" title={att.name}>
                      {att.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${getTypePill(resolvedType)}`}>
                        {resolvedType}
                      </span>
                      <span className="text-[10px] text-slate-500">{formatBytes(att.size)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-200/70">
                  {resolvedType === 'excel' && taskId && (
                    <button
                      type="button"
                      onClick={() => setEditingExcel(att)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      Open &amp; Edit Sheet
                    </button>
                  )}
                  {resolvedType === 'pdf' || resolvedType === 'image' ? (
                    <button
                      type="button"
                      onClick={() => openPreview(att, resolvedType)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      View
                    </button>
                  ) : null}
                  <a
                    href={att.url}
                    download={att.name}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 bg-white text-[11px] font-medium text-[#2563EB] hover:bg-blue-50"
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </a>
                  {canManage && (
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => handleRemove(att, idx)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded"
                      title="Remove attachment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ExcelSheetModal
        isOpen={Boolean(editingExcel)}
        attachment={editingExcel}
        onClose={() => setEditingExcel(null)}
        taskId={taskId}
        taskKey={taskKey}
        stages={stages}
        users={users}
        defaultRecipientId={defaultRecipientId}
        onTaskUpdated={(updated, meta) => {
          onTaskUpdated?.(updated);
          const parts = ['Updated Excel sheet saved to task'];
          if (meta?.completedStageTitle) {
            parts.push(`marked "${meta.completedStageTitle}" Done ✓`);
          } else if (meta?.submittedStageTitle) {
            parts.push(`submitted "${meta.submittedStageTitle}" for acceptance`);
          }
          if (meta?.chatDeliveredTo) parts.push('sent back via Team Chat');
          setSubmitBanner(`${parts.join(' • ')}.`);
        }}
      />

      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {previewItem.type === 'pdf' ? (
                  <FileText className="h-4 w-4 text-red-600 shrink-0" />
                ) : (
                  <ImageIcon className="h-4 w-4 text-blue-600 shrink-0" />
                )}
                <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                  {previewItem.item.name}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewItem.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open in Tab
                </a>
                <a
                  href={previewItem.item.url}
                  download={previewItem.item.name}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
                >
                  <Download className="h-3 w-3" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {previewItem.type === 'image' ? (
                <img
                  src={previewItem.viewUrl}
                  alt={previewItem.item.name}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-sm bg-white"
                />
              ) : (
                <iframe
                  src={previewItem.viewUrl}
                  title={previewItem.item.name}
                  className="w-full h-[74vh] rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

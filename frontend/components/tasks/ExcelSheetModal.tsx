'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Plus,
  Download,
  Send,
  CheckCircle2,
  Loader2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { api } from '../../services/api';
import { Button } from '../ui/button';
import { useAuthStore } from '../../store/useAuthStore';

export interface EditableExcelAttachment {
  _id?: string;
  name: string;
  url: string;
  mimeType?: string;
  size?: number;
}

interface ExcelSheetModalProps {
  isOpen: boolean;
  attachment: EditableExcelAttachment | null;
  onClose: () => void;
  // Task mode props
  taskId?: string;
  taskKey?: string;
  stages?: any[];
  users?: any[];
  defaultRecipientId?: string;
  onTaskUpdated?: (updatedTask: any, meta?: any) => void;
  // Chat mode props
  chatPeerName?: string;
  onChatSubmit?: (editedFile: {
    name: string;
    url: string;
    mimeType: string;
    fileType: 'excel';
    size: number;
    note: string;
  }) => Promise<void>;
}

function buildUpdatedFilename(original: string, firstName?: string): string {
  const clean = (original || 'sheet.xlsx').replace(/\.(xlsx|xls|csv)$/i, '');
  const who = firstName ? `_${firstName.replace(/[^a-zA-Z0-9]/g, '')}` : '';
  return `${clean}_Updated${who}.xlsx`;
}

function decodeBase64ToUint8Array(dataUrl: string): Uint8Array {
  const base64Part = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64Part);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const ExcelSheetModal: React.FC<ExcelSheetModalProps> = ({
  isOpen,
  attachment,
  onClose,
  taskId,
  taskKey,
  stages = [],
  users = [],
  defaultRecipientId,
  onTaskUpdated,
  chatPeerName,
  onChatSubmit,
}) => {
  const { user } = useAuthStore();
  const myId = user?._id || '';
  const canFinalizeApproval = ['admin', 'manager'].includes(user?.role || '');

  const [isLoading, setIsLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [sheetsData, setSheetsData] = useState<Record<string, string[][]>>({});
  const [hasEdits, setHasEdits] = useState(false);

  const [outputFileName, setOutputFileName] = useState('');
  const [markStageDone, setMarkStageDone] = useState(true);
  const [selectedStageId, setSelectedStageId] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [sendToChat, setSendToChat] = useState(true);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isApprovalStage = (stage: any, all: any[]) => {
    const ordered = [...all].sort((a, b) => (a.order || 0) - (b.order || 0));
    const titleMatch = /review|sign-off|approval/i.test(stage?.title || '');
    const isFinalMulti =
      ordered.length >= 2 &&
      ((stage?._id && ordered[ordered.length - 1]?._id === stage._id) ||
        ordered[ordered.length - 1]?.order === stage?.order);
    return titleMatch || isFinalMulti;
  };

  const eligiblePendingStages = useMemo(() => {
    const ordered = [...stages].sort((a, b) => (a.order || 0) - (b.order || 0));
    const firstActiveIdx = ordered.findIndex((s) => s.status !== 'completed');
    if (firstActiveIdx === -1) return [];
    const activeStage = ordered[firstActiveIdx];
    if (isApprovalStage(activeStage, ordered) && !canFinalizeApproval) return [];
    if (user?.role === 'employee') {
      const ownerId = activeStage?.assignee?._id || activeStage?.assignee || '';
      if (ownerId && String(ownerId) !== String(myId)) return [];
    }
    return [activeStage];
  }, [stages, canFinalizeApproval, user?.role, myId]);

  const sortedRecipients = useMemo(() => {
    const others = users.filter((u) => u._id !== myId);
    const rank = (role: string) => (role === 'lead' ? 0 : role === 'manager' ? 1 : role === 'admin' ? 2 : 3);
    return [...others].sort((a, b) => {
      if (defaultRecipientId && a._id === defaultRecipientId) return -1;
      if (defaultRecipientId && b._id === defaultRecipientId) return 1;
      return rank(a.role) - rank(b.role);
    });
  }, [users, myId, defaultRecipientId]);

  useEffect(() => {
    if (!isOpen || !attachment) return;
    setOutputFileName(buildUpdatedFilename(attachment.name, user?.firstName));
    setNote('');
    setSubmitError(null);
    setHasEdits(false);
    setMarkStageDone(eligiblePendingStages.length > 0);
    setSelectedStageId(
      eligiblePendingStages[0]?._id || (eligiblePendingStages[0] ? String(eligiblePendingStages[0].order) : '')
    );
    setRecipientId(defaultRecipientId || sortedRecipients[0]?._id || '');

    let cancelled = false;
    const loadWorkbook = async () => {
      setIsLoading(true);
      setParseError(null);
      try {
        const XLSX = await import('xlsx');
        let rawBytes: Uint8Array;
        if (attachment.url.startsWith('data:')) {
          rawBytes = decodeBase64ToUint8Array(attachment.url);
        } else {
          const resp = await fetch(attachment.url);
          if (!resp.ok) throw new Error('Could not fetch spreadsheet content');
          rawBytes = new Uint8Array(await resp.arrayBuffer());
        }

        const wb = XLSX.read(rawBytes, { type: 'array' });
        const names = wb.SheetNames || [];
        if (names.length === 0) {
          throw new Error('This workbook has no readable sheets.');
        }

        const parsed: Record<string, string[][]> = {};
        for (const name of names) {
          const ws = wb.Sheets[name];
          const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
          const maxCols = Math.max(4, ...aoa.map((r) => (Array.isArray(r) ? r.length : 0)));
          const normalizedRows = aoa.map((r) => {
            const row = Array.isArray(r) ? r.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : [];
            while (row.length < maxCols) row.push('');
            return row;
          });
          if (normalizedRows.length === 0) {
            normalizedRows.push(new Array(maxCols).fill(''));
          }
          parsed[name] = normalizedRows;
        }

        if (!cancelled) {
          setSheetNames(names);
          setActiveSheet(names[0]);
          setSheetsData(parsed);
        }
      } catch (err: any) {
        if (!cancelled) {
          setParseError(err?.message || 'Unable to parse spreadsheet');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadWorkbook();
    return () => {
      cancelled = true;
    };
  }, [isOpen, attachment]);

  if (!isOpen || !attachment) return null;

  const currentRows = sheetsData[activeSheet] || [];

  const handleCellChange = (rIdx: number, cIdx: number, val: string) => {
    setHasEdits(true);
    setSheetsData((prev) => {
      const sheetCopy = (prev[activeSheet] || []).map((row) => [...row]);
      if (!sheetCopy[rIdx]) sheetCopy[rIdx] = [];
      sheetCopy[rIdx][cIdx] = val;
      return { ...prev, [activeSheet]: sheetCopy };
    });
  };

  const handleAddRow = () => {
    setHasEdits(true);
    setSheetsData((prev) => {
      const existing = prev[activeSheet] || [['']];
      const cols = existing[0]?.length || 4;
      return {
        ...prev,
        [activeSheet]: [...existing, new Array(cols).fill('')],
      };
    });
  };

  const handleAddColumn = () => {
    setHasEdits(true);
    setSheetsData((prev) => {
      const existing = prev[activeSheet] || [['']];
      return {
        ...prev,
        [activeSheet]: existing.map((row) => [...row, '']),
      };
    });
  };

  const buildEditedWorkbookDataUrl = async () => {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    for (const sName of sheetNames) {
      const rows = sheetsData[sName] || [[]];
      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, sName);
    }
    const base64: string = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const dataUrl = `data:${mime};base64,${base64}`;
    const approxBytes = Math.ceil((base64.length * 3) / 4);
    const finalName = outputFileName.trim().endsWith('.xlsx')
      ? outputFileName.trim()
      : `${outputFileName.trim() || 'updated_sheet'}.xlsx`;
    return { name: finalName, url: dataUrl, mimeType: mime, size: approxBytes };
  };

  const handleDownloadUpdated = async () => {
    const compiled = await buildEditedWorkbookDataUrl();
    const link = document.createElement('a');
    link.href = compiled.url;
    link.download = compiled.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const compiled = await buildEditedWorkbookDataUrl();
      if (compiled.size > 10 * 1024 * 1024) {
        setSubmitError('Updated workbook exceeds the 10 MB limit.');
        setIsSubmitting(false);
        return;
      }

      if (onChatSubmit) {
        await onChatSubmit({
          name: compiled.name,
          url: compiled.url,
          mimeType: compiled.mimeType,
          fileType: 'excel',
          size: compiled.size,
          note: note.trim(),
        });
        onClose();
        return;
      }

      if (taskId) {
        const res: any = await api.post(
          `/tasks/${taskId}/submit-work`,
          {
            attachment: {
              name: compiled.name,
              url: compiled.url,
              mimeType: compiled.mimeType,
              fileType: 'excel',
              size: compiled.size,
            },
            stageId: markStageDone && selectedStageId ? selectedStageId : undefined,
            markStageDone: Boolean(markStageDone && selectedStageId),
            recipientId: recipientId || undefined,
            sendToChat,
            note: note.trim(),
          },
          { timeoutMs: 45000 }
        );

        if (res?.success && res.data) {
          onTaskUpdated?.(res.data, res.meta);
          window.dispatchEvent(new Event('worksphere:refresh'));
          window.dispatchEvent(new Event('worksphere:chat-unread'));
          onClose();
        } else {
          setSubmitError(res?.message || 'Could not submit updated sheet.');
        }
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to save and submit workbook.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5">
      <div className="w-full max-w-6xl h-[90vh] flex flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#172033] truncate">
                  {attachment.name}
                </h3>
                {taskKey && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                    {taskKey}
                  </span>
                )}
                {hasEdits && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                    Edited
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#64748B]">
                Edit spreadsheet cells below, then download or submit directly back to your Team Lead / Manager.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={handleAddRow} className="h-7 text-xs gap-1">
              <Plus className="h-3 w-3" />
              Row
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleAddColumn} className="h-7 text-xs gap-1">
              <Plus className="h-3 w-3" />
              Col
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleDownloadUpdated} className="h-7 text-xs gap-1">
              <Download className="h-3 w-3" />
              Download .xlsx
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#64748B] hover:text-[#172033] hover:bg-slate-200/60 cursor-pointer"
              aria-label="Close Excel editor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sheet Tabs */}
        {sheetNames.length > 0 && (
          <div className="px-4 py-1.5 border-b border-[#E2E8F0] bg-white flex items-center gap-1 overflow-x-auto">
            {sheetNames.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setActiveSheet(name)}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeSheet === name
                    ? 'bg-[#17243A] text-white'
                    : 'bg-[#F1F5F9] text-[#64748B] hover:text-[#172033]'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {/* Spreadsheet Grid */}
        <div className="flex-1 overflow-auto bg-[#F8FAFC] p-3">
          {isLoading ? (
            <div className="h-full flex items-center justify-center text-xs text-[#64748B] gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
              Loading spreadsheet workbook...
            </div>
          ) : parseError ? (
            <div className="max-w-md mx-auto mt-10 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Could not open sheet in grid editor</p>
                <p className="mt-1">{parseError}</p>
              </div>
            </div>
          ) : (
            <div className="inline-block min-w-full rounded-lg border border-[#CBD5E1] bg-white overflow-hidden">
              <table className="border-collapse w-full text-xs">
                <thead>
                  <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-semibold text-[#64748B]">
                    <th className="w-10 px-2 py-1.5 border-r border-[#CBD5E1] text-center">#</th>
                    {(currentRows[0] || []).map((_, cIdx) => (
                      <th
                        key={cIdx}
                        className="min-w-[130px] px-2 py-1.5 border-r border-[#CBD5E1] text-left font-mono"
                      >
                        {String.fromCharCode(65 + (cIdx % 26))}
                        {cIdx >= 26 ? Math.floor(cIdx / 26) : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {currentRows.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx === 0 ? 'bg-blue-50/40 font-semibold' : 'hover:bg-slate-50/70'}>
                      <td className="px-2 py-1 border-r border-b border-[#E2E8F0] bg-[#F8FAFC] text-center text-[10px] text-[#94A3B8] select-none">
                        {rIdx + 1}
                      </td>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border-r border-b border-[#E2E8F0] p-0">
                          <input
                            type="text"
                            value={cell}
                            onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                            className={`w-full px-2 py-1.5 bg-transparent text-xs text-[#172033] focus:outline-none focus:bg-blue-50/70 focus:ring-1 focus:ring-inset focus:ring-[#2563EB] ${
                              rIdx === 0 ? 'font-semibold' : ''
                            }`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Submission Footer */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] bg-white space-y-2.5">
          {submitError && (
            <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {taskId ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-3">
                <label className="text-[10px] font-semibold text-[#64748B] block mb-1">
                  Updated File Name
                </label>
                <input
                  type="text"
                  value={outputFileName}
                  onChange={(e) => setOutputFileName(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#64748B] mb-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markStageDone}
                    disabled={eligiblePendingStages.length === 0}
                    onChange={(e) => setMarkStageDone(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  {user?.role === 'employee'
                    ? 'Submit Stage for Lead/Manager Acceptance'
                    : user?.role === 'lead'
                    ? 'Submit Stage for Manager Approval'
                    : 'Mark Stage as Done ✓'}
                </label>
                <select
                  value={selectedStageId}
                  disabled={!markStageDone || eligiblePendingStages.length === 0}
                  onChange={(e) => setSelectedStageId(e.target.value)}
                  className="w-full h-8 px-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033] disabled:opacity-50"
                >
                  {eligiblePendingStages.length === 0 ? (
                    <option value="">Execution stages complete (Pending Manager Sign-Off)</option>
                  ) : (
                    eligiblePendingStages.map((s) => (
                      <option key={s._id || s.order} value={s._id || String(s.order)}>
                        Stage {s.order}: {s.title}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#64748B] mb-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendToChat}
                    onChange={(e) => setSendToChat(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <MessageSquare className="h-3 w-3 text-[#2563EB]" />
                  Send Back to Manager / Lead
                </label>
                <select
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="w-full h-8 px-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033]"
                >
                  <option value="">Task Lead / Reporting Manager (Auto)</option>
                  {sortedRecipients.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.firstName} {u.lastName} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Update note..."
                  className="flex-1 h-8 px-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033]"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting || isLoading || Boolean(parseError)}
                  onClick={handleSubmit}
                  className="h-8 text-xs gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white shrink-0"
                >
                  {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {markStageDone && selectedStageId
                    ? user?.role === 'employee'
                      ? 'Submit & Request Review'
                      : user?.role === 'lead'
                      ? 'Submit to Manager'
                      : 'Submit & Done ✓'
                    : 'Submit Sheet'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={outputFileName}
                onChange={(e) => setOutputFileName(e.target.value)}
                placeholder="Updated sheet filename"
                className="w-56 h-8 px-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033]"
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={`Optional message for ${chatPeerName || 'recipient'}...`}
                className="flex-1 min-w-[180px] h-8 px-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033]"
              />
              <Button
                type="button"
                size="sm"
                disabled={isSubmitting || isLoading || Boolean(parseError)}
                onClick={handleSubmit}
                className="h-8 text-xs gap-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white shrink-0"
              >
                {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Send Back in Chat
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

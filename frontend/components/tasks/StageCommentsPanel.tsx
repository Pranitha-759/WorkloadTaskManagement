'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  ImagePlus,
  MessageSquare,
  Send,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '../../services/api';
import { StageComment } from '../../types';
import { compressImageFileToDataUrl } from '../../utils/imageUpload';
import { UserAvatar } from '../ui/UserAvatar';

interface StageCommentsPanelProps {
  taskId: string;
  stage: any;
  onTaskUpdated: (updatedTask: any) => void;
  defaultOpen?: boolean;
}

const REASON_META: Record<
  'update' | 'delay' | 'blocker',
  { label: string; badgeClass: string; borderClass: string }
> = {
  update: {
    label: 'Progress Update',
    badgeClass: 'bg-blue-50 text-[#2563EB] border-blue-200',
    borderClass: 'border-slate-200',
  },
  delay: {
    label: 'Delay Reason',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    borderClass: 'border-amber-200',
  },
  blocker: {
    label: 'Blocker / Difficulty',
    badgeClass: 'bg-red-50 text-[#DC2626] border-red-200',
    borderClass: 'border-red-200',
  },
};

export const StageCommentsPanel: React.FC<StageCommentsPanelProps> = ({
  taskId,
  stage,
  onTaskUpdated,
  defaultOpen = false,
}) => {
  const comments: StageComment[] = Array.isArray(stage?.comments) ? stage.comments : [];
  const hasBlockersOrDelays = comments.some(
    (c) => c.reasonType === 'blocker' || c.reasonType === 'delay'
  );

  const [isOpen, setIsOpen] = useState(defaultOpen || comments.length > 0);
  const [text, setText] = useState('');
  const [reasonType, setReasonType] = useState<'update' | 'delay' | 'blocker'>(
    stage?.status === 'pending' ? 'delay' : 'update'
  );
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stageKey = stage?._id || String(stage?.order);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setImagePreview(dataUrl);
    } catch (err: any) {
      setError(err?.message || 'Unable to process selected image.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !imagePreview) {
      setError('Write a comment or attach an image explaining the status or difficulty.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res: any = await api.post(`/tasks/${taskId}/stages/${stageKey}/comments`, {
        text: text.trim(),
        reasonType,
        ...(imagePreview ? { imageUrl: imagePreview } : {}),
      });
      if (res.success && res.data) {
        setText('');
        setImagePreview(null);
        setIsOpen(true);
        onTaskUpdated(res.data);
      } else {
        setError(res.message || 'Could not post stage comment');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to save stage comment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mt-2.5 border-t border-slate-100 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
            hasBlockersOrDelays
              ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'
              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
          }`}
        >
          {hasBlockersOrDelays ? (
            <AlertTriangle className="h-3 w-3 text-amber-600" />
          ) : (
            <MessageSquare className="h-3 w-3 text-[#2563EB]" />
          )}
          <span>
            Stage Comments &amp; Proof ({comments.length})
          </span>
          {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        {!isOpen && stage?.status === 'pending' && comments.length === 0 && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="text-[11px] text-[#2563EB] hover:underline font-medium cursor-pointer"
          >
            + Add delay / difficulty note or image
          </button>
        )}
      </div>

      {isOpen && (
        <div className="mt-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 space-y-3">
          {/* Existing Comments List */}
          {comments.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {comments.map((comment, idx) => {
                const meta = REASON_META[comment.reasonType || 'update'] || REASON_META.update;
                const authorName = comment.userId?.firstName
                  ? `${comment.userId.firstName} ${comment.userId.lastName || ''}`.trim()
                  : 'Team Member';
                return (
                  <div
                    key={comment._id || idx}
                    className={`rounded-md bg-white border ${meta.borderClass} p-2.5 text-xs space-y-1.5`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar src={comment.userId?.avatar} name={authorName} size="xs" />
                        <span className="font-semibold text-[#172033] truncate">{authorName}</span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 inline-flex items-center gap-1 shrink-0">
                        <Clock className="h-2.5 w-2.5" />
                        {new Date(comment.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {comment.text && (
                      <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {comment.text}
                      </p>
                    )}

                    {comment.imageUrl && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setLightboxImage(comment.imageUrl!)}
                          className="group relative inline-block overflow-hidden rounded-md border border-slate-200 bg-slate-100 cursor-pointer"
                          title="Click to inspect full image"
                        >
                          <img
                            src={comment.imageUrl}
                            alt={`Stage ${stage.title} attachment`}
                            className="max-h-36 w-auto object-contain transition-transform group-hover:scale-[1.02]"
                          />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              No comments on this stage yet. Post text or attach a screenshot explaining delays,
              incomplete items, or technical difficulties.
            </p>
          )}

          {/* Add Comment + Image Form */}
          <form onSubmit={handleSubmit} className="space-y-2 border-t border-slate-200 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['update', 'delay', 'blocker'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setReasonType(type)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                    reasonType === type
                      ? REASON_META[type].badgeClass
                      : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
                  }`}
                >
                  {REASON_META[type].label}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Note for "${stage.title}" (e.g. why work is pending, delayed, or difficulty faced)...`}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
            />

            {imagePreview && (
              <div className="relative inline-flex items-start gap-2 rounded-md border border-slate-200 bg-white p-1.5">
                <img
                  src={imagePreview}
                  alt="Preview attachment"
                  className="max-h-24 rounded object-contain"
                />
                <button
                  type="button"
                  onClick={() => setImagePreview(null)}
                  className="rounded-full bg-slate-800 text-white p-0.5 hover:bg-red-600 cursor-pointer"
                  aria-label="Remove attached image"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {error && <p className="text-[11px] text-[#DC2626] font-medium">{error}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImagePick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>{imagePreview ? 'Change Image' : 'Attach Image'}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || (!text.trim() && !imagePreview)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#17243A] hover:bg-[#1E293B] disabled:opacity-50 px-3 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="h-3 w-3" />
                <span>{isSubmitting ? 'Posting...' : 'Post Stage Note'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Simple Lightbox Preview */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl max-h-[85vh] rounded-lg bg-white p-2 shadow-xl"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -right-3 rounded-full bg-slate-900 text-white p-1.5 hover:bg-red-600 cursor-pointer"
              aria-label="Close image preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxImage}
              alt="Stage comment full attachment"
              className="max-h-[80vh] w-auto rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

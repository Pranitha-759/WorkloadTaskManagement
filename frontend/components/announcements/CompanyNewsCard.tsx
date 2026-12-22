'use client';

import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Card } from '../ui/card';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Megaphone, Plus, Send, X, Calendar } from 'lucide-react';

export interface AnnouncementEntry {
  _id: string;
  title: string;
  message: string;
  category?: string;
  authorName?: string;
  authorRole?: string;
  scope?: 'company' | 'team' | string;
  createdAt: string;
  metadata?: {
    category?: string;
    postedByName?: string;
    postedByRole?: string;
  };
}

interface CompanyNewsCardProps {
  limit?: number;
  compact?: boolean;
}

export const CompanyNewsCard: React.FC<CompanyNewsCardProps> = ({ limit = 5, compact = false }) => {
  const { user } = useAuthStore();
  const [announcements, setAnnouncements] = useState<AnnouncementEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const isLead = user?.role === 'lead';
  const [category, setCategory] = useState(isLead ? 'Team Update' : 'Company News');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canPublish =
    user?.role === 'admin' ||
    user?.role === 'manager' ||
    user?.role === 'lead' ||
    user?.role === 'visitor';

  const fetchAnnouncements = async (force = false) => {
    try {
      const res: any = await api.get(
        `/notifications/announcements?limit=${limit}`,
        force ? { noCache: true } : { ttlMs: 60000, swr: true }
      );
      if (res.success) {
        setAnnouncements(res.data || []);
      }
    } catch {
      // Ignore quietly
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
    const onRefresh = () => fetchAnnouncements(true);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, [limit]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post('/notifications/announcements', {
        title: title.trim(),
        message: message.trim(),
        category,
      });
      setTitle('');
      setMessage('');
      setShowComposer(false);
      await fetchAnnouncements(true);
      window.dispatchEvent(new CustomEvent('worksphere:refresh'));
    } catch (err: any) {
      setError(err?.message || 'Unable to publish announcement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F5F7FA]/60">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-[#EFF6FF] border border-blue-200 flex items-center justify-center text-[#2563EB]">
            <Megaphone className="h-3.5 w-3.5" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold text-[#172033]">Company News &amp; Bulletins</h2>
            <p className="text-xs text-[#64748B]">Official organizational announcements and operational updates</p>
          </div>
        </div>
        {canPublish ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setError('');
              if (isLead && category === 'Company News') setCategory('Team Update');
              setShowComposer(!showComposer);
            }}
          >
            {showComposer ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showComposer ? 'Close' : isLead ? 'Post Team Announcement' : 'Post News'}
          </Button>
        ) : (
          <Badge variant="outline" className="text-[11px] font-medium text-[#64748B]">
            Company &amp; Team Bulletins
          </Badge>
        )}
      </div>

      {showComposer && canPublish && (
        <form onSubmit={handlePublish} className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
          {error && (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">{error}</div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Headline
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monthly Sprint Retrospective & Policy Update"
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
              >
                {isLead ? (
                  <>
                    <option value="Team Update">Team Update</option>
                    <option value="Sprint Notice">Sprint Notice</option>
                    <option value="Release & QA">Release &amp; QA</option>
                  </>
                ) : (
                  <>
                    <option value="Company News">Company News</option>
                    <option value="Policy Update">Policy Update</option>
                    <option value="Milestone">Milestone &amp; Release</option>
                    <option value="HR & Culture">HR &amp; Culture</option>
                  </>
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
              Details
            </label>
            <textarea
              required
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a clear message broadcast to all active employees in your workspace..."
              className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowComposer(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Publishing...' : 'Publish Announcement'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="p-5 space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-14 rounded bg-[#F5F7FA] animate-pulse" />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <div className="px-5 py-7 text-center text-xs text-[#94A3B8]">
          No company announcements published yet.
          {canPublish && ' Click "Post News" above to broadcast an organizational update.'}
        </div>
      ) : (
        <div className={`divide-y divide-[#E2E8F0] ${compact ? 'max-h-72 overflow-y-auto' : ''}`}>
          {announcements.map((item) => {
            const cat = item.category || item.metadata?.category || 'Company News';
            const author = item.authorName || item.metadata?.postedByName;
            const authorRole = item.authorRole || item.metadata?.postedByRole;
            return (
              <div key={item._id} className="px-5 py-3.5 hover:bg-[#F5F7FA]/60 transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-semibold text-[#172033]">{item.title}</span>
                    <Badge variant="accent">{cat}</Badge>
                    {item.scope === 'team' && (
                      <Badge variant="outline" className="text-[10px]">Team Scope</Badge>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
                    <Calendar className="h-3 w-3" />
                    {new Date(item.createdAt).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{item.message}</p>
                {author && (
                  <p className="text-[11px] text-[#94A3B8] mt-1.5">
                    Posted by <span className="font-medium text-[#475569]">{author}</span>
                    {authorRole ? ` (${authorRole})` : ''}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};

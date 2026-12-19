'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { io, Socket } from 'socket.io-client';
import {
  Send,
  Paperclip,
  Search,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  Download,
  X,
  ArrowLeft,
  MessageSquare,
  ShieldCheck,
  Users,
  Building2,
  Hash,
  Loader2,
  AlertCircle,
  Pencil,
} from 'lucide-react';
import { api } from '../../../services/api';
import { useAuthStore } from '../../../store/useAuthStore';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import { ExcelSheetModal, EditableExcelAttachment } from '../../../components/tasks/ExcelSheetModal';
import { cn } from '../../../utils/cn';

interface ChatContact {
  id: string;
  fullName: string;
  email: string;
  role: string;
  title: string;
  avatarUrl?: string;
  department: string;
  relationGroup: 'leadership' | 'teammate' | 'organization';
  relationBadge: string;
  unreadCount: number;
  lastMessage?: {
    text: string;
    createdAt: string;
    fromMe: boolean;
  } | null;
}

interface ChatAttachment {
  name: string;
  url: string;
  mimeType: string;
  fileType: 'pdf' | 'excel' | 'image';
  size?: number;
}

interface ChatMessageItem {
  id: string;
  senderId: string;
  recipientId: string;
  text: string;
  taskRef?: {
    taskId?: string;
    key?: string;
    title?: string;
  } | null;
  attachments: ChatAttachment[];
  isRead: boolean;
  createdAt: string;
}

interface TaskOption {
  _id: string;
  key: string;
  title: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_ATTACHMENTS = 5;

function classifyAttachment(file: File): 'pdf' | 'excel' | 'image' | null {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv' ||
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    name.endsWith('.csv')
  ) {
    return 'excel';
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)) return 'image';
  return null;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimeShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function TeamChatPage() {
  const { user } = useAuthStore();
  const myId = user?._id || '';

  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'leadership' | 'teammate'>('all');

  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const [draftText, setDraftText] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [selectedTaskKey, setSelectedTaskKey] = useState('');
  const [taskOptions, setTaskOptions] = useState<TaskOption[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [editingExcel, setEditingExcel] = useState<{ att: EditableExcelAttachment; taskKey?: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selectedContactRef = useRef<string>('');

  useEffect(() => {
    selectedContactRef.current = selectedContactId;
  }, [selectedContactId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadContacts = async (autoSelectFirst = false) => {
    try {
      const res: any = await api.get('/chat/contacts', { ttlMs: 0 });
      if (res?.success) {
        const list: ChatContact[] = res.data?.contacts || [];
        setContacts(list);
        window.dispatchEvent(new Event('worksphere:chat-unread'));

        if (autoSelectFirst && list.length > 0 && !selectedContactRef.current) {
          setSelectedContactId(list[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load chat contacts:', err);
    } finally {
      setContactsLoading(false);
    }
  };

  const loadConversation = async (peerId: string, silent = false) => {
    if (!peerId) return;
    if (!silent) setMessagesLoading(true);
    try {
      const res: any = await api.get(`/chat/messages/${peerId}`, { ttlMs: 0 });
      if (res?.success) {
        setMessages(res.data?.messages || []);
        setContacts((prev) =>
          prev.map((c) => (c.id === peerId ? { ...c, unreadCount: 0 } : c))
        );
        window.dispatchEvent(new Event('worksphere:chat-unread'));
        setTimeout(scrollToBottom, 40);
      }
    } catch (err) {
      console.error('Failed to load messages:', err);
    } finally {
      if (!silent) setMessagesLoading(false);
    }
  };

  useEffect(() => {
    loadContacts(true);
    api
      .get('/tasks?limit=40', { ttlMs: 30000 })
      .then((res: any) => {
        if (res?.success && Array.isArray(res.data)) {
          setTaskOptions(
            res.data.slice(0, 40).map((t: any) => ({
              _id: t._id,
              key: t.key,
              title: t.title,
            }))
          );
        }
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (selectedContactId) {
      loadConversation(selectedContactId);
    }
  }, [selectedContactId]);

  // Real-time Socket.IO subscription + light polling fallback
  useEffect(() => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token')
        : null;

    if (!token) return;

    const configured = process.env.NEXT_PUBLIC_API_URL || '';
    const socketUrl =
      configured && !configured.includes('localhost:5000')
        ? configured.replace(/\/api\/v1\/?$/, '')
        : undefined; // Uses same-origin /socket.io rewrite in local Next dev

    const socket: Socket = io(socketUrl || '', {
      auth: { token },
      transports: ['polling', 'websocket'],
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('chat:message', (incoming: ChatMessageItem) => {
      const activePeer = selectedContactRef.current;
      const involvesActivePeer =
        activePeer &&
        ((incoming.senderId === activePeer && incoming.recipientId === myId) ||
          (incoming.senderId === myId && incoming.recipientId === activePeer));

      if (involvesActivePeer) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming];
        });
        setTimeout(scrollToBottom, 50);

        if (incoming.senderId === activePeer) {
          // Clear unread on backend gently
          api.get(`/chat/messages/${activePeer}`, { ttlMs: 0 }).catch(() => null);
        }
      }

      loadContacts(false);
    });

    const fallbackPoll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadContacts(false);
      if (selectedContactRef.current) {
        loadConversation(selectedContactRef.current, true);
      }
    }, 20000);

    return () => {
      clearInterval(fallbackPoll);
      socket.disconnect();
    };
  }, [myId]);

  const activeContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  );

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (groupFilter !== 'all' && c.relationGroup !== groupFilter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.relationBadge.toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery, groupFilter]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      setUploadError(`Maximum ${MAX_ATTACHMENTS} files per message.`);
      return;
    }

    const nextAttachments: ChatAttachment[] = [];
    for (const file of files) {
      const fileType = classifyAttachment(file);
      if (!fileType) {
        setUploadError(`"${file.name}" is unsupported. Attach PDF, Excel (.xlsx/.csv), or Image files.`);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 10 MB per-file upload limit.`);
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      nextAttachments.push({
        name: file.name,
        url: dataUrl,
        mimeType: file.type || 'application/octet-stream',
        fileType,
        size: file.size,
      });
    }

    setAttachments((prev) => [...prev, ...nextAttachments]);
  };

  const handleSend = async (overrideText?: string) => {
    if (!selectedContactId || isSending) return;
    const textToSend = (overrideText !== undefined ? overrideText : draftText).trim();
    if (!textToSend && attachments.length === 0) return;

    setUploadError('');
    setIsSending(true);
    try {
      const res: any = await api.post(
        '/chat/messages',
        {
          recipientId: selectedContactId,
          text: textToSend,
          attachments,
          taskKey: selectedTaskKey || undefined,
        },
        { timeoutMs: 45000 }
      );

      if (res?.success && res.data) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]
        );
        if (overrideText === undefined) setDraftText('');
        setAttachments([]);
        setSelectedTaskKey('');
        setTimeout(scrollToBottom, 50);
        loadContacts(false);
      }
    } catch (err: any) {
      setUploadError(err?.message || 'Could not send message. Please retry.');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderGroupBadge = (c: ChatContact) => {
    if (c.relationBadge === 'Your Team Lead') {
      return (
        <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
          <ShieldCheck className="h-2.5 w-2.5" />
          Team Lead
        </span>
      );
    }
    if (c.relationBadge === 'Your Manager') {
      return (
        <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <Building2 className="h-2.5 w-2.5" />
          Manager
        </span>
      );
    }
    if (c.relationGroup === 'teammate') {
      return (
        <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-700">
          <Users className="h-2.5 w-2.5" />
          Team
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-slate-50 text-slate-500 border border-slate-200">
        {c.department}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Team Chat &amp; Reference Hub
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Connect directly with your Team Lead for updates or share PDF, Excel, and image data with teammates.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 self-start sm:self-auto px-2.5 py-1 rounded-full border border-[#E2E8F0] bg-white text-[11px] font-medium text-[#64748B]">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              socketConnected ? 'bg-emerald-500' : 'bg-amber-400'
            )}
          />
          {socketConnected ? 'Live Sync Active' : 'Auto-Sync Mode'}
        </div>
      </div>

      {/* Main Two-Pane Chat Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden shadow-xs min-h-[620px] h-[calc(100vh-190px)]">
        {/* Left Pane: Contacts Directory */}
        <div
          className={cn(
            'lg:col-span-4 xl:col-span-3 border-r border-[#E2E8F0] flex flex-col bg-[#F8FAFC] min-h-0',
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          )}
        >
          <div className="p-3 border-b border-[#E2E8F0] bg-white space-y-2.5">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Team Lead, teammate..."
                className="w-full h-8 pl-8 pr-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 text-[11px]">
              {[
                { key: 'all', label: 'All Staff' },
                { key: 'leadership', label: 'Lead / Mgr' },
                { key: 'teammate', label: 'My Team' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setGroupFilter(tab.key as any)}
                  className={cn(
                    'py-1 rounded font-medium transition-colors cursor-pointer',
                    groupFilter === tab.key
                      ? 'bg-[#17243A] text-white'
                      : 'bg-[#F1F5F9] text-[#64748B] hover:text-[#172033]'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
            {contactsLoading ? (
              <div className="p-6 text-center text-xs text-[#64748B] flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                Loading team directory...
              </div>
            ) : filteredContacts.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#64748B]">
                No team members match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredContacts.map((c) => {
                const isSelected = c.id === selectedContactId;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedContactId(c.id);
                      setMobileShowThread(true);
                    }}
                    className={cn(
                      'w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer',
                      isSelected ? 'bg-[#EFF6FF] border-l-2 border-[#2563EB]' : 'hover:bg-white'
                    )}
                  >
                    <UserAvatar src={c.avatarUrl} name={c.fullName} size="sm" className="shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#172033] truncate">
                          {c.fullName}
                        </span>
                        {c.unreadCount > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold">
                            {c.unreadCount}
                          </span>
                        ) : c.lastMessage?.createdAt ? (
                          <span className="text-[10px] text-[#94A3B8] shrink-0">
                            {formatTimeShort(c.lastMessage.createdAt)}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5">
                        {renderGroupBadge(c)}
                        <span className="text-[11px] text-[#64748B] truncate">{c.title}</span>
                      </div>

                      {c.lastMessage?.text && (
                        <p className="text-[11px] text-[#64748B] truncate mt-1">
                          {c.lastMessage.fromMe ? 'You: ' : ''}
                          {c.lastMessage.text}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Active Message Thread */}
        <div
          className={cn(
            'lg:col-span-8 xl:col-span-9 flex flex-col bg-white min-h-0',
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          )}
        >
          {!activeContact ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#64748B]">
              <MessageSquare className="h-10 w-10 text-[#94A3B8] mb-3" />
              <p className="text-sm font-semibold text-[#172033]">Select a Team Lead or Colleague</p>
              <p className="text-xs mt-1 max-w-sm">
                Start a thread to share task progress updates, request extra data, or send PDF/Excel/image reference files.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setMobileShowThread(false)}
                    className="lg:hidden p-1.5 rounded-md border border-[#E2E8F0] text-[#64748B] hover:text-[#172033]"
                    aria-label="Back to contacts"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <UserAvatar src={activeContact.avatarUrl} name={activeContact.fullName} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-semibold text-[#172033] truncate">
                        {activeContact.fullName}
                      </h2>
                      {renderGroupBadge(activeContact)}
                    </div>
                    <p className="text-xs text-[#64748B] truncate">
                      {activeContact.title} &middot; {activeContact.department} &middot; {activeContact.email}
                    </p>
                  </div>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC]">
                {messagesLoading ? (
                  <div className="flex items-center justify-center h-full text-xs text-[#64748B] gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                    Loading conversation...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center px-4">
                    <MessageSquare className="h-8 w-8 text-[#94A3B8] mb-2" />
                    <p className="text-xs font-semibold text-[#172033]">
                      No messages with {activeContact.fullName} yet
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-1 max-w-md">
                      Send an update, tag a WorkSphere task, or attach a reference document (PDF, Excel, Photo).
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
                      {[
                        'Sharing current sprint task update',
                        'Could you share the reference dataset / spec?',
                        'Need quick clarification on stage requirements',
                      ].map((quickPrompt) => (
                        <button
                          key={quickPrompt}
                          onClick={() => handleSend(quickPrompt)}
                          className="text-[11px] px-2.5 py-1 rounded-full border border-[#CBD5E1] bg-white text-[#172033] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer"
                        >
                          {quickPrompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === myId;
                    return (
                      <div
                        key={msg.id}
                        className={cn('flex flex-col max-w-[82%] sm:max-w-[70%]', isMine ? 'ml-auto items-end' : 'mr-auto items-start')}
                      >
                        <div
                          className={cn(
                            'rounded-xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs space-y-2',
                            isMine
                              ? 'bg-[#17243A] text-white rounded-br-xs'
                              : 'bg-white border border-[#E2E8F0] text-[#172033] rounded-bl-xs'
                          )}
                        >
                          {msg.taskRef?.key && (
                            <Link
                              href={msg.taskRef.taskId ? `/dashboard/tasks/${msg.taskRef.taskId}` : '/dashboard/tasks'}
                              className={cn(
                                'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors',
                                isMine
                                  ? 'bg-white/15 text-blue-100 hover:bg-white/25'
                                  : 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200 hover:bg-blue-100'
                              )}
                            >
                              <Hash className="h-2.5 w-2.5" />
                              {msg.taskRef.key}
                              {msg.taskRef.title ? ` — ${msg.taskRef.title}` : ''}
                            </Link>
                          )}

                          {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}

                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              {msg.attachments.map((att, idx) => (
                                <div
                                  key={`${msg.id}-att-${idx}`}
                                  className={cn(
                                    'rounded-lg p-2 border flex items-center justify-between gap-2',
                                    isMine
                                      ? 'bg-white/10 border-white/15 text-white'
                                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#172033]'
                                  )}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {att.fileType === 'pdf' && <FileText className="h-4 w-4 text-rose-400 shrink-0" />}
                                    {att.fileType === 'excel' && <FileSpreadsheet className="h-4 w-4 text-emerald-400 shrink-0" />}
                                    {att.fileType === 'image' && <ImageIcon className="h-4 w-4 text-blue-400 shrink-0" />}
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-medium truncate">{att.name}</p>
                                      {att.size ? (
                                        <p className={cn('text-[10px]', isMine ? 'text-slate-300' : 'text-[#64748B]')}>
                                          {formatFileSize(att.size)}
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {att.fileType === 'excel' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingExcel({
                                            att,
                                            taskKey: msg.taskRef?.key || selectedTaskKey || undefined,
                                          })
                                        }
                                        className={cn(
                                          'inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold cursor-pointer',
                                          isMine
                                            ? 'bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100'
                                            : 'bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                        )}
                                      >
                                        <Pencil className="h-3 w-3" />
                                        Edit Sheet
                                      </button>
                                    )}
                                    <a
                                      href={att.url}
                                      download={att.name}
                                      target="_blank"
                                      rel="noreferrer"
                                      className={cn(
                                        'inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium shrink-0',
                                        isMine
                                          ? 'bg-white/15 hover:bg-white/25 text-white'
                                          : 'bg-white border border-[#E2E8F0] text-[#172033] hover:bg-[#F1F5F9]'
                                      )}
                                    >
                                      <Download className="h-3 w-3" />
                                      Save
                                    </a>
                                  </div>
                                </div>
                              ))}

                              {msg.attachments.some((a) => a.fileType === 'image') && (
                                <div className="grid grid-cols-1 gap-1.5 pt-1">
                                  {msg.attachments
                                    .filter((a) => a.fileType === 'image')
                                    .map((img, i) => (
                                      <img
                                        key={`${msg.id}-img-${i}`}
                                        src={img.url}
                                        alt={img.name}
                                        className="max-h-52 rounded-md object-contain bg-black/5"
                                      />
                                    ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] text-[#94A3B8] mt-1 px-1">
                          {formatTimeShort(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <div className="p-3 border-t border-[#E2E8F0] bg-white space-y-2">
                {uploadError && (
                  <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1">{uploadError}</span>
                    <button onClick={() => setUploadError('')} className="cursor-pointer">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {attachments.map((att, idx) => (
                      <span
                        key={`${att.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[11px] text-[#172033]"
                      >
                        {att.fileType === 'pdf' && <FileText className="h-3 w-3 text-rose-600" />}
                        {att.fileType === 'excel' && <FileSpreadsheet className="h-3 w-3 text-emerald-600" />}
                        {att.fileType === 'image' && <ImageIcon className="h-3 w-3 text-blue-600" />}
                        <span className="max-w-[140px] truncate">{att.name}</span>
                        <button
                          onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#64748B] hover:text-rose-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={selectedTaskKey}
                    onChange={(e) => setSelectedTaskKey(e.target.value)}
                    className="h-7 max-w-[240px] rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] text-[#172033] focus:outline-none focus:border-[#2563EB]"
                    title="Optionally link a task reference"
                  >
                    <option value="">Tag a task (optional)...</option>
                    {taskOptions.map((t) => (
                      <option key={t._id} value={t.key}>
                        {t.key} — {t.title.slice(0, 42)}
                      </option>
                    ))}
                  </select>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.xlsx,.xls,.csv,image/*"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[11px] font-medium text-[#172033] transition-colors cursor-pointer"
                  >
                    <Paperclip className="h-3 w-3 text-[#2563EB]" />
                    Attach PDF / Excel / Photo (max 10 MB)
                  </button>
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`Message ${activeContact.fullName} (Enter to send, Shift+Enter for new line)...`}
                    className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] resize-none"
                  />
                  <button
                    type="button"
                    disabled={isSending || (!draftText.trim() && attachments.length === 0)}
                    onClick={() => handleSend()}
                    className="ws-btn-light-orange inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#FFEDD5] hover:bg-[#FED7AA] border border-[#FDBA74] disabled:opacity-50 text-[#9A3412] text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    {isSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Send
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ExcelSheetModal
        isOpen={Boolean(editingExcel)}
        attachment={editingExcel?.att || null}
        onClose={() => setEditingExcel(null)}
        taskKey={editingExcel?.taskKey}
        chatPeerName={activeContact?.fullName}
        onChatSubmit={async (edited) => {
          if (!selectedContactId) return;
          const res: any = await api.post(
            '/chat/messages',
            {
              recipientId: selectedContactId,
              text: edited.note || `Updated spreadsheet: ${edited.name}`,
              attachments: [
                {
                  name: edited.name,
                  url: edited.url,
                  mimeType: edited.mimeType,
                  fileType: 'excel',
                  size: edited.size,
                },
              ],
              taskKey: editingExcel?.taskKey || selectedTaskKey || undefined,
            },
            { timeoutMs: 45000 }
          );
          if (res?.success && res.data) {
            setMessages((prev) =>
              prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]
            );
            setTimeout(scrollToBottom, 50);
            loadContacts(false);
          }
        }}
      />
    </div>
  );
}

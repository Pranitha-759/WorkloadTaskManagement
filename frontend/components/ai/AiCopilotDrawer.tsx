'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  X,
  Bot,
  CheckCircle2,
  ArrowRight,
  PlusCircle,
  History,
  Sparkles,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Card } from '../ui/card';

interface AiMessage {
  role: 'user' | 'model';
  content: string;
  timestamp: string | Date;
  engine?: 'gemini_tools' | 'hybrid_fallback';
  toolCalls?: Array<{
    name: string;
    args?: any;
    result?: any;
  }>;
  actionCards?: Array<{
    type: 'rebalance' | 'task_estimation' | 'deadline_risk' | 'smart_assign' | 'task_detail';
    title: string;
    description: string;
    data: any;
  }>;
}

interface AiCopilotDrawerProps {
  open: boolean;
  onClose: () => void;
  initialPrompt?: string;
}

/**
 * Lightweight inline Markdown formatter (**bold**, *italic*, `code`) into safe React nodes.
 */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-100 text-indigo-700 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Clean block Markdown renderer supporting ### headings, Markdown tables, bullet lists, numbered lists, and paragraphs.
 */
function renderInlineWithBreaks(text: string): React.ReactNode {
  const segments = text.split(/<br\s*\/?>/gi);
  return segments.map((seg, i) => (
    <React.Fragment key={i}>
      {i > 0 && <br />}
      {renderInlineMarkdown(seg.trim())}
    </React.Fragment>
  ));
}

function MarkdownMessageBody({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap leading-relaxed">{content}</p>;
  }

  const lines = content.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      nodes.push(<div key={`sp-${i}`} className="h-1" />);
      i += 1;
      continue;
    }

    // Markdown pipe table detection
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      const headerCells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      i += 2; // Skip header + separator row

      const bodyRows: string[][] = [];
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed.startsWith('|') || !rowTrimmed.endsWith('|')) break;
        bodyRows.push(
          rowTrimmed
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim())
        );
        i += 1;
      }

      nodes.push(
        <div key={`tbl-${i}`} className="overflow-x-auto rounded border border-slate-200 my-1.5">
          <table className="w-full text-[11px] text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
              <tr>
                {headerCells.map((hc, cIdx) => (
                  <th key={cIdx} className="px-2 py-1.5 whitespace-nowrap">
                    {renderInlineWithBreaks(hc)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2 py-1.5 text-slate-700 align-top">
                      {renderInlineWithBreaks(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith('#### ')) {
      nodes.push(
        <h4 key={`h4-${i}`} className="text-[12px] font-semibold text-slate-900 pt-1">
          {renderInlineWithBreaks(trimmed.slice(5))}
        </h4>
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      nodes.push(
        <h3 key={`h3-${i}`} className="text-[13px] font-bold text-slate-900 pt-0.5 pb-0.5 border-b border-slate-100">
          {renderInlineWithBreaks(trimmed.slice(4))}
        </h3>
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      nodes.push(
        <h3 key={`h2-${i}`} className="text-[13px] font-bold text-slate-900 pt-1">
          {renderInlineWithBreaks(trimmed.slice(3))}
        </h3>
      );
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const indent = rawLine.startsWith('  ') ? 'pl-4' : 'pl-1.5';
      nodes.push(
        <div key={`ul-${i}`} className={`flex items-start gap-1.5 ${indent} text-slate-700 leading-relaxed`}>
          <span className="text-indigo-500 mt-0.5 shrink-0">•</span>
          <span>{renderInlineWithBreaks(trimmed.replace(/^[-*•]\s+/, ''))}</span>
        </div>
      );
      i += 1;
      continue;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      nodes.push(
        <div key={`ol-${i}`} className="flex items-start gap-1.5 pl-1 text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-800 shrink-0">{numMatch[1]}.</span>
          <span>{renderInlineWithBreaks(numMatch[2])}</span>
        </div>
      );
      i += 1;
      continue;
    }

    nodes.push(
      <p key={`p-${i}`} className="leading-relaxed text-slate-700">
        {renderInlineWithBreaks(trimmed)}
      </p>
    );
    i += 1;
  }

  return <div className="space-y-1.5 font-sans">{nodes}</div>;
}

export const AiCopilotDrawer: React.FC<AiCopilotDrawerProps> = ({ open, onClose, initialPrompt }) => {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [pastSessions, setPastSessions] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [executingCardKey, setExecutingCardKey] = useState<string | null>(null);
  const [completedActions, setCompletedActions] = useState<Record<string, { message: string; link?: string; key?: string }>>({});
  const [actionBannerMsg, setActionBannerMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isEmployee = user?.role === 'employee';

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const fetchPastSessions = async () => {
    try {
      const res: any = await api.get('/ai/conversations');
      if (res.success && res.data) {
        setPastSessions(res.data);
      }
    } catch (err) {
      console.warn('Failed to fetch AI past sessions', err);
    }
  };

  const buildWelcomeText = () => {
    const firstName = user?.firstName || 'there';
    if (isEmployee) {
      return `### 👋 Welcome back, ${firstName}\n\nI am your **WorkSphere Copilot**, trained on the **6-day / 8.5h capacity schedule** and **step-level Task Stages**.\n\nAsk me about your assigned tasks, which stages are pending QA/Review, or your remaining capacity and leaves.`;
    }
    return `### ⚡ WorkSphere Operations Copilot\n\nI have live access to team capacity (**Mon–Sat, 8.5h/day**), **4-Factor Smart Assignment**, **Task Stages**, and **Leave/Holiday schedules**.\n\nSelect a quick prompt below or ask any question in plain English.`;
  };

  useEffect(() => {
    if (open) {
      fetchPastSessions();
      if (messages.length === 0) {
        setMessages([
          {
            role: 'model',
            content: buildWelcomeText(),
            timestamp: new Date(),
          },
        ]);
      }

      if (initialPrompt) {
        sendMessage(initialPrompt);
      }
    }
  }, [open]);

  const sendMessage = async (userText: string) => {
    if (!userText.trim() || isLoading) return;

    const currentMsg = userText.trim();
    setInput('');

    const updatedMessages: AiMessage[] = [
      ...messages,
      {
        role: 'user',
        content: currentMsg,
        timestamp: new Date(),
      },
    ];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      const res: any = await api.post('/ai/chat', {
        message: currentMsg,
        conversationId: conversationId || undefined,
      }, { timeoutMs: 55000 });

      if (res.success && res.data) {
        setConversationId(res.data.conversationId);
        setMessages([
          ...updatedMessages,
          {
            role: 'model',
            content: res.data.reply,
            timestamp: new Date(),
            engine: res.data.engine,
            toolCalls: res.data.toolCalls,
            actionCards: res.data.actionCards,
          },
        ]);
        fetchPastSessions();
      }
    } catch (err: any) {
      const isAuthErr = err?.status === 401 || /token|authentication required/i.test(err?.message || '');
      setMessages([
        ...updatedMessages,
        {
          role: 'model',
          content: isAuthErr
            ? '⚠️ **Session Signed Out**: Your browser tab no longer has an active sign-in token (for example after signing out or switching accounts in another tab). Please [sign in again](/login) to use the AI Assistant.'
            : `⚠️ **Agent Notice**: ${err.message || 'Error processing workforce query. Please try again.'}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartNewChat = () => {
    setConversationId(null);
    setCompletedActions({});
    setMessages([
      {
        role: 'model',
        content: buildWelcomeText(),
        timestamp: new Date(),
      },
    ]);
    setShowHistory(false);
  };

  const handleLoadSession = async (sessId: string) => {
    try {
      setIsLoading(true);
      const res: any = await api.get(`/ai/conversations/${sessId}`);
      if (res.success && res.data) {
        setConversationId(res.data._id);
        setMessages(
          res.data.messages.map((m: any) => ({
            role: m.role,
            content: m.content,
            timestamp: m.timestamp,
            toolCalls: m.toolCalls,
            actionCards: m.actionCards,
          }))
        );
        setShowHistory(false);
      }
    } catch (err) {
      console.error('Failed to load session', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecuteReassignment = async (cardKey: string, actionData: any) => {
    try {
      setExecutingCardKey(cardKey);
      setActionBannerMsg(null);
      const res: any = await api.post('/ai/rebalance/execute', {
        taskId: actionData.taskId,
        newAssigneeId: actionData.newAssigneeId,
        reason: actionData.reason,
      });

      if (res.success) {
        const msg = `Reassigned ${actionData.taskKey} to ${actionData.newAssigneeName} with full audit trail.`;
        setActionBannerMsg(msg);
        setCompletedActions((prev) => ({
          ...prev,
          [cardKey]: { message: msg, link: `/dashboard/tasks/${actionData.taskId}` },
        }));
        setTimeout(() => setActionBannerMsg(null), 8000);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to execute assignment');
    } finally {
      setExecutingCardKey(null);
    }
  };

  const handleCreateTaskFromEstimate = async (cardKey: string, estData: any) => {
    try {
      setExecutingCardKey(cardKey);
      setActionBannerMsg(null);
      const res: any = await api.post('/ai/tasks/create-from-estimate', {
        title: estData.title,
        description: estData.description || estData.reasoning,
        estimatedHours: estData.estimatedHours,
        priority: estData.priority,
        matchedSkills: estData.matchedSkills,
        stages: estData.stages,
      });

      if (res.success && res.data) {
        const msg = `Created task ${res.data.key}: "${res.data.title}" with ${estData.stages?.length || 4} stages.`;
        setActionBannerMsg(msg);
        setCompletedActions((prev) => ({
          ...prev,
          [cardKey]: { message: msg, link: res.data.link, key: res.data.key },
        }));
        setTimeout(() => setActionBannerMsg(null), 8000);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to create task');
    } finally {
      setExecutingCardKey(null);
    }
  };

  const QUICK_PROMPTS = isEmployee
    ? [
        { label: 'My tasks & capacity', text: 'Check my workload, capacity, and active task stages this week' },
        { label: 'Pending QA / review stages', text: 'Which tasks have pending QA or Review stages right now?' },
        { label: 'Upcoming leaves & holidays', text: 'Show upcoming holidays and approved leaves in the next 14 days' },
        { label: 'Estimate a new feature', text: 'Estimate effort, skills, and stages for building exportable analytics PDF reports' },
      ]
    : [
        { label: 'Rebalance overloaded staff', text: 'Suggest a workload rebalance for overloaded employees' },
        { label: 'Who is free right now?', text: 'Who is available with spare capacity right now across engineering and QA?' },
        { label: 'Deadline & stage blockers', text: 'Show overdue tasks, approaching 48h deadlines, and pending stages bottlenecks' },
        { label: 'Leaves & holidays check', text: 'Who is on leave in the next 14 days and what holidays are upcoming?' },
        { label: 'Estimate & plan a task', text: 'Estimate effort, skills, and stages for building multi-tenant SSO and audit export' },
      ];

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-xs transition-opacity">
      <div className="w-full sm:w-[500px] lg:w-[540px] h-full bg-white shadow-xl flex flex-col border-l border-slate-200 ws-drawer-enter">
        {/* Header */}
        <div className="p-3.5 border-b border-slate-200 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-md bg-slate-900 flex items-center justify-center text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-semibold text-xs text-slate-900">Operations Copilot</h3>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 capitalize text-indigo-700 border-indigo-200 bg-indigo-50/70">
                  {user?.role || 'Member'}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500">
                Live tool-calling • 6d × 8.5h capacity & stage awareness
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowHistory(!showHistory)}
              className="text-xs h-7 px-2 text-slate-600"
              title="View past conversation sessions"
            >
              <History className="h-3 w-3" />
              <span>History</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleStartNewChat}
              className="text-xs h-7 px-2 text-slate-700"
              title="Start a new chat session"
            >
              <PlusCircle className="h-3 w-3" />
              <span>New</span>
            </Button>

            <button
              onClick={onClose}
              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors ml-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* History Dropdown */}
        {showHistory && (
          <div className="bg-slate-50 border-b border-slate-200 p-3 max-h-56 overflow-y-auto space-y-1 text-xs">
            <div className="flex items-center justify-between font-medium text-slate-700 pb-1 mb-1 border-b border-slate-200">
              <span>Past Sessions ({pastSessions.length})</span>
              <button
                onClick={() => setShowHistory(false)}
                className="text-[11px] text-slate-500 hover:underline"
              >
                Close
              </button>
            </div>
            {pastSessions.length === 0 ? (
              <p className="text-slate-400 italic text-[11px] py-2">No past sessions found.</p>
            ) : (
              pastSessions.map((s) => (
                <div
                  key={s._id}
                  onClick={() => handleLoadSession(s._id)}
                  className={`p-2 rounded-md cursor-pointer transition-colors flex items-center justify-between ${
                    conversationId === s._id
                      ? 'bg-slate-200 font-semibold text-slate-900'
                      : 'hover:bg-white text-slate-700'
                  }`}
                >
                  <span className="truncate max-w-[340px] font-medium">{s.title}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(s.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Messages Body */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-slate-50/50">
          {actionBannerMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800 font-medium flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{actionBannerMsg}</span>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'model' && (
                <div className="h-6 w-6 rounded-md bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="h-3.5 w-3.5" />
                </div>
              )}

              <div
                className={`max-w-[88%] rounded-md p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-800 space-y-2.5 shadow-2xs'
                }`}
              >
                <MarkdownMessageBody content={m.content} isUser={m.role === 'user'} />

                {/* Live Tools Used */}
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1">
                    {m.engine === 'gemini_tools' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200">
                        <Sparkles className="h-2.5 w-2.5" /> Gemini
                      </span>
                    )}
                    {Array.from(new Map(m.toolCalls.map((tc) => [tc.name, tc])).values()).map((tc, tcIdx) => (
                      <span
                        key={tcIdx}
                        className="inline-flex items-center gap-1 text-[10px] font-medium bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200"
                        title={tc.name}
                      >
                        {tc.name
                          .replace(/([A-Z])/g, ' $1')
                          .replace(/^./, (s) => s.toUpperCase())
                          .trim()}
                      </span>
                    ))}
                  </div>
                )}

                {/* Interactive Action Cards */}
                {m.actionCards && m.actionCards.length > 0 && (
                  <div className="pt-1.5 space-y-2">
                    {m.actionCards.map((card, cIdx) => {
                      const cardKey = `${idx}-${cIdx}-${card.type}`;
                      const completed = completedActions[cardKey];
                      const isBusy = executingCardKey === cardKey;

                      return (
                        <Card key={cIdx} className="p-3 bg-slate-50 border-slate-200 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-slate-900">
                              {card.title}
                            </span>
                            <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                              {card.type.replace('_', ' ')}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-slate-600">{card.description}</p>

                          {(card.type === 'rebalance' || card.type === 'smart_assign') && (
                            completed ? (
                              <Button
                                size="sm"
                                variant="outline"
                                href={completed.link}
                                className="w-full text-xs text-emerald-700 border-emerald-200 bg-emerald-50 gap-1"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Applied • Open Task
                                <ExternalLink className="h-3 w-3" />
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={isBusy}
                                onClick={() => handleExecuteReassignment(cardKey, card.data)}
                                className="w-full text-xs mt-1"
                              >
                                {isBusy
                                  ? 'Applying Assignment...'
                                  : card.type === 'rebalance'
                                  ? 'Approve & Execute Rebalance'
                                  : 'Assign Recommended Peer'}
                              </Button>
                            )
                          )}

                          {card.type === 'task_estimation' && (
                            completed ? (
                              <Button
                                size="sm"
                                variant="outline"
                                href={completed.link}
                                className="w-full text-xs text-emerald-700 border-emerald-200 bg-emerald-50 gap-1"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Created {completed.key} • Open Task
                                <ExternalLink className="h-3 w-3" />
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={isBusy}
                                onClick={() => handleCreateTaskFromEstimate(cardKey, card.data)}
                                className="w-full text-xs mt-1 gap-1"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                {isBusy ? 'Creating Task & Stages...' : 'Create Task in Workspace'}
                              </Button>
                            )
                          )}

                          {card.type === 'task_detail' && (
                            <Button
                              size="sm"
                              variant="outline"
                              href={card.data?.link || '/dashboard/tasks'}
                              className="w-full text-xs gap-1 text-slate-700 hover:bg-white"
                            >
                              Open Dedicated Task Page <ExternalLink className="h-3 w-3" />
                            </Button>
                          )}

                          {card.type === 'deadline_risk' && (
                            <Button
                              size="sm"
                              variant="outline"
                              href={card.data?.link || '/dashboard/workload'}
                              className="w-full text-xs gap-1 text-slate-700 hover:bg-white"
                            >
                              View Workload Center <ArrowRight className="h-3 w-3" />
                            </Button>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-2.5 justify-start">
              <div className="h-6 w-6 rounded-md bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Bot className="h-3.5 w-3.5" />
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-2.5 flex items-center gap-2">
                <div className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                <span className="text-xs text-slate-500 font-medium">
                  Querying live capacity, stages & skills...
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Suggestion Chips */}
        <div className="px-3 py-2 bg-white border-t border-slate-200 overflow-x-auto flex gap-1.5 shrink-0">
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => sendMessage(qp.text)}
              className="text-[11px] font-medium bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md whitespace-nowrap transition-colors shrink-0 cursor-pointer"
            >
              {qp.label}
            </button>
          ))}
        </div>

        {/* Prompt Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-2.5 bg-white border-t border-slate-200 flex gap-2 items-center"
        >
          <input
            type="text"
            placeholder="Ask about a task (WS-101), who is free, leaves, or rebalancing..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            className="flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 disabled:bg-slate-50"
          />
          <Button
            type="submit"
            variant="accent"
            disabled={isLoading || !input.trim()}
            className="rounded-md px-3.5 py-1.5 text-xs gap-1.5"
          >
            <Send className="h-3 w-3" />
            <span>Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
};

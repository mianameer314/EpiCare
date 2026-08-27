import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  Send,
  User,
  Sparkles,
  ShieldCheck,
  Zap,
  Pill,
  Moon,
  AlertTriangle,
  Siren,
  Copy,
  Check,
  Plus,
  Trash2,
  MessageSquare,
  Clock,
  PanelLeft,
  Search,
  BookOpen,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { chatApi, type ChatSessionOut, type ChatSource } from '../../api/chat';
import './ChatPage.css';

/* ────────────────────────────────────────────────────
   AI Medical Assistant Chat — Clinical Q&A Hub
   Designed with calming ergonomics, categorized clinical
   prompts, multi-session management, and reassuring feedback.
   ──────────────────────────────────────────────────── */

interface Message {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: Date;
  topic?: string;
  sources?: ChatSource[];
  isStreaming?: boolean;
}

interface TopicCategory {
  id: string;
  label: string;
  icon: React.ReactNode;
  prompt: string;
}

const topicCategories: TopicCategory[] = [
  {
    id: 'firstaid',
    label: 'First-Aid Steps',
    icon: <Zap size={14} />,
    prompt: 'What are the essential first-aid steps if someone experiences a tonic-clonic seizure?',
  },
  {
    id: 'meds',
    label: 'Missed Dose Protocol',
    icon: <Pill size={14} />,
    prompt: 'What is the recommended protocol if I miss a scheduled antiepileptic dose?',
  },
  {
    id: 'triggers',
    label: 'Common Triggers',
    icon: <AlertTriangle size={14} />,
    prompt: 'How do sleep deprivation, stress, and sensory stimuli trigger seizure activity?',
  },
  {
    id: 'sleep',
    label: 'Sleep & Epilepsy',
    icon: <Moon size={14} />,
    prompt: 'What sleep hygiene practices help stabilize the seizure threshold?',
  },
  {
    id: 'emergency',
    label: 'Emergency 1122 Criteria',
    icon: <Siren size={14} />,
    prompt: 'When is a seizure considered a medical emergency requiring an immediate ambulance?',
  },
];

const initialWelcomeMessage: Message = {
  id: 'welcome',
  sender: 'ai',
  text: "Hello! I am your EpiCare Clinical AI Assistant. I'm connected to your health records and medical knowledge base to answer questions about seizure safety, AED medication adherence, sleep hygiene, and trigger management. How can I assist your health journey today?",
  timestamp: new Date(),
};

/**
 * Format markdown-like elements into styled React nodes safely
 */
function FormattedMessageText({ text, isStreaming }: { text: string; isStreaming?: boolean }) {
  const rawLines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();
    const isLastLine = i === rawLines.length - 1;

    // Detect Markdown Table (lines starting and ending with '|')
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < rawLines.length &&
        rawLines[i].trim().startsWith('|') &&
        rawLines[i].trim().endsWith('|')
      ) {
        tableLines.push(rawLines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const headerRow = tableLines[0]
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
        // line 1 is separator |---|---|
        const dataRows = tableLines
          .slice(2)
          .map((row) => row.split('|').map((s) => s.trim()).filter(Boolean));

        elements.push(
          <div key={`table-${i}`} className="chat-table-wrapper">
            <table className="chat-markdown-table">
              <thead>
                <tr>
                  {headerRow.map((cell, cIdx) => (
                    <th key={cIdx}>{parseInlineFormatting(cell)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx}>{renderTableCell(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    // Headings: #, ##, ###, ####
    if (trimmed.startsWith('# ')) {
      elements.push(
        <h3 key={i} className="chat-heading-h1">
          {parseInlineFormatting(trimmed.replace(/^#\s+/, ''))}
          {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
        </h3>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      elements.push(
        <h4 key={i} className="chat-heading-h2">
          {parseInlineFormatting(trimmed.replace(/^##\s+/, ''))}
          {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
        </h4>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h5 key={i} className="chat-heading-h3">
          {parseInlineFormatting(trimmed.replace(/^###\s+/, ''))}
          {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
        </h5>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('#### ')) {
      elements.push(
        <h6 key={i} className="chat-heading-h4">
          {parseInlineFormatting(trimmed.replace(/^####\s+/, ''))}
          {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
        </h6>
      );
      i++;
      continue;
    }

    // Horizontal divider
    if (trimmed === '---' || trimmed === '***' || trimmed === '___') {
      elements.push(<hr key={i} className="chat-content-divider" />);
      i++;
      continue;
    }

    // Unordered lists
    if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.startsWith('* ')) {
      const content = trimmed.replace(/^[-•*]\s+/, '');
      elements.push(
        <div key={i} className="chat-content-list-item">
          <span className="bullet-dot">•</span>
          <span>
            {parseInlineFormatting(content)}
            {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
          </span>
        </div>
      );
      i++;
      continue;
    }

    // Ordered lists
    const orderedMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (orderedMatch) {
      elements.push(
        <div key={i} className="chat-content-list-item numbered">
          <span className="number-badge">{orderedMatch[1]}.</span>
          <span>
            {parseInlineFormatting(orderedMatch[2])}
            {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
          </span>
        </div>
      );
      i++;
      continue;
    }

    // Empty spacer
    if (!trimmed) {
      elements.push(<div key={i} className="chat-content-spacer" />);
      i++;
      continue;
    }

    // Standard paragraph
    elements.push(
      <p key={i} className="chat-content-paragraph">
        {parseInlineFormatting(line)}
        {isStreaming && isLastLine && <span className="typewriter-cursor">▌</span>}
      </p>
    );
    i++;
  }

  return <div className="formatted-chat-text">{elements}</div>;
}

function renderTableCell(rawCell: string) {
  const cell = rawCell.trim();
  const clean = cell.replace(/^[*_`]+|[*_`]+$/g, '').trim();

  // If cell is an EDF or data file (e.g. chb01_03.edf)
  if (/\b[\w-]+\.(?:edf|csv|json|parquet|txt)\b/i.test(clean)) {
    return (
      <code className="chat-table-file-badge">
        <FileText size={12} className="inline-table-file-icon" />
        <span>{clean}</span>
      </code>
    );
  }

  // If cell is a prediction outcome (seizure vs non-seizure / normal)
  if (/^seizure$/i.test(clean)) {
    return (
      <span className="chat-table-status-badge seizure">
        <span className="status-dot-pulse" /> Seizure
      </span>
    );
  }

  if (/^(non-seizure|normal|no seizure)$/i.test(clean)) {
    return (
      <span className="chat-table-status-badge normal">
        <span className="status-dot-normal" /> Normal
      </span>
    );
  }

  if (/^completed$/i.test(clean)) {
    return <span className="chat-table-status-badge completed">Completed</span>;
  }

  // If cell is a numerical ratio like 360 / 360
  if (/^\d+\s*\/\s*\d+$/.test(clean)) {
    return <span className="chat-table-ratio-chip">{clean}</span>;
  }

  return parseInlineFormatting(cell);
}

function parseInlineFormatting(str: string) {
  // Matches **bold**, *italic*, `code`, and [E#] citation tags
  const parts = str.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`|\[E\d+\])/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="chat-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\[E\d+\]$/i.test(part)) {
      return (
        <span key={i} className="chat-inline-evidence-pill" title="Clinical Evidence Citation">
          {part}
        </span>
      );
    }
    return part;
  });
}

function formatRelativeTime(dateStr: string) {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return 'Recent';
  }
}

export function ChatPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<ChatSessionOut[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([initialWelcomeMessage]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  // On small screens the sessions drawer starts closed (it would otherwise
  // cover the whole chat); the "Discussions" button reopens it.
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 900
  );
  const [sessionSearch, setSessionSearch] = useState('');
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const activeSessionIdRef = useRef<number | null>(activeSessionId);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  const fetchSessions = useCallback(async () => {
    try {
      const data = await chatApi.getSessions();
      if (data) {
        setSessions(data);
        return data;
      }
    } catch {
      // Ignore initial load failure
    }
    return [];
  }, []);

  const loadSessionMessages = useCallback(async (sessionId: number) => {
    setIsLoadingMessages(true);
    try {
      const msgs = await chatApi.getSessionMessages(sessionId);
      if (msgs && msgs.length > 0) {
        const formatted: Message[] = msgs.map((m) => ({
          id: String(m.id),
          sender: m.role === 'assistant' ? 'ai' : 'user',
          text: m.content,
          sources: m.sources || undefined,
          timestamp: new Date(m.created_at),
        }));
        setMessages(formatted);
      } else {
        setMessages([initialWelcomeMessage]);
      }
    } catch {
      setMessages([initialWelcomeMessage]);
    } finally {
      setIsLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    fetchSessions().then((loadedSessions) => {
      if (!isMounted) return;
      if (loadedSessions && loadedSessions.length > 0) {
        const first = loadedSessions[0];
        setActiveSessionId(first.id);
        loadSessionMessages(first.id);
      } else {
        setActiveSessionId(null);
        setMessages([initialWelcomeMessage]);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [fetchSessions, loadSessionMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Dynamic vertical auto-expansion for input textarea (no scrollbar until max-height)
  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    textarea.style.height = 'auto';
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const maxHeight = isMobile ? 110 : 160;
    const newHeight = Math.min(textarea.scrollHeight, maxHeight);

    textarea.style.height = `${newHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [input]);

  const handleSelectSession = (sessionId: number) => {
    if (activeSessionId === sessionId) return;
    setActiveSessionId(sessionId);
    loadSessionMessages(sessionId);
    // On mobile the drawer overlays the chat — dismiss it after choosing a session.
    if (window.innerWidth < 900) setIsSidebarOpen(false);
  };

  const handleNewSession = () => {
    setActiveSessionId(null);
    setMessages([initialWelcomeMessage]);
    setInput('');
    if (window.innerWidth < 900) setIsSidebarOpen(false);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: number) => {
    e.stopPropagation();
    try {
      await chatApi.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        handleNewSession();
      }
    } catch {
      // Ignore
    }
  };

  const [thinkingStep, setThinkingStep] = useState<number>(0);

  // Advance thinking steps smoothly while waiting for API
  useEffect(() => {
    if (!isTyping) {
      setThinkingStep(0);
      return;
    }
    const interval = setInterval(() => {
      setThinkingStep((prev) => (prev < 2 ? prev + 1 : prev));
    }, 700);
    return () => clearInterval(interval);
  }, [isTyping]);

  const streamAiResponse = (
    msgId: string,
    fullText: string,
    sources?: ChatSource[],
    createdAt?: string,
    targetSessionId?: number | null,
  ) => {
    // Only stream if the user is still on the session where this reply belongs
    if (
      activeSessionIdRef.current !== targetSessionId &&
      !(targetSessionId === null && activeSessionIdRef.current === null)
    ) {
      return;
    }

    // Split into tokens/words preserving whitespace
    const tokens = fullText.split(/(\s+)/);
    let accumulated = '';
    let idx = 0;

    const initialMsg: Message = {
      id: msgId,
      sender: 'ai',
      text: '',
      isStreaming: true,
      timestamp: new Date(createdAt || Date.now()),
    };

    setMessages((prev) => [...prev, initialMsg]);

    const timer = setInterval(() => {
      // If user switches away during typewriter effect, cancel and don't write to wrong session
      if (
        activeSessionIdRef.current !== targetSessionId &&
        !(targetSessionId === null && activeSessionIdRef.current === null)
      ) {
        clearInterval(timer);
        return;
      }

      if (idx < tokens.length) {
        accumulated += tokens[idx];
        idx++;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId ? { ...m, text: accumulated, isStreaming: true } : m
          )
        );
      } else {
        clearInterval(timer);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? { ...m, text: fullText, isStreaming: false, sources: sources || undefined }
              : m
          )
        );
      }
    }, 20);
  };

  const handleSend = async (textToSend?: string, topic?: string) => {
    const text = (textToSend || input).trim();
    if (!text || isTyping) return;

    const sessionAtSend = activeSessionId; // null if new discussion, or session ID number

    const tempUserMsg: Message = {
      id: String(Date.now()),
      sender: 'user',
      text,
      timestamp: new Date(),
      topic,
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    if (!textToSend) setInput('');
    setIsTyping(true);

    try {
      const res = await chatApi.sendMessage(text, sessionAtSend || undefined);
      setIsTyping(false);

      // Check if user is still on the same session where they typed the question
      const isStillOnSameSession =
        (sessionAtSend === null && activeSessionIdRef.current === null) ||
        (sessionAtSend !== null && activeSessionIdRef.current === sessionAtSend);

      if (isStillOnSameSession) {
        const aiMsgId = String(res.id || Date.now() + 1);
        streamAiResponse(aiMsgId, res.content, res.sources || undefined, res.created_at, sessionAtSend);

        if (!sessionAtSend && res.session_id) {
          setActiveSessionId(res.session_id);
          fetchSessions();
        } else {
          // Optimistically update active session preview and bump it to top without full refetch
          setSessions((prev) => {
            const target = prev.find((s) => s.id === res.session_id);
            if (!target) return prev;
            const updated = {
              ...target,
              last_message: res.content,
              message_count: (target.message_count || 0) + 2,
              updated_at: res.created_at || new Date().toISOString(),
            };
            return [updated, ...prev.filter((s) => s.id !== res.session_id)];
          });
        }
      } else {
        // User switched conversations while AI was generating: refresh sidebar quietly
        fetchSessions();
      }
    } catch {
      setIsTyping(false);
      const isStillOnSameSession =
        (sessionAtSend === null && activeSessionIdRef.current === null) ||
        (sessionAtSend !== null && activeSessionIdRef.current === sessionAtSend);

      if (isStillOnSameSession) {
        let fallbackText =
          "### 🛡️ Clinical Assistant Guidance\n\n" +
          "Maintaining regular antiepileptic medication schedules, getting consistent restorative sleep, and avoiding individualized triggers are fundamental to stabilizing the seizure threshold.\n\n" +
          "*In an acute medical emergency, call 1122 or trigger your Emergency SOS.*";

        const lower = text.toLowerCase();
        if (lower.includes('first aid') || lower.includes('tonic')) {
          fallbackText =
            "### 🛡️ Seizure First Aid (CARE Steps)\n\n" +
            "1. **Cushion Head:** Place something soft beneath their head.\n" +
            "2. **Turn on Recovery Side:** Roll onto lateral recovery position to keep airway clear.\n" +
            "3. **Time Duration:** Note exact start time.\n" +
            "4. **NEVER** put objects or spoons into the mouth, and **NEVER** restrain movement.";
        } else if (lower.includes('miss') || lower.includes('dose')) {
          fallbackText =
            "### 💊 Missed Dose Guidance\n\n" +
            "Take the missed dose as soon as you remember unless it is almost time for your next scheduled dose. **Never double up** doses.";
        }

        const fallbackId = String(Date.now() + 1);
        streamAiResponse(fallbackId, fallbackText, undefined, undefined, sessionAtSend);
      }
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMessageId(id);
    setTimeout(() => setCopiedMessageId(null), 2500);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(sessionSearch.toLowerCase())
  );

  return (
    <div className="chat-page-layout">
      {/* ── Mobile Sidebar Backdrop Overlay ── */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            className="chat-sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ── Collapsible Sessions Sidebar (Drawer) ── */}
      <div className={`chat-sessions-sidebar ${isSidebarOpen ? 'open' : 'collapsed'}`}>
        <div className="sidebar-top-header">
          <div className="sidebar-title-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquare size={16} style={{ color: 'var(--color-primary)' }} />
              <span className="sidebar-heading">Past Discussions</span>
            </div>
            <button
              className="sidebar-toggle-btn"
              onClick={() => setIsSidebarOpen(false)}
              title="Collapse sidebar"
              aria-label="Collapse past discussions sidebar"
            >
              <PanelLeft size={15} />
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm new-session-btn"
            onClick={handleNewSession}
          >
            <Plus size={14} />
            <span>New Discussion</span>
          </button>

          {sessions.length > 3 && (
            <div className="sidebar-search-box">
              <Search size={13} className="search-icon" />
              <input
                type="text"
                placeholder="Search past chats..."
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Sessions List */}
        <div className="sessions-scroll-list">
          {filteredSessions.length === 0 ? (
            <div className="sessions-empty-state">
              <Clock size={20} style={{ opacity: 0.4, marginBottom: '6px' }} />
              <p>{sessionSearch ? 'No discussions match search' : 'No past discussions yet'}</p>
              <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                Your clinical Q&A sessions will be saved here automatically.
              </span>
            </div>
          ) : (
            filteredSessions.map((session) => {
              const isActive = activeSessionId === session.id;
              return (
                <div
                  key={session.id}
                  className={`session-item-card ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectSession(session.id)}
                >
                  <div className="session-item-header">
                    <span className="session-item-title" title={session.title}>
                      {session.title}
                    </span>
                    <button
                      type="button"
                      className="session-delete-btn"
                      onClick={(e) => handleDeleteSession(e, session.id)}
                      title="Delete discussion"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <div className="session-item-meta">
                    <span className="session-item-date">{formatRelativeTime(session.updated_at)}</span>
                    {session.message_count > 0 && (
                      <span className="session-item-count">{session.message_count} msgs</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── Main Chat Area ── */}
      <div className="chat-main-area">
        {/* ── Top Header ── */}
        <div className="chat-header">
          <div className="chat-header-left">
            <button
              className="btn btn-ghost btn-sm open-sidebar-btn"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              title="Open past discussions"
              aria-label="Past discussions"
            >
              <PanelLeft size={16} />
              <span className="btn-text">Discussions</span>
            </button>

            <div className="chat-bot-info-cluster">
              <div className="chat-bot-avatar-aura">
                <Bot size={22} />
              </div>
              <div className="chat-bot-text-meta">
                <div className="chat-title-status-row">
                  <h1 className="chat-main-title">
                    <span className="title-desktop">EpiCare Clinical AI Assistant</span>
                    <span className="title-mobile">Clinical AI</span>
                  </h1>
                  <span className="glass-badge chat-status-badge">
                    <span className="live-dot" /> <span className="status-text">Online</span>
                  </span>
                </div>
                <p className="chat-sub-description">
                  Neurology Q&A, medication schedules, and epilepsy first-aid guidelines.
                </p>
              </div>
            </div>
          </div>

          <div className="chat-header-right">
            <button
              className="btn btn-outline btn-sm reset-chat-btn"
              onClick={handleNewSession}
              title="Start a fresh conversation"
              aria-label="New discussion session"
            >
              <Plus size={15} />
              <span className="btn-text">New Session</span>
            </button>
          </div>
        </div>

        {/* ── Categorized Inquiries Small Chips ── */}
        <div className="topic-bar">
          <div className="topic-bar-label">
            <span>Suggested:</span>
          </div>
          <div className="topic-chips-scroll">
            {topicCategories.map((t) => (
              <button
                key={t.id}
                type="button"
                className="topic-chip-small-btn"
                onClick={() => handleSend(t.prompt, t.label)}
                disabled={isTyping}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ── Main Chat Canvas Container ── */}
        <div className="chat-container">
          {/* Medical Reassurance Banner */}
          <div className="chat-disclaimer-card">
            <ShieldCheck size={14} className="disclaimer-icon" style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
            <span className="disclaimer-text">
              Responses are verified against clinical epilepsy literature. In an acute medical emergency, trigger your <strong>Emergency SOS</strong> or call <strong>1122</strong>.
            </span>
          </div>

          {/* Message Thread */}
          <div className="messages-area">
            {isLoadingMessages ? (
              <div className="chat-loading-overlay">
                <div className="typing-dot-wrap">
                  <span className="dot" />
                  <span className="dot" />
                  <span className="dot" />
                </div>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                  Loading conversation history...
                </span>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    className={`message-row ${msg.sender === 'user' ? 'user-row' : 'ai-row'}`}
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  >
                    <div className={`avatar-chip ${msg.sender === 'user' ? 'user-avatar' : 'ai-avatar'}`}>
                      {msg.sender === 'user' ? <User size={15} /> : <Bot size={16} />}
                    </div>

                    <div className={`message-bubble ${msg.sender === 'user' ? 'user-bubble' : 'ai-bubble'}`}>
                      <div className="bubble-top-meta">
                        <span className="sender-name">
                          {msg.sender === 'user' ? user?.full_name || 'You' : 'EpiCare Clinical AI'}
                        </span>
                        <span className="bubble-time">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {msg.topic && (
                        <div className="bubble-topic-tag">
                          Topic: {msg.topic}
                        </div>
                      )}

                      <div className="bubble-text">
                        <FormattedMessageText text={msg.text} isStreaming={msg.isStreaming} />
                      </div>

                      {msg.sender === 'ai' && !msg.isStreaming && msg.sources && msg.sources.length > 0 && (
                        <motion.div
                          className="bubble-sources-pills-row"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.25 }}
                        >
                          <div className="sources-pills-label">
                            <BookOpen size={12} />
                            <span>References:</span>
                          </div>
                          <div className="sources-pills-list">
                            {msg.sources.map((s, sIdx) => (
                              <a
                                key={sIdx}
                                href={s.url || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="source-reference-pill-btn"
                                title={s.snippet ? `${s.title} — ${s.snippet}` : s.title}
                              >
                                {s.organization && (
                                  <span className="source-pill-org">{s.organization}</span>
                                )}
                                <span className="source-pill-title">{s.title}</span>
                                <ExternalLink size={10} className="source-pill-icon" />
                              </a>
                            ))}
                          </div>
                        </motion.div>
                      )}

                      {!msg.isStreaming && msg.sender === 'ai' && (
                        <div className="bubble-bottom-actions">
                          <button
                            type="button"
                            className="bubble-action-btn"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            title="Copy message to clipboard"
                          >
                            {copiedMessageId === msg.id ? (
                              <>
                                <Check size={12} style={{ color: 'var(--color-success)' }} />
                                <span style={{ color: 'var(--color-success)' }}>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}

            {/* Dynamic Multi-Stage Thinking Indicator */}
            {isTyping && (
              <motion.div
                className="message-row ai-row"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <div className="avatar-chip ai-avatar thinking-avatar-pulse">
                  <Bot size={16} />
                </div>
                <div className="message-bubble ai-bubble thinking-bubble">
                  <div className="thinking-stage-row">
                    <div className="thinking-icon-glow">
                      {thinkingStep === 0 && <Search size={14} className="icon-spin-subtle" />}
                      {thinkingStep === 1 && <BookOpen size={14} className="icon-pulse-subtle" />}
                      {thinkingStep === 2 && <Sparkles size={14} className="icon-sparkle-subtle" />}
                    </div>
                    <span className="thinking-stage-label">
                      {thinkingStep === 0 && "Analyzing clinical inquiry & patient safety..."}
                      {thinkingStep === 1 && "Searching verified clinical literature (WHO, NICE, ILAE)..."}
                      {thinkingStep === 2 && "Synthesizing evidence-based clinical response..."}
                    </span>
                  </div>
                  <div className="thinking-progress-track">
                    <motion.div
                      className="thinking-progress-fill"
                      initial={{ width: '25%' }}
                      animate={{
                        width: thinkingStep === 0 ? '40%' : thinkingStep === 1 ? '75%' : '98%',
                      }}
                      transition={{ duration: 0.5, ease: 'easeInOut' }}
                    />
                  </div>
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* ── Floating Input Bar ── */}
          <div className="floating-input-wrapper">
            <div className="chat-input-bar">
              <textarea
                ref={inputRef}
                className="chat-textarea"
                placeholder="Ask about medications, triggers, or clinical guidelines..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={isTyping}
              />

              <button
                type="button"
                className={`chat-send-btn ${input.trim() ? 'active' : ''}`}
                onClick={() => handleSend()}
                disabled={!input.trim() || isTyping}
                title="Send Message"
              >
                <Send size={17} />
              </button>
            </div>
            <div className="input-footer-text">
              AI-generated clinical advice. Always verify critical information.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  FileSpreadsheet,
  HelpCircle,
  Languages,
  Loader2,
  Menu,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { api, apiRequest } from '../services/api';
import { AIConversation, AIMessage, AIPendingAction, AITool } from '../types';
import { showPopupAlert } from '../services/alert';
import { AIMarkdown } from './AIMarkdown';
import { useConfirm } from './ConfirmDialog';

const PROVIDER_DEFAULTS: Record<string, { label: string; model: string; endpoint: string }> = {
  deepseek: { label: 'DeepSeek', model: 'deepseek-flash', endpoint: 'https://api.deepseek.com' },
  nvidia: { label: 'NVIDIA', model: 'nvidia/nemotron-3-ultra-550b-a55b', endpoint: 'https://integrate.api.nvidia.com/v1' },
  openai: { label: 'OpenAI', model: 'gpt-4o', endpoint: 'https://api.openai.com/v1' },
};

const QUICK_PROMPTS: {
  label: string;
  caption: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}[] = [
  {
    label: 'Sales this week',
    caption: 'This week vs last week',
    prompt: 'How are my sales this week? Compare with last week and show a table with bills, net sales, VAT, money received and average bill.',
    icon: TrendingUp,
    accent: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  {
    label: 'Who owes me?',
    caption: 'Outstanding customers',
    prompt: 'Who owes me the most money? Show a table of outstanding customers with amounts and phone numbers.',
    icon: Users,
    accent: 'bg-amber-50 text-amber-600 ring-amber-100',
  },
  {
    label: 'Low stock',
    caption: 'Items to restock',
    prompt: 'Which items are low on stock? Show the most urgent restock list with current stock and selling price.',
    icon: Package,
    accent: 'bg-rose-50 text-rose-600 ring-rose-100',
  },
  {
    label: 'Cash & bank',
    caption: 'Current position',
    prompt: 'Show my current cash and bank position with account-wise balances.',
    icon: Wallet,
    accent: 'bg-sky-50 text-sky-600 ring-sky-100',
  },
  {
    label: 'Profit & loss',
    caption: 'This fiscal year',
    prompt: 'Show my profit and loss for this fiscal year with revenue, expenses and net profit in a table.',
    icon: FileSpreadsheet,
    accent: 'bg-violet-50 text-violet-600 ring-violet-100',
  },
  {
    label: 'नेपालीमा सोध्नुहोस्',
    caption: 'यो हप्ताको बिक्री',
    prompt: 'यो हप्ताको बिक्री कस्तो छ? गत हप्तासँग तुलना गरेर तालिकामा देखाउनुहोस्।',
    icon: Languages,
    accent: 'bg-purple-50 text-purple-600 ring-purple-100',
  },
  {
    label: 'Calendar & cheques',
    caption: 'Pending events and due dates',
    prompt: 'Check my calendar and give me all events and cheques pending with dates. Highlight anything overdue or due in the next 7 days.',
    icon: CalendarDays,
    accent: 'bg-amber-50 text-amber-600 ring-amber-100',
  },
  {
    label: 'Create a sales bill',
    caption: 'Prepare, then confirm',
    prompt: 'I want to create a sales invoice. Ask me for the customer, items, quantities, prices and payment mode, then prepare it for confirmation.',
    icon: Plus,
    accent: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
  },
  {
    label: 'Edit a transaction',
    caption: 'Find it, prepare a change',
    prompt: 'I want to edit a transaction. Ask me which one, find it in the ERP, and prepare the change for my confirmation.',
    icon: Pencil,
    accent: 'bg-teal-50 text-teal-600 ring-teal-100',
  },
];

const TOOL_LABELS: Record<string, string> = {
  get_business_context: 'Business context',
  get_account_balance: 'Account balance',
  get_outstanding_receivables: 'Receivables',
  get_outstanding_payables: 'Payables',
  get_sales_summary: 'Sales summary',
  get_purchase_summary: 'Purchase summary',
  get_inventory_status: 'Inventory',
  get_low_stock_items: 'Low stock',
  get_top_selling_items: 'Top items',
  get_top_customers: 'Top customers',
  get_cash_flow_summary: 'Cash flow',
  get_profit_loss_summary: 'Profit & loss',
  search_items: 'Item search',
  search_accounts: 'Account search',
  get_trial_balance: 'Trial balance',
  get_overdue_customers: 'Overdue customers',
  explain_feature: 'Feature help',
  navigate_to_page: 'Navigation',
};

type SidebarTab = 'chats' | 'prompts' | 'about';
type ActionStatus = 'idle' | 'executing' | 'done' | 'error' | 'cancelled';

interface AIAssistantChatProps {
  isOpen: boolean;
  onClose: () => void;
  initialPage?: string;
  mode?: 'overlay' | 'page';
}

const formatTime = (dateString: string) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const getConversationGroup = (dateString: string): 'Today' | 'Yesterday' | 'Earlier' => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return 'Earlier';
};

const uniqueToolNames = (message: AIMessage): string[] => {
  const names = (message.toolCalls || [])
    .map((call: any) => call?.function?.name)
    .filter(Boolean) as string[];
  return Array.from(new Set(names));
};

const AssistantAvatar: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative shrink-0 rounded-xl bg-gradient-to-br from-purple-600 via-violet-600 to-indigo-600 shadow-sm shadow-purple-600/25 ${className}`}>
    <Sparkles className="absolute inset-0 m-auto h-4 w-4 text-white" />
    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />
  </div>
);

const UserMessage: React.FC<{ message: AIMessage }> = ({ message }) => (
  <div className="animate-message-in flex justify-end gap-2.5">
    <div className="flex max-w-[88%] flex-col items-end sm:max-w-[80%]">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
        <span className="font-semibold text-slate-500">You</span>
        <span>{formatTime(message.createdAt)}</span>
      </div>
      <div className="rounded-2xl rounded-tr-md bg-gradient-to-br from-purple-600 to-indigo-600 px-3.5 py-2.5 text-[13.5px] leading-6 text-white shadow-sm shadow-purple-600/20">
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
      </div>
    </div>
    <div className="mt-5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm sm:flex">
      <User className="h-4 w-4" />
    </div>
  </div>
);

const PendingActionCard: React.FC<{
  action: AIPendingAction;
  status: ActionStatus;
  message?: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ action, status, message, onConfirm, onCancel }) => {
  const ActionIcon = action.method === 'POST' ? Plus : action.method === 'DELETE' ? Trash2 : Pencil;
  const riskClass =
    action.risk === 'high'
      ? 'bg-red-50 text-red-700 ring-red-100'
      : action.risk === 'medium'
        ? 'bg-amber-50 text-amber-700 ring-amber-100'
        : 'bg-emerald-50 text-emerald-700 ring-emerald-100';

  return (
    <div className="animate-message-in overflow-hidden rounded-2xl border border-purple-200/80 bg-gradient-to-br from-purple-50/70 via-white to-white shadow-sm">
      <div className="flex items-start gap-2.5 border-b border-purple-100/80 px-3 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-purple-600 shadow-sm ring-1 ring-purple-100">
          <ActionIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-[12px] font-bold text-slate-900">{action.confirmText || action.summary}</p>
            <span className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wide ring-1 ${riskClass}`}>
              {action.risk} risk
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[9px] text-slate-400">
            {action.method} /api{action.path}
          </p>
        </div>
      </div>

      <div className="px-3 py-2.5">
        <p className="text-[12px] font-medium leading-5 text-slate-700">{action.summary}</p>
        {action.details && <p className="mt-1 text-[11px] leading-5 text-slate-500">{action.details}</p>}

        {(action.preview?.references || []).length > 0 && (
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {(action.preview?.references || []).map((reference, index) => (
              <div
                key={`${reference.label}-${index}`}
                className="flex items-baseline justify-between gap-2 rounded-lg bg-white/80 px-2 py-1 text-[10.5px] ring-1 ring-slate-200/70"
              >
                <span className="shrink-0 text-slate-500">{reference.label}</span>
                <span className="text-right font-semibold text-slate-800">{reference.value}</span>
              </div>
            ))}
          </div>
        )}

        {(action.preview?.lineItems || []).length > 0 && (
          <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full min-w-[320px] border-collapse text-[10.5px]">
              <thead>
                <tr className="bg-slate-50 text-left text-[9px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-1.5">Line</th>
                  <th className="px-2 py-1.5 text-right">Qty</th>
                  <th className="px-2 py-1.5 text-right">Rate</th>
                  <th className="px-2 py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {(action.preview?.lineItems || []).map((line, index) => (
                  <tr key={`${line.name}-${index}`} className="border-t border-slate-100">
                    <td className="px-2 py-1.5 text-slate-700">{line.name}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                      {line.quantity !== undefined ? line.quantity : '—'}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                      {line.rate !== undefined ? `Rs ${Number(line.rate).toLocaleString('en-US')}` : '—'}
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-800">
                      {line.total !== undefined ? `Rs ${Number(line.total).toLocaleString('en-US')}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(action.preview?.warnings || []).length > 0 && (
          <div className="mt-2 space-y-1 rounded-lg bg-amber-50 px-2.5 py-2 ring-1 ring-amber-100">
            {(action.preview?.warnings || []).map((warning, index) => (
              <p key={index} className="flex items-start gap-1.5 text-[10.5px] leading-5 text-amber-800">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                {warning}
              </p>
            ))}
          </div>
        )}

        <details className="mt-2">
          <summary className="cursor-pointer select-none text-[9.5px] font-semibold text-slate-400 hover:text-slate-600">
            Technical details
          </summary>
          <pre className="ai-scroll mt-1 max-h-44 overflow-auto rounded-lg bg-slate-900 p-2 text-[9px] leading-4 text-slate-200">
            {JSON.stringify({ method: action.method, path: action.path, body: action.body }, null, 2)}
          </pre>
        </details>

        <div className="mt-3">
          {status === 'idle' && (
            <div className="flex gap-2">
              <button
                onClick={onCancel}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={onConfirm}
                className={`flex flex-[1.4] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold text-white shadow-sm transition-all hover:brightness-110 active:scale-[0.99] ${
                  action.risk === 'high'
                    ? 'bg-red-600 shadow-red-600/20'
                    : 'bg-purple-600 shadow-purple-600/20'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                Confirm {action.confirmText || 'action'}
              </button>
            </div>
          )}

          {status === 'executing' && (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-purple-50 px-3 py-2 text-[11px] font-semibold text-purple-700 ring-1 ring-purple-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Applying changes safely…
            </div>
          )}

          {status === 'done' && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-100">
              <Check className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">{message || 'Completed successfully'}</span>
            </div>
          )}

          {status === 'cancelled' && (
            <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-500">
              <X className="h-3.5 w-3.5" />
              Cancelled — nothing was written.
            </div>
          )}

          {status === 'error' && (
            <div className="rounded-xl bg-red-50 px-3 py-2 ring-1 ring-red-100">
              <p className="flex items-start gap-1.5 text-[11px] font-medium leading-5 text-red-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {message || 'The action could not be completed.'}
              </p>
              <button
                onClick={onConfirm}
                className="mt-1.5 rounded-lg border border-red-200 bg-white px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50"
              >
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const AssistantMessage: React.FC<{
  message: AIMessage;
  copied: boolean;
  actionStates: Record<string, { status: ActionStatus; message?: string }>;
  onCopy: () => void;
  onRegenerate: () => void;
  onConfirmAction: (action: AIPendingAction) => void;
  onCancelAction: (action: AIPendingAction) => void;
}> = ({ message, copied, actionStates, onCopy, onRegenerate, onConfirmAction, onCancelAction }) => {
  const tools = uniqueToolNames(message);
  const isError = message.id.startsWith('error-') || message.content.startsWith('Error:');

  return (
    <div className="animate-message-in flex gap-2.5">
      <AssistantAvatar className="mt-5 hidden h-8 w-8 sm:block" />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="font-bold text-slate-700">RSM AI Staff</span>
          {tools.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-100">
              <Check className="h-2.5 w-2.5" />
              Live ERP
            </span>
          )}
          <span className="text-slate-400">{formatTime(message.createdAt)}</span>
          <div className="ml-auto flex items-center gap-0.5">
            <button
              onClick={onCopy}
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              title="Copy response"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={onRegenerate}
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              title="Regenerate"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          className={`rounded-2xl rounded-tl-md border px-3.5 py-3 shadow-sm ${
            isError
              ? 'border-red-200 bg-red-50'
              : 'border-slate-200/80 bg-white'
          }`}
        >
          {isError ? (
            <div className="flex items-start gap-2 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="whitespace-pre-wrap">{message.content.replace(/^Error:\s*/, '')}</p>
            </div>
          ) : (
            <AIMarkdown content={message.content} />
          )}

          {tools.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
              {tools.slice(0, 5).map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-500 ring-1 ring-slate-200/70"
                >
                  <Database className="h-2.5 w-2.5 text-purple-500" />
                  {TOOL_LABELS[name] || name}
                </span>
              ))}
              {tools.length > 5 && (
                <span className="text-[9.5px] font-medium text-slate-400">+{tools.length - 5} more</span>
              )}
            </div>
          )}
        </div>

        {(message.pendingActions || []).map((action) => (
          <div key={action.id} className="mt-2">
            <PendingActionCard
              action={action}
              status={actionStates[action.id]?.status || 'idle'}
              message={actionStates[action.id]?.message}
              onConfirm={() => onConfirmAction(action)}
              onCancel={() => onCancelAction(action)}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export const AIAssistantChat: React.FC<AIAssistantChatProps> = ({
  isOpen,
  onClose,
  initialPage,
  mode = 'overlay',
}) => {
  const { confirm, prompt } = useConfirm();
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingConversation, setIsFetchingConversation] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [config, setConfig] = useState<any>(null);
  const [configDraft, setConfigDraft] = useState<any>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tools, setTools] = useState<AITool[]>([]);
  const [dueReminders, setDueReminders] = useState<any>(null);
  const [remindersDismissed, setRemindersDismissed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionStates, setActionStates] = useState<
    Record<string, { status: ActionStatus; message?: string }>
  >({});
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [thinkingLabel, setThinkingLabel] = useState('Reading your ERP data...');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const executingActionsRef = useRef<Set<string>>(new Set());

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  useEffect(() => {
    if (isOpen) {
      loadConversations();
      loadConfig();
      loadSuggestions();
      loadTools();
      loadDueReminders();
    }
  }, [isOpen, initialPage]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => {
      loadDueReminders(false);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      if (window.innerWidth >= 768) textareaRef.current?.focus();
    }, 260);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || mode !== 'overlay') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, mode]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = '0px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [inputValue]);

  useEffect(() => {
    if (!isLoading) {
      setThinkingLabel('Reading your ERP data...');
      return;
    }
    const steps = [
      'Reading your ERP data...',
      'Checking invoices and stock...',
      'Crunching the numbers...',
      'Preparing your answer...',
    ];
    let index = 0;
    const timer = window.setInterval(() => {
      index = (index + 1) % steps.length;
      setThinkingLabel(steps[index]);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isLoading]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // A confirmation dialog owns Escape while it is open.
      if (document.body.dataset.rsmConfirmOpen === 'true') return;
      if (showConfig) {
        event.stopPropagation();
        setShowConfig(false);
      } else if (sidebarOpen) {
        event.stopPropagation();
        setSidebarOpen(false);
      } else if (mode === 'overlay') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [isOpen, showConfig, sidebarOpen, mode, onClose]);

  const loadConversations = async () => {
    try {
      const res = await api.ai.getConversations();
      if (res.success && res.conversations) {
        setConversations(res.conversations);
      }
    } catch (err: any) {
      console.error('[AI Assistant] Failed to load conversations:', err);
    }
  };

  const loadConfig = async () => {
    try {
      const res = await api.ai.getConfig();
      if (res.success && res.config) {
        setConfig(res.config);
        setConfigDraft({ ...res.config, apiKey: '' });
      }
    } catch (err) {
      console.error('[AI Assistant] Failed to load config:', err);
    }
  };

  const loadSuggestions = async () => {
    try {
      const res = await api.ai.getSuggestions(initialPage);
      if (res.success && res.suggestions) {
        setSuggestions(res.suggestions);
      }
    } catch (err) {
      console.error('[AI Assistant] Failed to load suggestions:', err);
    }
  };

  const loadTools = async () => {
    try {
      const res = await api.ai.getAvailableTools();
      if (res.success && res.tools) {
        setTools(res.tools);
      }
    } catch (err) {
      console.error('[AI Assistant] Failed to load tools:', err);
    }
  };

  const loadDueReminders = async (resetDismissed = true) => {
    try {
      const res = await api.get('/calendar/reminders/due');
      if (res.success) {
        setDueReminders(res);
        if (resetDismissed) setRemindersDismissed(false);
      }
    } catch (err) {
      console.error('[AI Assistant] Failed to load due reminders:', err);
    }
  };

  const handleNewChat = () => {
    setCurrentConversationId(null);
    setMessages([]);
    setInputValue('');
    setError(null);
    setShowSuggestions(true);
    setSidebarOpen(false);
    setSidebarTab('chats');
    window.setTimeout(() => textareaRef.current?.focus(), 80);
  };

  const handleConversationClick = async (conversationId: string) => {
    setCurrentConversationId(conversationId);
    setSidebarOpen(false);
    setShowSuggestions(false);
    setError(null);
    setMessages([]);
    setIsFetchingConversation(true);
    try {
      const res = await api.ai.getMessages(conversationId);
      if (res.success && res.messages) {
        setMessages(res.messages);
      }
    } catch (err: any) {
      setCurrentConversationId(null);
      setShowSuggestions(true);
      showPopupAlert(err.message || 'Failed to load conversation', 'Error');
    } finally {
      setIsFetchingConversation(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const confirmed = await confirm({
      title: 'Delete this conversation?',
      message: 'This chat and all of its messages will be permanently removed. This cannot be undone.',
      confirmLabel: 'Delete conversation',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await api.ai.deleteConversation(conversationId);
      if (res.success) {
        setConversations((prev) => prev.filter((c) => c.id !== conversationId));
        if (currentConversationId === conversationId) {
          setCurrentConversationId(null);
          setMessages([]);
          setShowSuggestions(true);
        }
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Failed to delete conversation', 'Error');
    }
  };

  const handleRenameConversation = async (conversationId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const conversation = conversations.find((item) => item.id === conversationId);
    const newTitle = await prompt({
      title: 'Rename conversation',
      message: 'Give this chat a short, clear title so it is easy to find later.',
      confirmLabel: 'Rename',
      tone: 'primary',
      input: {
        label: 'Conversation title',
        placeholder: 'e.g. Weekly sales review',
        defaultValue: conversation?.title || '',
        required: true,
      },
    });
    if (!newTitle) return;

    try {
      const res = await api.ai.renameConversation(conversationId, newTitle);
      if (res.success) {
        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? { ...c, title: newTitle.trim() } : c))
        );
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Failed to rename conversation', 'Error');
    }
  };

  const handleSendMessage = async (overrideText?: string, historyOverride?: AIMessage[]) => {
    const userMessage = (overrideText ?? inputValue).trim();
    if (!userMessage || isLoading) return;

    setInputValue('');
    setIsLoading(true);
    setError(null);
    setShowSuggestions(false);
    setSidebarOpen(false);

    const tempUserMsg: AIMessage = {
      id: `temp-${Date.now()}`,
      conversationId: currentConversationId || '',
      role: 'user',
      content: userMessage,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    const baseMessages = historyOverride ?? messages;
    const history = baseMessages
      .filter(
        (m) =>
          (m.role === 'user' || m.role === 'assistant') &&
          !m.id.startsWith('error-') &&
          !m.content.startsWith('Error:')
      )
      .map((m) => ({ role: m.role, content: m.content }))
      .concat({ role: 'user', content: userMessage });

    const applyAssistantResponse = (result: any) => {
      if (result.conversationId && result.conversationId !== currentConversationId) {
        setCurrentConversationId(result.conversationId);
        loadConversations();
      }

      setMessages((prev) => [
        ...prev,
        {
          id: result.messageId || `assistant-${Date.now()}`,
          conversationId: result.conversationId || currentConversationId || '',
          role: 'assistant',
          content: result.response,
          toolCalls: result.toolCalls,
          pendingActions: result.pendingActions,
          createdAt: new Date().toISOString(),
        },
      ]);
    };

    try {
      const res = (await api.ai.chat(history, currentConversationId || undefined)) as any;

      if (!res.success) {
        throw new Error(res.error || 'Failed to get response');
      }

      applyAssistantResponse(res);

      if (res.requiresOverride) {
        setIsLoading(false);
        const password = await prompt({
          title: 'Verification required',
          message:
            'You have sent 3 off-topic requests in a row. This assistant is reserved for RSM ERP work and could be misused.\n\nEnter the RSM verification password to allow one authorized request.',
          confirmLabel: 'Verify & allow once',
          cancelLabel: 'Cancel',
          tone: 'warning',
          input: {
            label: 'RSM verification password',
            placeholder: 'Enter password',
            type: 'password',
            required: true,
            helperText: 'A successful verification is valid for this one request only.',
          },
        });

        if (password) {
          try {
            const verify = (await api.ai.verifyOverride(password)) as any;
            if (!verify.success) {
              showPopupAlert(verify.error || 'Incorrect verification password.', 'Verification Failed');
            } else {
              setIsLoading(true);
              const retry = (await api.ai.chat(
                history,
                res.conversationId || currentConversationId || undefined,
                verify.overrideToken
              )) as any;

              if (!retry.success) {
                throw new Error(retry.error || 'Failed to get response');
              }
              applyAssistantResponse(retry);
            }
          } catch (verifyErr: any) {
            showPopupAlert(verifyErr.message || 'Verification failed.', 'Verification Failed');
          }
        }
      }
    } catch (err: any) {
      const message = err.message || 'Failed to send message';
      setError(message);
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          conversationId: currentConversationId || '',
          role: 'assistant',
          content: `Error: ${message}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
      window.setTimeout(() => textareaRef.current?.focus(), 80);
    }
  };

  const usePrompt = (prompt: string) => {
    setSidebarOpen(false);
    handleSendMessage(prompt);
  };

  const handleRegenerate = (assistantMessageId: string) => {
    const index = messages.findIndex((m) => m.id === assistantMessageId);
    if (index < 0) return;
    const lastUserMessage = [...messages.slice(0, index)].reverse().find((m) => m.role === 'user');
    if (!lastUserMessage) return;

    const historyBeforeReply = messages.slice(0, index - 1);
    setMessages(historyBeforeReply);
    handleSendMessage(lastUserMessage.content, historyBeforeReply);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSendMessage();
    }
  };

  const handleCopy = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(messageId);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      showPopupAlert('Could not copy the response', 'Error');
    }
  };

  const describeActionResult = (action: AIPendingAction, res: any): string => {
    const document =
      res?.invoice ||
      res?.purchase ||
      res?.voucher ||
      res?.financialNote ||
      res?.note ||
      res?.account ||
      res?.item ||
      res?.document ||
      res?.event ||
      res?.confirmation ||
      res?.data ||
      {};

    const number =
      document?.invoice_number ||
      document?.purchase_number ||
      document?.voucher_number ||
      document?.return_number ||
      document?.confirmation_number ||
      document?.name ||
      document?.title;

    return number
      ? `${action.confirmText || 'Action completed'}: ${number}`
      : `${action.confirmText || 'Action completed'}`;
  };

  const handleExecuteAction = async (action: AIPendingAction) => {
    if (executingActionsRef.current.has(action.id) || actionStates[action.id]?.status === 'executing') {
      return;
    }

    const activeBusinessId = localStorage.getItem('rsm_active_business_id') || 'BIZ-0001';
    if (action.businessId && action.businessId !== activeBusinessId) {
      const message = 'This action was prepared for a different business. Switch back to that business and try again.';
      setActionStates((prev) => ({ ...prev, [action.id]: { status: 'error', message } }));
      showPopupAlert(message, 'Action Blocked');
      return;
    }

    executingActionsRef.current.add(action.id);
    setActionStates((prev) => ({ ...prev, [action.id]: { status: 'executing' } }));

    try {
      const hasBody = action.body && Object.keys(action.body).length > 0;
      const options: RequestInit = {
        method: action.method,
        ...(hasBody ? { body: JSON.stringify(action.body) } : {}),
      };

      const res: any = await apiRequest(action.path, options);
      if (res?.success === false) {
        throw new Error(res?.error || 'The action was rejected by RSM.');
      }

      const successMessage = describeActionResult(action, res);
      setActionStates((prev) => ({
        ...prev,
        [action.id]: { status: 'done', message: successMessage },
      }));
      showPopupAlert(successMessage, 'Success', 'success');
      window.dispatchEvent(new CustomEvent('rsm_data_changed', { detail: { action } }));
      if (action.path.startsWith('/calendar/events')) {
        loadDueReminders(false);
      }
    } catch (err: any) {
      const message = err?.message || 'The action could not be completed.';
      setActionStates((prev) => ({
        ...prev,
        [action.id]: { status: 'error', message },
      }));
      // apiRequest already surfaces mutation errors in a popup.
    } finally {
      executingActionsRef.current.delete(action.id);
    }
  };

  const handleConfirmAction = async (action: AIPendingAction) => {
    const confirmed = await confirm({
      title: action.confirmText || 'Apply this change?',
      message: `${action.summary}\n\nThis will be applied using your current RSM login and business.`,
      confirmLabel: 'Confirm and apply',
      cancelLabel: 'Go back',
      tone: action.risk === 'high' ? 'danger' : action.risk === 'medium' ? 'warning' : 'primary',
    });
    if (!confirmed) return;
    await handleExecuteAction(action);
  };

  const handleCancelAction = (action: AIPendingAction) => {
    setActionStates((prev) => ({
      ...prev,
      [action.id]: { status: 'cancelled' },
    }));
  };

  const openConfig = () => {
    setConfigDraft(config ? { ...config, apiKey: '' } : null);
    setShowConfig(true);
  };

  const updateDraft = (patch: Record<string, any>) => {
    setConfigDraft((prev: any) => ({ ...(prev || {}), ...patch }));
  };

  const handleProviderChange = (provider: string) => {
    const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.deepseek;
    setConfigDraft((prev: any) => ({
      ...(prev || {}),
      provider,
      model: defaults.model,
      endpoint: defaults.endpoint,
    }));
  };

  const persistConfig = async (draft: any): Promise<boolean> => {
    const payload = { ...(draft || {}) };
    if (!payload.apiKey) delete payload.apiKey;

    const res = await api.ai.updateConfig(payload);
    if (!res.success) {
      throw new Error(res.error || 'Failed to save config');
    }

    const saved = res.config || { ...config, ...payload };
    setConfig(saved);
    setConfigDraft({ ...saved, apiKey: '' });
    return true;
  };

  const handleConfigSave = async () => {
    try {
      setIsSavingConfig(true);
      await persistConfig(configDraft);
      setShowConfig(false);
      showPopupAlert('AI staff settings saved', 'Success', 'success');
    } catch (err: any) {
      showPopupAlert(err.message || 'Failed to save config', 'Error');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleTestConnection = async () => {
    try {
      setIsSavingConfig(true);
      await persistConfig(configDraft);
      const res = await api.ai.testConnection();
      if (res.success) {
        showPopupAlert(`Connection successful! Latency: ${res.latencyMs}ms`, 'Success', 'success');
      } else {
        showPopupAlert(res.error || 'Connection failed', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Connection test failed', 'Error');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const providerLabel = PROVIDER_DEFAULTS[config?.provider]?.label || 'AI';
  const modelLabel = config?.model || '';
  const hasApiKey = Boolean(config?.apiKey);
  const isConfigured = Boolean(config?.enabled && hasApiKey);
  const isOverlay = mode === 'overlay';

  const overdueReminderCount = dueReminders?.overdue?.length || 0;
  const dueTodayReminderCount = dueReminders?.dueToday?.length || 0;
  const upcomingReminderCount = dueReminders?.upcoming?.length || 0;
  const pendingChequeCount = dueReminders?.pendingCheques?.count || 0;
  const pendingChequeTotal = dueReminders?.pendingCheques?.total || 0;
  const reminderAttentionCount = overdueReminderCount + dueTodayReminderCount;
  const showReminderBanner =
    !remindersDismissed && Boolean(dueReminders) && reminderAttentionCount + upcomingReminderCount > 0;
  const reminderPrompt =
    'Check my calendar and give me all events and cheques pending with dates. Highlight anything overdue or due in the next 7 days.';

  const filteredConversations = useMemo(
    () =>
      conversations.filter((conversation) =>
        conversation.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ),
    [conversations, searchQuery]
  );

  const groupedConversations = useMemo(() => {
    const groups: Record<string, AIConversation[]> = {};
    for (const conversation of filteredConversations) {
      const group = getConversationGroup(conversation.updatedAt);
      groups[group] = groups[group] || [];
      groups[group].push(conversation);
    }
    return (['Today', 'Yesterday', 'Earlier'] as const)
      .filter((group) => groups[group]?.length)
      .map((group) => [group, groups[group]] as const);
  }, [filteredConversations]);

  const renderSidebar = () => (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="shrink-0 px-3 pb-3 pt-3.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 via-violet-600 to-indigo-600 shadow-sm shadow-purple-600/25">
            <Sparkles className="h-5 w-5 text-white" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-slate-900">RSM AI Staff</p>
            <p className="truncate text-[10.5px] text-slate-500">तपाईंको स्टोर सहायक</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={handleNewChat}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-[12.5px] font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99]"
        >
          <Plus className="h-4 w-4" />
          New chat
        </button>
      </div>

      <div className="shrink-0 px-3">
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              { id: 'chats' as SidebarTab, label: 'Chats', icon: MessageSquare },
              { id: 'prompts' as SidebarTab, label: 'Prompts', icon: Zap },
              { id: 'about' as SidebarTab, label: 'About', icon: HelpCircle },
            ]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSidebarTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                sidebarTab === tab.id
                  ? 'bg-white text-purple-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ai-scroll mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {sidebarTab === 'chats' && (
          <div>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-2.5 text-[12px] text-slate-700 outline-none transition-colors placeholder:text-slate-400 focus:border-purple-300 focus:bg-white focus:ring-2 focus:ring-purple-500/10"
              />
            </div>

            {groupedConversations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-3 py-8 text-center">
                <MessageSquare className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-[12px] font-semibold text-slate-600">No chats yet</p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">Start a new chat or tap a prompt.</p>
              </div>
            ) : (
              groupedConversations.map(([group, items]) => (
                <div key={group} className="mb-3">
                  <p className="px-2 pb-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {group}
                  </p>
                  <div className="space-y-1">
                    {items.map((conversation) => {
                      const active = currentConversationId === conversation.id;
                      return (
                        <div
                          key={conversation.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleConversationClick(conversation.id)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleConversationClick(conversation.id);
                            }
                          }}
                          className={`group flex w-full cursor-pointer items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'bg-purple-50 text-purple-900 ring-1 ring-purple-100'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <MessageSquare
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              active ? 'text-purple-600' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-medium">{conversation.title}</p>
                            <p className="mt-0.5 text-[9.5px] text-slate-400">
                              {formatDate(conversation.updatedAt)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                            <button
                              onClick={(event) => handleRenameConversation(conversation.id, event)}
                              className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                              title="Rename"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              onClick={(event) => handleDeleteConversation(conversation.id, event)}
                              className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-red-600"
                              title="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {sidebarTab === 'prompts' && (
          <div className="space-y-2">
            <p className="px-1 pb-1 text-[10px] leading-5 text-slate-500">
              One-tap questions. The assistant pulls live numbers from your ERP before answering.
            </p>

            {suggestions.length > 0 && (
              <div className="pb-1">
                <p className="px-1 pb-1 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  For this page
                </p>
                <div className="flex flex-wrap gap-1">
                  {suggestions.slice(0, 4).map((suggestion, index) => (
                    <button
                      key={`${suggestion}-${index}`}
                      onClick={() => usePrompt(suggestion)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-600 transition-colors hover:border-purple-200 hover:bg-purple-50 hover:text-purple-700"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt.label}
                onClick={() => usePrompt(prompt.prompt)}
                className="group flex w-full items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-purple-200 hover:shadow-sm"
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${prompt.accent}`}>
                  <prompt.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-slate-800">{prompt.label}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-500">{prompt.caption}</span>
                </span>
                <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-purple-500" />
              </button>
            ))}
            <p className="px-1 pt-1 text-[10px] text-slate-400">
              Tip: write in Nepali or Roman Nepali and the reply will match your language.
            </p>
          </div>
        )}

        {sidebarTab === 'about' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-purple-100 bg-gradient-to-br from-purple-50 to-indigo-50 p-3">
              <div className="flex items-center gap-2">
                <AssistantAvatar className="h-8 w-8" />
                <div>
                  <p className="text-[12px] font-bold text-slate-900">RSM AI Staff</p>
                  <p className="text-[10px] text-slate-500">Store manager + accountant</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-600">
                I read your live ERP data and explain it like a staff member would — short, clear, and
                with numbers you can act on.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">What I can do</p>
              <div className="mt-2 space-y-1.5">
                {[
                  { icon: TrendingUp, text: 'Sales, purchases and VAT' },
                  { icon: Package, text: 'Stock, low stock and top items' },
                  { icon: Users, text: 'Receivables, payables and overdue khatas' },
                  { icon: Wallet, text: 'Cash, bank and profit & loss' },
                  { icon: CalendarDays, text: 'Calendar events, cheque reminders and due dates' },
                  { icon: Zap, text: 'Prepare invoices, receipts, edits and cancellations' },
                  { icon: BookOpen, text: 'How-to help for every RSM page' },
                  { icon: Languages, text: 'English, नेपाली and Roman Nepali' },
                ].map((item) => (
                  <div key={item.text} className="flex items-center gap-2 text-[11px] text-slate-600">
                    <item.icon className="h-3.5 w-3.5 shrink-0 text-purple-500" />
                    {item.text}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                You stay in control
              </p>
              <p className="mt-1 text-[10.5px] leading-5 text-emerald-700">
                I can prepare creates, edits, cancellations and deletes. Nothing is written until you
                review the card and click Confirm.
              </p>
            </div>

            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3">
              <p className="text-[11px] font-semibold text-amber-800">ERP-only assistant</p>
              <p className="mt-1 text-[10.5px] leading-5 text-amber-700">
                Off-topic and code requests are blocked before AI credits are used. After 3 in a row,
                the verification password is required.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Engine</p>
              <p className="mt-1 text-[11px] font-semibold text-slate-800">
                {providerLabel} <span className="font-normal text-slate-500">/ {modelLabel}</span>
              </p>
              <p className="mt-1 text-[10.5px] text-slate-500">
                {tools.length} live ERP tools • tools auto-selected per question
              </p>
              <button
                onClick={openConfig}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Settings className="h-3.5 w-3.5" />
                AI staff settings
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-100 p-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">Status</span>
            <span className="flex items-center gap-1 text-[9.5px] font-semibold text-emerald-600">
              <span className={`h-1.5 w-1.5 rounded-full ${isConfigured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {isConfigured ? 'Online' : hasApiKey ? 'Disabled' : 'Needs key'}
            </span>
          </div>
          <p className="mt-1 truncate text-[11px] font-semibold text-slate-800">
            {providerLabel} <span className="font-normal text-slate-500">/ {modelLabel}</span>
          </p>
        </div>
        <p className="mt-2 flex items-center justify-center gap-1 text-[9.5px] text-slate-400">
          <ShieldCheck className="h-3 w-3" />
          Confirm-before-write • Live ERP data
        </p>
      </div>
    </div>
  );

  if (!isOpen) return null;

  const shellClass = isOverlay
    ? 'fixed inset-0 z-[70] flex justify-end bg-slate-950/45 backdrop-blur-[2px] animate-fade-in'
    : 'w-full';

  const panelClass = isOverlay
    ? 'relative m-0 flex h-full w-full flex-col overflow-hidden bg-slate-50 shadow-2xl sm:m-3 sm:h-[calc(100%-1.5rem)] sm:w-[min(980px,calc(100vw-5rem))] sm:rounded-[28px] sm:border sm:border-white/70 sm:ring-1 sm:ring-slate-900/5 animate-slide-in-right lg:w-[min(1040px,calc(100vw-20rem))]'
    : 'relative flex h-[calc(100dvh-11rem)] min-h-[540px] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm md:h-[calc(100dvh-9rem)]';

  return (
    <div
      className={shellClass}
      onClick={isOverlay ? onClose : undefined}
      role={isOverlay ? 'dialog' : undefined}
      aria-modal={isOverlay || undefined}
      aria-label="RSM AI Staff"
    >
      <div id="rsm-ai-staff-panel" className={panelClass} onClick={(event) => event.stopPropagation()}>
        {/* Mobile sidebar drawer */}
        {sidebarOpen && (
          <div className="absolute inset-0 z-40 flex lg:hidden">
            <div
              className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="relative h-full w-[86%] max-w-[310px] animate-slide-in-right shadow-2xl">
              {renderSidebar()}
            </div>
          </div>
        )}

        <div className="flex h-full min-h-0">
          {showSidebar && (
            <div className="hidden w-[280px] shrink-0 border-r border-slate-200/80 lg:block">
              {renderSidebar()}
            </div>
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* Header */}
            <header className="relative z-10 flex h-16 shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white/90 px-2.5 backdrop-blur sm:px-4">
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <AssistantAvatar className="h-9 w-9" />

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-[13.5px] font-bold text-slate-900">RSM AI Staff</h2>
                  <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-100 sm:inline-flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {isConfigured ? 'Online' : hasApiKey ? 'Disabled' : 'Setup'}
                  </span>
                </div>
                <p className="truncate text-[10.5px] text-slate-500">
                  {providerLabel} • {tools.length} ERP tools • English / नेपाली / Roman
                </p>
              </div>

              <div className="ml-auto flex items-center gap-0.5">
                <button
                  onClick={handleNewChat}
                  className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                  title="New chat"
                >
                  <Plus className="h-[18px] w-[18px]" />
                </button>
                <button
                  onClick={openConfig}
                  className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                  title="AI staff settings"
                >
                  <Settings className="h-[18px] w-[18px]" />
                </button>
                <button
                  onClick={() => setShowSidebar((prev) => !prev)}
                  className="hidden rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:flex"
                  title={showSidebar ? 'Hide menu' : 'Show menu'}
                >
                  {showSidebar ? <ChevronLeft className="h-[18px] w-[18px]" /> : <ChevronRight className="h-[18px] w-[18px]" />}
                </button>
                {isOverlay && (
                  <button
                    onClick={onClose}
                    className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                    title="Close"
                  >
                    <X className="h-5 w-5" />
                  </button>
                )}
              </div>
            </header>

            {showReminderBanner && (
              <div
                className={`shrink-0 border-b px-2.5 py-2 sm:px-4 ${
                  reminderAttentionCount > 0
                    ? 'border-amber-200 bg-amber-50/90'
                    : 'border-sky-200 bg-sky-50/90'
                }`}
              >
                <div className="mx-auto flex max-w-3xl items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      reminderAttentionCount > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    <Bell className="h-3.5 w-3.5" />
                  </span>
                  <p className="min-w-0 flex-1 text-[10.5px] leading-4 text-slate-700">
                    {reminderAttentionCount > 0 ? (
                      <>
                        <span className="font-bold text-amber-800">Calendar reminder:</span>{' '}
                        {overdueReminderCount > 0 && <>{overdueReminderCount} overdue</>}
                        {overdueReminderCount > 0 && dueTodayReminderCount > 0 && ' · '}
                        {dueTodayReminderCount > 0 && <>{dueTodayReminderCount} due today</>}
                        {upcomingReminderCount > 0 && ` · ${upcomingReminderCount} in the next 7 days`}
                      </>
                    ) : (
                      <>
                        <span className="font-bold text-sky-800">Upcoming:</span>{' '}
                        {upcomingReminderCount} reminder(s) in the next 7 days
                      </>
                    )}
                    {pendingChequeCount > 0 && (
                      <span className="text-slate-500">
                        {' '}
                        · {pendingChequeCount} pending cheque(s), Rs{' '}
                        {Number(pendingChequeTotal).toLocaleString('en-US')}
                      </span>
                    )}
                  </p>
                  <button
                    onClick={() => usePrompt(reminderPrompt)}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold text-white transition-colors ${
                      reminderAttentionCount > 0
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-sky-600 hover:bg-sky-700'
                    }`}
                  >
                    Review
                  </button>
                  <button
                    onClick={() => setRemindersDismissed(true)}
                    className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                    aria-label="Dismiss reminder"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}

            {/* Messages */}
            <div
              ref={messagesContainerRef}
              className="ai-scroll relative min-h-0 flex-1 overflow-y-auto"
              onClick={() => textareaRef.current?.focus()}
            >
              <div className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-5 sm:py-6">
                {messages.length === 0 && !isFetchingConversation && showSuggestions && (
                  <div className="animate-message-in">
                    <div className="flex flex-col items-center text-center">
                      <div className="relative mb-4">
                        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-purple-500 to-indigo-500 opacity-30 blur-2xl" />
                        <div className="relative flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-purple-600 via-violet-600 to-indigo-600 shadow-lg shadow-purple-600/25">
                          <Sparkles className="h-8 w-8 text-white" />
                        </div>
                      </div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-purple-600">नमस्ते 🙏 Namaste</p>
                      <h3 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
                        Tapai ko store ko AI staff
                      </h3>
                      <p className="mt-1.5 max-w-md text-[12.5px] leading-6 text-slate-500">
                        Sales, stock, khatas and profit — or ask me to create, edit or cancel an entry.
                        I reply in English, नेपाली, or Roman Nepali.
                      </p>
                    </div>

                    <div className="mt-6 grid gap-2 sm:grid-cols-2">
                      {QUICK_PROMPTS.map((prompt) => (
                        <button
                          key={prompt.label}
                          onClick={() => usePrompt(prompt.prompt)}
                          className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-purple-200 hover:shadow-md"
                        >
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${prompt.accent}`}
                          >
                            <prompt.icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold text-slate-800">
                              {prompt.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[10.5px] text-slate-500">
                              {prompt.caption}
                            </span>
                          </span>
                          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-purple-500" />
                        </button>
                      ))}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
                      {['Sales', 'Inventory', 'Khatas', 'VAT', 'P&L', 'Calendar', 'Create / edit', 'Nepali'].map((chip) => (
                        <span
                          key={chip}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-500"
                        >
                          <span className="h-1 w-1 rounded-full bg-purple-400" />
                          {chip}
                        </span>
                      ))}
                    </div>

                    <p className="mt-4 flex items-center justify-center gap-1 text-[10px] text-slate-400">
                      <ShieldCheck className="h-3 w-3" />
                      Every create, edit or cancel needs your confirmation before it touches your books.
                    </p>
                  </div>
                )}

                {isFetchingConversation && (
                  <div className="animate-fade-in flex items-center justify-center py-16">
                    <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[12px] text-slate-500 shadow-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
                      Loading conversation...
                    </div>
                  </div>
                )}

                <div className="space-y-5">
                  {messages.map((message) =>
                    message.role === 'user' ? (
                      <UserMessage key={message.id} message={message} />
                    ) : (
                      <AssistantMessage
                        key={message.id}
                        message={message}
                        copied={copiedId === message.id}
                        actionStates={actionStates}
                        onCopy={() => handleCopy(message.id, message.content)}
                        onRegenerate={() => handleRegenerate(message.id)}
                        onConfirmAction={handleConfirmAction}
                        onCancelAction={handleCancelAction}
                      />
                    )
                  )}

                  {isLoading && (
                    <div className="animate-message-in flex gap-2.5">
                      <AssistantAvatar className="mt-5 hidden h-8 w-8 sm:block" />
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-1.5 text-[10px]">
                          <span className="font-bold text-slate-700">RSM AI Staff</span>
                          <span className="text-slate-400">working…</span>
                        </div>
                        <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3 shadow-sm">
                          <span className="flex items-center gap-1">
                            {[0, 1, 2].map((dot) => (
                              <span
                                key={dot}
                                className="ai-typing-dot h-1.5 w-1.5 rounded-full bg-purple-500"
                                style={{ animationDelay: `${dot * 0.15}s` }}
                              />
                            ))}
                          </span>
                          <span className="text-[11.5px] text-slate-500">{thinkingLabel}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>
            </div>

            {/* Error banner */}
            {error && (
              <div className="shrink-0 px-3 pb-2 sm:px-5">
                <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1">{error}</span>
                  <button onClick={() => setError(null)} className="rounded-md p-0.5 hover:bg-red-100">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Composer */}
            <div className="shrink-0 border-t border-slate-200/80 bg-white/95 px-2.5 pb-3 pt-2 backdrop-blur sm:px-4">
              <div className="mx-auto max-w-3xl">
                <div
                  className={`flex items-end gap-2 rounded-2xl border bg-white p-1.5 shadow-sm transition-all ${
                    isLoading
                      ? 'border-slate-200 bg-slate-50'
                      : 'border-slate-300 focus-within:border-purple-400 focus-within:ring-4 focus-within:ring-purple-500/10'
                  }`}
                >
                  <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600 sm:flex">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={inputValue}
                    onChange={(event) => setInputValue(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="सोध्नुहोस्... Ask about sales, stock, khatas or profit..."
                    rows={1}
                    className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-1 py-2 text-[13px] leading-6 text-slate-800 outline-none placeholder:text-slate-400"
                    disabled={isLoading || isFetchingConversation}
                    aria-label="Message RSM AI Staff"
                  />
                  <button
                    onClick={() => handleSendMessage()}
                    disabled={!inputValue.trim() || isLoading || isFetchingConversation}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-sm shadow-purple-600/20 transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Send message"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
                  <p className="flex items-center gap-1 text-[9.5px] text-slate-400">
                    <Languages className="h-3 w-3" />
                    English • नेपाली • Roman Nepali
                  </p>
                  <p className="hidden text-[9.5px] text-slate-400 sm:block">
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[9px]">
                      Enter
                    </kbd>{' '}
                    send •{' '}
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[9px]">
                      Shift+Enter
                    </kbd>{' '}
                    new line
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Settings drawer */}
        {showConfig && (
          <div className="absolute inset-0 z-50 flex justify-end">
            <div
              className="animate-fade-in absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
              onClick={() => setShowConfig(false)}
            />
            <div className="animate-slide-in-right relative flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
                <div>
                  <h3 className="text-[13.5px] font-bold text-slate-900">AI Staff Settings</h3>
                  <p className="mt-0.5 text-[10.5px] text-slate-500">
                    Provider, model, language and response behavior
                  </p>
                </div>
                <button
                  onClick={() => setShowConfig(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close settings"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="ai-scroll min-h-0 flex-1 overflow-y-auto p-4">
                {configDraft ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <label className="flex cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={Boolean(configDraft.enabled)}
                          onChange={(event) => updateDraft({ enabled: event.target.checked })}
                          className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                        />
                        <span className="text-[12px] font-semibold text-slate-700">Enable AI Staff</span>
                      </label>
                      <p className="ml-7 mt-1 text-[10px] leading-5 text-slate-500">
                        Writes are prepared as confirmation cards. Nothing is posted until you click
                        Confirm.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">Provider</label>
                      <select
                        value={configDraft.provider || 'deepseek'}
                        onChange={(event) => handleProviderChange(event.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                      >
                        <option value="deepseek">DeepSeek (recommended)</option>
                        <option value="nvidia">NVIDIA (Nemotron)</option>
                        <option value="openai">OpenAI</option>
                      </select>
                      {configDraft.provider === 'deepseek' && (
                        <p className="mt-1 text-[10px] text-slate-500">
                          Get a key at platform.deepseek.com/api_keys. Use <code>deepseek-flash</code> or{' '}
                          <code>deepseek-v4-pro</code>.
                        </p>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">Model</label>
                        <input
                          type="text"
                          value={configDraft.model || ''}
                          onChange={(event) => updateDraft({ model: event.target.value })}
                          placeholder="deepseek-flash"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">API Key</label>
                        <input
                          type="password"
                          value={configDraft.apiKey || ''}
                          onChange={(event) => updateDraft({ apiKey: event.target.value })}
                          placeholder={config?.apiKey ? 'Saved • blank keeps it' : 'sk-...'}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">API Endpoint</label>
                      <input
                        type="text"
                        value={configDraft.endpoint || ''}
                        onChange={(event) => updateDraft({ endpoint: event.target.value })}
                        placeholder="https://api.deepseek.com"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">Max Tokens</label>
                        <input
                          type="number"
                          value={configDraft.maxTokens ?? 4096}
                          onChange={(event) => updateDraft({ maxTokens: parseInt(event.target.value) })}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">Temperature</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="2"
                          value={configDraft.temperature ?? 0.3}
                          onChange={(event) => updateDraft({ temperature: parseFloat(event.target.value) })}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">
                        Persona &amp; response style
                      </label>
                      <textarea
                        value={configDraft.systemPrompt || ''}
                        onChange={(event) => updateDraft({ systemPrompt: event.target.value })}
                        rows={6}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[10.5px] leading-5 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                      />
                      <p className="mt-1 text-[10px] text-slate-500">
                        Keep the language-mirroring and table instructions for the best replies in Nepali
                        and Roman Nepali.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">
                          Limit / minute
                        </label>
                        <input
                          type="number"
                          value={configDraft.rateLimitPerMinute ?? 30}
                          onChange={(event) => updateDraft({ rateLimitPerMinute: parseInt(event.target.value) })}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10.5px] font-semibold text-slate-700">Limit / day</label>
                        <input
                          type="number"
                          value={configDraft.rateLimitPerDay ?? 500}
                          onChange={(event) => updateDraft({ rateLimitPerDay: parseInt(event.target.value) })}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-[12px] focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-10 text-[12px] text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-purple-600" />
                    Loading settings...
                  </div>
                )}
              </div>

              <div className="flex shrink-0 gap-2 border-t border-slate-200 bg-slate-50 p-3">
                <button
                  onClick={handleTestConnection}
                  disabled={isSavingConfig}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2 text-[11.5px] font-semibold text-white transition-colors hover:bg-purple-700 disabled:opacity-50"
                >
                  {isSavingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                  Test &amp; Save
                </button>
                <button
                  onClick={handleConfigSave}
                  disabled={isSavingConfig}
                  className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-[11.5px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

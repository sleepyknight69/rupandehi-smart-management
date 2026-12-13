import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Send, 
  X, 
  Copy, 
  RotateCcw, 
  MessageSquare,
  Plus,
  Trash2,
  Edit2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Bot,
  User,
  Loader2,
  Check,
  AlertCircle,
  Menu,
  Sun,
  Moon,
  Settings,
  Shield,
  Zap,
  Database,
  ShoppingBag,
  Package,
  Users,
  FileSpreadsheet,
  CreditCard,
  RotateCcw as Refresh,
  HelpCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Paperclip,
  Mic,
  Paperclip as Attach,
} from 'lucide-react';
import { api } from '../services/api';
import { AIConversation, AIMessage, AIChatRequest, AIChatResponse, AIConfigResponse, AISuggestion, AITool } from '../types';
import { Modal } from './Modal';
import { showPopupAlert } from '../services/alert';

const PROVIDER_DEFAULTS: Record<string, { label: string; model: string; endpoint: string }> = {
  deepseek: { label: 'DeepSeek', model: 'deepseek-flash', endpoint: 'https://api.deepseek.com' },
  nvidia: { label: 'NVIDIA (Nemotron)', model: 'nvidia/nemotron-3-ultra-550b-a55b', endpoint: 'https://integrate.api.nvidia.com/v1' },
  openai: { label: 'OpenAI', model: 'gpt-4o', endpoint: 'https://api.openai.com/v1' },
};

interface AIAssistantChatProps {
  isOpen: boolean;
  onClose: () => void;
  initialPage?: string;
}

export const AIAssistantChat: React.FC<AIAssistantChatProps> = ({ 
  isOpen, 
  onClose,
  initialPage,
}) => {
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [config, setConfig] = useState<any>(null);
  const [configDraft, setConfigDraft] = useState<any>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tools, setTools] = useState<any[]>([]);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);

  // Scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Load initial data
  useEffect(() => {
    if (isOpen) {
      loadConversations();
      loadConfig();
      loadSuggestions();
      loadTools();
    }
  }, [isOpen, initialPage]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const loadConversations = async () => {
    try {
      const res = await api.ai.getConversations();
      if (res.success && res.conversations) {
        setConversations(res.conversations);
        // Do not auto-open an old conversation with an empty local message
        // list. A fresh chat starts empty until the user clicks a conversation.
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

  const handleNewChat = async () => {
    // The server creates the conversation on the first message. Sending a
    // client-generated ID here would violate the ai_messages foreign key.
    setCurrentConversationId(null);
    setMessages([]);
    setInputValue('');
    setError(null);
    setShowSuggestions(true);
  };

  const handleConversationClick = async (conversationId: string) => {
    setCurrentConversationId(conversationId);
    try {
      const res = await api.ai.getMessages(conversationId);
      if (res.success && res.messages) {
        setMessages(res.messages);
      }
    } catch (err) {
      console.error('[AI Assistant] Failed to load messages:', err);
    }
    setShowSuggestions(false);
  };

  const handleDeleteConversation = async (conversationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Delete this conversation?')) return;
    
    try {
      const res = await api.ai.deleteConversation(conversationId);
      if (res.success) {
        setConversations(prev => prev.filter(c => c.id !== conversationId));
        if (currentConversationId === conversationId) {
          setCurrentConversationId(null);
          setMessages([]);
        }
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Failed to delete conversation', 'Error');
    }
  };

  const handleRenameConversation = async (conversationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newTitle = window.prompt('Enter new title:');
    if (!newTitle || !newTitle.trim()) return;
    
    try {
      const res = await api.ai.renameConversation(conversationId, newTitle.trim());
      if (res.success) {
        setConversations(prev => prev.map(c => 
          c.id === conversationId ? { ...c, title: newTitle.trim() } : c
        ));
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

    // Add user message optimistically. It stays visible after the response.
    const tempUserMsg: AIMessage = {
      id: `temp-${Date.now()}`,
      conversationId: currentConversationId || '',
      role: 'user',
      content: userMessage,
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, tempUserMsg]);

    const baseMessages = historyOverride ?? messages;
    const history = baseMessages
      .filter(m =>
        (m.role === 'user' || m.role === 'assistant') &&
        !m.id.startsWith('error-') &&
        !m.content.startsWith('Error:')
      )
      .map(m => ({ role: m.role, content: m.content }))
      .concat({ role: 'user', content: userMessage });

    try {
      const res = await api.ai.chat(history, currentConversationId || undefined) as any;

      if (!res.success) {
        throw new Error(res.error || 'Failed to get response');
      }

      if (res.conversationId && res.conversationId !== currentConversationId) {
        setCurrentConversationId(res.conversationId);
        loadConversations();
      }

      setMessages(prev => [...prev, {
        id: res.messageId || `assistant-${Date.now()}`,
        conversationId: res.conversationId || currentConversationId || '',
        role: 'assistant',
        content: res.response,
        toolCalls: res.toolCalls,
        createdAt: new Date().toISOString(),
      }]);
    } catch (err: any) {
      const message = err.message || 'Failed to send message';
      setError(message);
      setMessages(prev => [...prev, {
        id: `error-${Date.now()}`,
        conversationId: currentConversationId || '',
        role: 'assistant',
        content: `Error: ${message}`,
        createdAt: new Date().toISOString(),
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    handleSendMessage(suggestion);
  };

  const handleRegenerate = (assistantMessageId: string) => {
    const index = messages.findIndex(m => m.id === assistantMessageId);
    if (index < 0) return;
    const lastUserMessage = [...messages.slice(0, index)].reverse().find(m => m.role === 'user');
    if (!lastUserMessage) return;

    const historyBeforeReply = messages.slice(0, index - 1);
    setMessages(historyBeforeReply);
    handleSendMessage(lastUserMessage.content, historyBeforeReply);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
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
    // An empty key means "keep the existing secret". The server also ignores
    // the masked value, but omitting it avoids ever sending a placeholder.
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
      setIsLoading(true);
      await persistConfig(configDraft);
      setShowConfig(false);
      showPopupAlert('AI configuration saved', 'Success');
    } catch (err: any) {
      showPopupAlert(err.message || 'Failed to save config', 'Error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = async () => {
    try {
      setIsLoading(true);
      // Save first so the connection test uses the key/model currently in the form.
      await persistConfig(configDraft);
      const res = await api.ai.testConnection();
      if (res.success) {
        showPopupAlert(`Connection successful! Latency: ${res.latencyMs}ms`, 'Success');
      } else {
        showPopupAlert(res.error || 'Connection failed', 'Error');
      }
    } catch (err: any) {
      showPopupAlert(err.message || 'Connection test failed', 'Error');
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const currentConversation = conversations.find(c => c.id === currentConversationId);
  const providerLabel = PROVIDER_DEFAULTS[config?.provider]?.label || 'AI';
  const modelLabel = config?.model || '';
  const hasApiKey = Boolean(config?.apiKey);
  const isConfigured = Boolean(config?.enabled && hasApiKey);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      {/* Header */}
      <div className="h-14 bg-slate-950 text-white flex items-center justify-between px-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="md:hidden p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close AI Assistant"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-semibold text-sm">RSM AI Assistant</h2>
              <p className="text-[11px] text-slate-400">
                {isConfigured
                  ? `${providerLabel}${modelLabel ? ` • ${modelLabel}` : ''} • Ready`
                  : hasApiKey
                    ? `${providerLabel} • Disabled`
                    : 'Not configured • Open settings'}
              </p>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={openConfig}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowSidebar(!showSidebar)}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            title={showSidebar ? 'Hide conversations' : 'Show conversations'}
          >
            {showSidebar ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          </button>
          <button
            onClick={onClose}
            className="md:hidden p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Config Modal */}
      {showConfig && (
        <Modal
          isOpen={showConfig}
          onClose={() => setShowConfig(false)}
          title="AI Assistant Settings"
          subtitle="Configure the AI Assistant behavior and API connection"
        >
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {configDraft ? (
              <React.Fragment>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(configDraft.enabled)}
                      onChange={(e) => updateDraft({ enabled: e.target.checked })}
                      className="w-4 h-4 text-purple-600 border-slate-300 rounded focus:ring-purple-500"
                    />
                    <span className="text-sm font-medium text-slate-700">Enable AI Assistant</span>
                  </label>
                  <p className="text-[11px] text-slate-500 mt-1 ml-7">
                    The assistant can read ERP data but cannot create, edit, or delete records.
                  </p>
                </div>

                <div className="space-y-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Provider</label>
                    <select
                      value={configDraft.provider || 'deepseek'}
                      onChange={(e) => handleProviderChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                    >
                      <option value="deepseek">DeepSeek (recommended for ERP)</option>
                      <option value="nvidia">NVIDIA (Nemotron)</option>
                      <option value="openai">OpenAI</option>
                    </select>
                    {configDraft.provider === 'deepseek' && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Get a key at platform.deepseek.com/api_keys. Use <code>deepseek-flash</code> or <code>deepseek-v4-pro</code>.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Model</label>
                    <input
                      type="text"
                      value={configDraft.model || ''}
                      onChange={(e) => updateDraft({ model: e.target.value })}
                      placeholder="deepseek-flash"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">API Endpoint</label>
                    <input
                      type="text"
                      value={configDraft.endpoint || ''}
                      onChange={(e) => updateDraft({ endpoint: e.target.value })}
                      placeholder="https://api.deepseek.com"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">API Key</label>
                    <div className="relative">
                      <input
                        type="password"
                        value={configDraft.apiKey || ''}
                        onChange={(e) => updateDraft({ apiKey: e.target.value })}
                        placeholder={config?.apiKey ? 'Saved • leave blank to keep' : 'sk-...'}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 pr-10"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">Stored securely</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Max Tokens</label>
                      <input
                        type="number"
                        value={configDraft.maxTokens ?? 4096}
                        onChange={(e) => updateDraft({ maxTokens: parseInt(e.target.value) })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Temperature</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="2"
                        value={configDraft.temperature ?? 0.3}
                        onChange={(e) => updateDraft({ temperature: parseFloat(e.target.value) })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">System Prompt</label>
                    <textarea
                      value={configDraft.systemPrompt || ''}
                      onChange={(e) => updateDraft({ systemPrompt: e.target.value })}
                      rows={4}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Rate Limit (per minute)</label>
                      <input
                        type="number"
                        value={configDraft.rateLimitPerMinute ?? 30}
                        onChange={(e) => updateDraft({ rateLimitPerMinute: parseInt(e.target.value) })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Rate Limit (per day)</label>
                      <input
                        type="number"
                        value={configDraft.rateLimitPerDay ?? 500}
                        onChange={(e) => updateDraft({ rateLimitPerDay: parseInt(e.target.value) })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-slate-200">
                    <button
                      onClick={handleTestConnection}
                      disabled={isLoading}
                      className="flex-1 px-4 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <Zap className="w-4 h-4" />
                      Test &amp; Save
                    </button>
                    <button
                      onClick={handleConfigSave}
                      disabled={isLoading}
                      className="flex-1 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setShowConfig(false)}
                      className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </React.Fragment>
            ) : (
              <div className="text-center py-8 text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-purple-600" />
                <p>Loading configuration...</p>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Main Chat Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar - Conversations */}
        {showSidebar && (
          <aside className="w-72 bg-slate-50 border-r border-slate-200 flex flex-col">
            <div className="p-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">Conversations</h3>
              <button
                onClick={handleNewChat}
                className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                title="New chat"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto">
              {conversations.length === 0 ? (
                <div className="p-6 text-center text-slate-500">
                  <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p className="text-sm">No conversations yet</p>
                  <p className="text-[11px] text-slate-400 mt-1">Start a new chat to begin</p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {conversations.map(conv => (
                    <li key={conv.id}>
                      <button
                        onClick={() => handleConversationClick(conv.id)}
                        className={`w-full px-3 py-2.5 text-left text-sm transition-colors flex items-start gap-2 ${
                          currentConversationId === conv.id
                            ? 'bg-purple-50 text-purple-700'
                            : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <MessageSquare className={`w-4 h-4 shrink-0 mt-0.5 ${currentConversationId === conv.id ? 'text-purple-600' : 'text-slate-400'}`} />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{conv.title}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(conv.updatedAt)}</p>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                          <button
                            onClick={(e) => handleRenameConversation(conv.id, e)}
                            className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
                            title="Rename"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => handleDeleteConversation(conv.id, e)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}

        {/* Chat Area */}
        <div className={`flex-1 flex flex-col ${showSidebar ? '' : 'md:pl-0'}`}>
          {/* Messages */}
          <div 
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto p-4 space-y-4"
            onClick={() => textareaRef.current?.focus()}
          >
            {messages.length === 0 && showSuggestions && (
              <div className="max-w-2xl mx-auto text-center py-12">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center mx-auto mb-6">
                  <Sparkles className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">How can I help you today?</h3>
                <p className="text-slate-500 mb-6 max-w-md mx-auto">
                  Ask me about sales, inventory, accounting, or how to use any feature of RSM.
                </p>
                <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                  {suggestions.slice(0, 6).map((suggestion, i) => (
                    <button
                      key={i}
                      onClick={() => handleSuggestionClick(suggestion)}
                      className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-200 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700 rounded-lg transition-all"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex-1 max-w-[80%] ${message.role === 'user' ? 'text-right' : ''}`}>
                  <div className={`inline-block px-4 py-2 rounded-2xl text-sm ${message.role === 'user' 
                    ? 'bg-purple-600 text-white rounded-tr-none' 
                    : 'bg-slate-100 text-slate-900 rounded-tl-none'}`}>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-slate-400">{formatTime(message.createdAt)}</span>
                    {message.toolCalls && message.toolCalls.length > 0 && (
                      <span className="text-[10px] text-purple-600 flex items-center gap-1">
                        <Zap className="w-3 h-3" />
                        {message.toolCalls.length} tool(s) used
                      </span>
                    )}
                    {message.role === 'assistant' && (
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          onClick={() => navigator.clipboard.writeText(message.content)}
                          className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
                          title="Copy"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleRegenerate(message.id)}
                          className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
                          title="Regenerate"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex gap-3 justify-start">
                <div className="bg-slate-100 rounded-2xl rounded-tl-none px-4 py-2 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                  <span className="text-sm text-slate-500">AI is thinking...</span>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Error Display */}
          {error && (
            <div className="px-4 pb-3">
              <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span>{error}</span>
                <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Input Area */}
          <div className="p-3 border-t border-slate-200 bg-white">
            {showSuggestions && suggestions.length > 0 && messages.length === 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {suggestions.slice(0, 4).map((s, i) => (
                  <button
                    key={i}
                    onClick={() => handleSuggestionClick(s)}
                    className="px-3 py-1.5 text-xs text-slate-600 bg-slate-100 hover:bg-purple-50 hover:text-purple-700 border border-slate-200 rounded-full transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            
            <div className="flex items-end gap-2">
              <div className="flex-1 relative">
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask me anything about your business..."
                  rows={1}
                  className="w-full px-4 py-2.5 pr-12 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 resize-none bg-white placeholder-slate-400"
                  style={{ minHeight: '44px', maxHeight: '150px' }}
                  disabled={isLoading}
                />
                <div className="absolute bottom-2 right-2 flex items-center gap-1">
                  <button
                    className="p-1.5 text-slate-400 hover:text-purple-600 rounded-full transition-colors"
                    title="Attach file"
                  >
                    <Attach className="w-4 h-4" />
                  </button>
                  <button
                    className="p-1.5 text-slate-400 hover:text-purple-600 rounded-full transition-colors"
                    title="Voice input"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <button
                onClick={() => handleSendMessage()}
                disabled={!inputValue.trim() || isLoading}
                className="p-3 text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors"
                aria-label="Send message"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
            
            <p className="text-[10px] text-slate-400 text-center px-3">
              Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono">Enter</kbd> to send • <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono">Shift+Enter</kbd> for new line
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
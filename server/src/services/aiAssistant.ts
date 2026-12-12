import { dbHelper } from '../db/connection';
import crypto from 'crypto';

export interface AIConfig {
  enabled: boolean;
  provider: string;
  model: string;
  endpoint: string;
  apiKey: string;
  maxTokens: number;
  temperature: number;
  systemPrompt: string;
  allowedFeatures: string[];
  conversationRetentionDays: number;
  rateLimitPerMinute: number;
  rateLimitPerDay: number;
}

export interface Conversation {
  id: string;
  userId: number;
  businessId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  toolCalls?: any[];
  toolResults?: any[];
  metadata?: {
    tokensUsed?: number;
    model?: string;
    processingTimeMs?: number;
  };
  createdAt: string;
}

export interface AITool {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

export interface FunctionCallResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * AI Assistant Service - Handles NVIDIA Nemotron 3 Ultra integration
 * with secure function calling for ERP operations
 */
export class AIAssistantService {
  private static instance: AIAssistantService;
  private config: AIConfig | null = null;
  private tools: Map<string, AITool> = new Map();
  private functionHandlers: Map<string, (args: any, context: { userId: number; businessId: string }) => Promise<FunctionCallResult>> = new Map();

  private constructor() {}

  static getInstance(): AIAssistantService {
    if (!AIAssistantService.instance) {
      AIAssistantService.instance = new AIAssistantService();
    }
    return AIAssistantService.instance;
  }

  async initialize(): Promise<void> {
    await this.loadConfig();
    this.registerTools();
  }

  private async loadConfig(): Promise<void> {
    try {
      const rows = await dbHelper.all('SELECT key_name, value FROM platform_settings WHERE key_name LIKE "ai_%"');
      const settings: Record<string, string> = {};
      for (const row of rows) {
        settings[row.key_name] = row.value;
      }

      const provider = settings.ai_provider || 'nvidia';
      const defaultConfig = this.getDefaultConfig(provider);

      this.config = {
        enabled: settings.ai_enabled === 'true',
        provider,
        model: settings.ai_model || defaultConfig.model,
        endpoint: settings.ai_endpoint || defaultConfig.endpoint,
        apiKey: settings.ai_api_key || '',
        maxTokens: parseInt(settings.ai_max_tokens || String(defaultConfig.maxTokens), 10),
        temperature: parseFloat(settings.ai_temperature || String(defaultConfig.temperature)),
        systemPrompt: settings.ai_system_prompt || defaultConfig.systemPrompt,
        allowedFeatures: settings.ai_allowed_features ? JSON.parse(settings.ai_allowed_features) : defaultConfig.allowedFeatures,
        conversationRetentionDays: parseInt(settings.ai_conversation_retention_days || String(defaultConfig.conversationRetentionDays), 10),
        rateLimitPerMinute: parseInt(settings.ai_rate_limit_per_minute || String(defaultConfig.rateLimitPerMinute), 10),
        rateLimitPerDay: parseInt(settings.ai_rate_limit_per_day || String(defaultConfig.rateLimitPerDay), 10),
      };
    } catch (err) {
      console.error('[AI Assistant] Failed to load config:', err);
      this.config = this.getDefaultConfig();
    }
  }

  private getDefaultConfig(provider?: string): AIConfig {
    const defaults: Record<string, AIConfig> = {
      nvidia: {
        enabled: false,
        provider: 'nvidia',
        model: 'nvidia/nemotron-3-ultra-550b-a55b',
        endpoint: 'https://integrate.api.nvidia.com/v1',
        apiKey: '',
        maxTokens: 4096,
        temperature: 0.3,
        systemPrompt: this.getDefaultSystemPrompt(),
        allowedFeatures: [],
        conversationRetentionDays: 90,
        rateLimitPerMinute: 30,
        rateLimitPerDay: 500,
      },
      deepseek: {
        enabled: false,
        provider: 'deepseek',
        model: 'deepseek-chat',
        endpoint: 'https://api.deepseek.com/v1',
        apiKey: '',
        maxTokens: 4096,
        temperature: 0.3,
        systemPrompt: this.getDefaultSystemPrompt(),
        allowedFeatures: [],
        conversationRetentionDays: 90,
        rateLimitPerMinute: 30,
        rateLimitPerDay: 500,
      },
      openai: {
        enabled: false,
        provider: 'openai',
        model: 'gpt-4o',
        endpoint: 'https://api.openai.com/v1',
        apiKey: '',
        maxTokens: 4096,
        temperature: 0.3,
        systemPrompt: this.getDefaultSystemPrompt(),
        allowedFeatures: [],
        conversationRetentionDays: 90,
        rateLimitPerMinute: 30,
        rateLimitPerDay: 500,
      },
    };
    return defaults[provider || 'nvidia'] || defaults.nvidia;
  }

  private getDefaultSystemPrompt(): string {
    return `You are RSM AI Assistant, an intelligent business assistant for Rupandehi Smart Management ERP.
You help users with accounting, inventory, sales, purchases, and software guidance.
You have access to real business data through secure function calls.
Always be accurate, professional, and concise. Never fabricate financial figures.
When unsure, say you don't have enough information and suggest using the appropriate reports.
Support English, Nepali, and Roman Nepali queries.`;
  }

  private registerTools(): void {
    // Register all available tools with their handlers
    this.registerTool({
      name: 'get_account_balance',
      description: 'Get current balance for a specific account (customer, supplier, bank, cash)',
      parameters: {
        type: 'object',
        properties: {
          accountId: { type: 'number', description: 'Account ID' },
          accountName: { type: 'string', description: 'Account name (partial match)' },
        },
        required: ['accountId'],
      },
    }, this.handleGetAccountBalance.bind(this));

    this.registerTool({
      name: 'get_outstanding_receivables',
      description: 'Get all customers with outstanding balances (debtors)',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number', description: 'Number of results', default: 20 },
          minAmount: { type: 'number', description: 'Minimum outstanding amount' },
        },
      },
    }, this.handleGetOutstandingReceivables.bind(this));

    this.registerTool({
      name: 'get_outstanding_payables',
      description: 'Get all suppliers with outstanding balances (creditors)',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number', description: 'Number of results', default: 20 },
          minAmount: { type: 'number', description: 'Minimum outstanding amount' },
        },
      },
    }, this.handleGetOutstandingPayables.bind(this));

    this.registerTool({
      name: 'get_sales_summary',
      description: 'Get sales summary for a period',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          customerId: { type: 'number', description: 'Optional customer filter' },
          itemId: { type: 'number', description: 'Optional item filter' },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetSalesSummary.bind(this));

    this.registerTool({
      name: 'get_purchase_summary',
      description: 'Get purchase summary for a period',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          supplierId: { type: 'number', description: 'Optional supplier filter' },
          itemId: { type: 'number', description: 'Optional item filter' },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetPurchaseSummary.bind(this));

    this.registerTool({
      name: 'get_inventory_status',
      description: 'Check real-time stock for items',
      parameters: {
        type: 'object',
        properties: {
          itemId: { type: 'number', description: 'Specific item ID' },
          itemName: { type: 'string', description: 'Item name (partial match)' },
          lowStockOnly: { type: 'boolean', description: 'Show only low stock items' },
          limit: { type: 'number', description: 'Number of results', default: 50 },
        },
      },
    }, this.handleGetInventoryStatus.bind(this));

    this.registerTool({
      name: 'get_low_stock_items',
      description: 'Get items that need restocking',
      parameters: {
        type: 'object',
        properties: {
          threshold: { type: 'number', description: 'Stock threshold', default: 10 },
          limit: { type: 'number', description: 'Number of results', default: 50 },
        },
      },
    }, this.handleGetLowStockItems.bind(this));

    this.registerTool({
      name: 'get_top_selling_items',
      description: 'Get best selling items by quantity or revenue',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
          by: { type: 'string', enum: ['quantity', 'revenue'], description: 'Sort by', default: 'quantity' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetTopSellingItems.bind(this));

    this.registerTool({
      name: 'get_top_customers',
      description: 'Get customers with highest purchases',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetTopCustomers.bind(this));

    this.registerTool({
      name: 'get_cash_flow_summary',
      description: 'Get cash flow summary (receipts vs payments)',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetCashFlowSummary.bind(this));

    this.registerTool({
      name: 'get_profit_loss_summary',
      description: 'Get profit and loss summary',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetProfitLossSummary.bind(this));

    this.registerTool({
      name: 'search_items',
      description: 'Search items by name, code, or description',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
        required: ['query'],
      },
    }, this.handleSearchItems.bind(this));

    this.registerTool({
      name: 'search_accounts',
      description: 'Search accounts (customers, suppliers, banks, cash)',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          nature: { type: 'string', enum: ['ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE', 'EQUITY'] },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
        required: ['query'],
      },
    }, this.handleSearchAccounts.bind(this));

    this.registerTool({
      name: 'get_trial_balance',
      description: 'Get trial balance for a fiscal year',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Fiscal year ID' },
          asOfDateAd: { type: 'string', description: 'As of date (AD)' },
        },
        required: ['fiscalYearId'],
      },
    }, this.handleGetTrialBalance.bind(this));

    this.registerTool({
      name: 'get_overdue_customers',
      description: 'Get customers with overdue payments',
      parameters: {
        type: 'object',
        properties: {
          daysOverdue: { type: 'number', description: 'Days overdue threshold', default: 30 },
          limit: { type: 'number', description: 'Number of results', default: 50 },
        },
      },
    }, this.handleGetOverdueCustomers.bind(this));

    this.registerTool({
      name: 'explain_feature',
      description: 'Explain how to use a specific ERP feature or module',
      parameters: {
        type: 'object',
        properties: {
          feature: { type: 'string', description: 'Feature name or description' },
          language: { type: 'string', enum: ['en', 'ne', 'rn'], description: 'Language', default: 'en' },
        },
        required: ['feature'],
      },
    }, this.handleExplainFeature.bind(this));

    this.registerTool({
      name: 'navigate_to_page',
      description: 'Generate navigation link to a specific ERP page',
      parameters: {
        type: 'object',
        properties: {
          page: { type: 'string', description: 'Page identifier' },
          params: { type: 'object', description: 'Optional parameters' },
        },
        required: ['page'],
      },
    }, this.handleNavigateToPage.bind(this));

    // Admin-only tools (for Master Admin portal)
    this.registerTool({
      name: 'get_platform_stats',
      description: 'Get platform-wide statistics (Master Admin only)',
      parameters: {
        type: 'object',
        properties: {
          periodDays: { type: 'number', default: 30 },
        },
      },
    }, this.handleGetPlatformStats.bind(this));

    this.registerTool({
      name: 'get_business_details',
      description: 'Get detailed information about a specific business (Master Admin only)',
      parameters: {
        type: 'object',
        properties: {
          businessId: { type: 'string', description: 'Business ID' },
        },
        required: ['businessId'],
      },
    }, this.handleGetBusinessDetails.bind(this));
  }

  registerTool(tool: AITool, handler: (args: any, context: { userId: number; businessId: string }) => Promise<FunctionCallResult>): void {
    this.tools.set(tool.name, tool);
    this.functionHandlers.set(tool.name, handler);
  }

  getAvailableTools(): AITool[] {
    return Array.from(this.tools.values());
  }

  isEnabled(): boolean {
    return this.config?.enabled === true;
  }

  getConfig(): AIConfig | null {
    return this.config;
  }

  async updateConfig(config: Partial<AIConfig>): Promise<void> {
    if (!this.config) return;
    this.config = { ...this.config, ...config };
    
    const now = new Date().toISOString();
    for (const [key, value] of Object.entries(this.config)) {
      const dbKey = `ai_${key}`;
      await dbHelper.run(
        'REPLACE INTO platform_settings (key_name, value, updated_at) VALUES (?, ?, ?)',
        [dbKey, typeof value === 'object' ? JSON.stringify(value) : String(value), now]
      );
    }
  }

  async testConnection(): Promise<{ success: boolean; error?: string; latencyMs?: number }> {
    if (!this.config?.apiKey) {
      return { success: false, error: 'API key not configured' };
    }

    try {
      const start = Date.now();
      const response = await fetch(`${this.config.endpoint}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [{ role: 'user', content: 'Hello' }],
          max_tokens: 10,
          temperature: 0,
        }),
      });
      const latencyMs = Date.now() - start;

      if (!response.ok) {
        const error = await response.text();
        return { success: false, error: `API error: ${response.status} - ${error}`, latencyMs };
      }

      return { success: true, latencyMs };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  async chat(
    userId: number,
    businessId: string,
    messages: { role: string; content: string }[],
    conversationId?: string
  ): Promise<{ 
    response: string; 
    conversationId: string; 
    messageId: string;
    toolCalls?: any[];
    usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  }> {
    if (!this.config?.enabled) {
      throw new Error('AI Assistant is not enabled');
    }

    if (!this.config?.apiKey) {
      throw new Error('AI API key not configured');
    }

    // Check rate limits
    await this.checkRateLimits(userId);

    // Get or create conversation
    let convId = conversationId;
    if (!convId) {
      convId = await this.createConversation(userId, businessId, messages[0]?.content || 'New Chat');
    }

    // Save user message
    const userMessageId = await this.saveMessage(convId, 'user', messages[messages.length - 1]?.content || '');

    // Build system message with context
    const systemMessage = {
      role: 'system' as const,
      content: this.buildSystemPrompt(businessId),
    };

    // Prepare messages for API
    const apiMessages = [
      systemMessage,
      ...messages.slice(-10).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    ];

    // Check if provider supports function calling
    const supportsFunctionCalling = this.config.provider === 'openai' || this.config.provider === 'nvidia';
    
    // Add available tools only for providers that support function calling
    const tools = supportsFunctionCalling ? this.getAvailableTools().map(t => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    })) : [];

    try {
      const requestBody: any = {
        model: this.config.model,
        messages: apiMessages,
        max_tokens: this.config.maxTokens,
        temperature: this.config.temperature,
        stream: false,
      };
      
      if (supportsFunctionCalling && tools.length > 0) {
        requestBody.tools = tools;
        requestBody.tool_choice = 'auto';
      }

      const response = await fetch(`${this.config.endpoint}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`AI API error: ${response.status} - ${error}`);
      }

      const data = await response.json();
      const choice = data.choices[0];
      const assistantMessage = choice.message;

      // Handle tool calls
      let toolResults: any[] = [];
      if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
        for (const toolCall of assistantMessage.tool_calls) {
          const result = await this.executeFunctionCall(
            toolCall.function.name,
            JSON.parse(toolCall.function.arguments),
            { userId, businessId }
          );
          toolResults.push({
            tool_call_id: toolCall.id,
            name: toolCall.function.name,
            result,
          });
        }

        // If there were tool calls, make a second call with results
        if (toolResults.length > 0) {
          const secondResponse = await fetch(`${this.config.endpoint}/chat/completions`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${this.config.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: this.config.model,
              messages: [
                systemMessage,
                ...messages.slice(-10).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
                assistantMessage,
                ...toolResults.map(r => ({
                  role: 'tool' as const,
                  tool_call_id: r.tool_call_id,
                  content: JSON.stringify(r.result),
                })),
              ],
              max_tokens: this.config.maxTokens,
              temperature: this.config.temperature,
            }),
          });

          if (secondResponse.ok) {
            const secondData = await secondResponse.json();
            const finalMessage = secondData.choices[0].message;
            
            await this.saveMessage(convId, 'assistant', finalMessage.content || '', {
              toolCalls: assistantMessage.tool_calls,
              toolResults,
            });

            await this.updateConversationTimestamp(convId);
            await this.logActivity(userId, businessId, 'chat', convId, { toolCalls: assistantMessage.tool_calls });

            return {
              response: finalMessage.content || '',
              conversationId: convId,
              messageId: await this.saveMessage(convId, 'assistant', finalMessage.content || '', { toolCalls: assistantMessage.tool_calls, toolResults }),
              toolCalls: assistantMessage.tool_calls,
              usage: secondData.usage,
            };
          }
        }
      }

      // No tool calls or tool execution failed
      await this.saveMessage(convId, 'assistant', assistantMessage.content || '', {
        toolCalls: assistantMessage.tool_calls,
        toolResults,
      });

      await this.updateConversationTimestamp(convId);
      await this.logActivity(userId, businessId, 'chat', convId, { toolCalls: assistantMessage.tool_calls });

      return {
        response: assistantMessage.content || '',
        conversationId: convId,
        messageId: await this.saveMessage(convId, 'assistant', assistantMessage.content || '', { toolCalls: assistantMessage.tool_calls, toolResults }),
        toolCalls: assistantMessage.tool_calls,
        usage: data.usage,
      };
    } catch (err: any) {
      console.error('[AI Assistant] Chat error:', err);
      throw new Error(`AI chat failed: ${err.message}`);
    }
  }

  private async checkRateLimits(userId: number): Promise<void> {
    if (!this.config) return;
    
    const now = new Date();
    const minuteAgo = new Date(now.getTime() - 60 * 1000).toISOString();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const minuteCount = await dbHelper.get(
      'SELECT COUNT(*) as c FROM ai_activity_logs WHERE user_id = ? AND created_at > ?',
      [userId, minuteAgo]
    );
    
    const dayCount = await dbHelper.get(
      'SELECT COUNT(*) as c FROM ai_activity_logs WHERE user_id = ? AND created_at > ?',
      [userId, dayAgo]
    );

    if (minuteCount && minuteCount.c >= this.config.rateLimitPerMinute) {
      throw new Error('Rate limit exceeded: too many requests per minute');
    }
    
    if (dayCount && dayCount.c >= this.config.rateLimitPerDay) {
      throw new Error('Rate limit exceeded: too many requests per day');
    }
  }

  private async createConversation(userId: number, businessId: string, firstMessage: string): Promise<string> {
    const convId = crypto.randomUUID();
    const title = firstMessage.length > 50 ? firstMessage.substring(0, 50) + '...' : firstMessage;
    const now = new Date().toISOString();

    await dbHelper.run(
      `INSERT INTO ai_conversations (id, user_id, business_id, title, created_at, updated_at, message_count)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [convId, userId, businessId, title, now, now]
    );

    return convId;
  }

  private async saveMessage(
    conversationId: string,
    role: 'user' | 'assistant' | 'system' | 'tool',
    content: string,
    metadata?: any
  ): Promise<string> {
    const messageId = crypto.randomUUID();
    const now = new Date().toISOString();

    await dbHelper.run(
      `INSERT INTO ai_messages (id, conversation_id, role, content, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [messageId, conversationId, role, content, JSON.stringify(metadata || {}), now]
    );

    // Update conversation message count
    await dbHelper.run(
      'UPDATE ai_conversations SET message_count = message_count + 1, updated_at = ? WHERE id = ?',
      [now, conversationId]
    );

    return messageId;
  }

  private async updateConversationTimestamp(conversationId: string): Promise<void> {
    const now = new Date().toISOString();
    await dbHelper.run('UPDATE ai_conversations SET updated_at = ? WHERE id = ?', [now, conversationId]);
  }

  private async logActivity(userId: number, businessId: string, action: string, entityId: string, details?: any): Promise<void> {
    const now = new Date().toISOString();
    await dbHelper.run(
      `INSERT INTO ai_activity_logs (id, user_id, business_id, action, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), userId, businessId, action, entityId, JSON.stringify(details || {}), now]
    );
  }

  private buildSystemPrompt(businessId: string): string {
    let prompt = this.config?.systemPrompt || this.getDefaultSystemPrompt();
    prompt += `\n\nCurrent Business Context: ${businessId}`;
    prompt += `\nCurrent Date (AD): ${new Date().toISOString().split('T')[0]}`;
    prompt += `\nTimezone: Asia/Kathmandu`;
    prompt += `\nCurrency: NPR (Nepalese Rupee)`;
    return prompt;
  }

  async getConversations(userId: number, businessId: string): Promise<Conversation[]> {
    const rows = await dbHelper.all(
      `SELECT id, user_id, business_id, title, created_at, updated_at, message_count
       FROM ai_conversations
       WHERE user_id = ? AND business_id = ?
       ORDER BY updated_at DESC`,
      [userId, businessId]
    );
    return rows || [];
  }

  async getConversationMessages(conversationId: string): Promise<Message[]> {
    const rows = await dbHelper.all(
      `SELECT id, conversation_id, role, content, metadata, created_at
       FROM ai_messages
       WHERE conversation_id = ?
       ORDER BY created_at ASC`,
      [conversationId]
    );
    return rows.map(row => ({
      ...row,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
    })) || [];
  }

  async deleteConversation(userId: number, conversationId: string): Promise<boolean> {
    const conv = await dbHelper.get('SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?', [conversationId, userId]);
    if (!conv) return false;

    await dbHelper.run('DELETE FROM ai_messages WHERE conversation_id = ?', [conversationId]);
    await dbHelper.run('DELETE FROM ai_conversations WHERE id = ?', [conversationId]);
    return true;
  }

  async renameConversation(userId: number, conversationId: string, title: string): Promise<boolean> {
    const now = new Date().toISOString();
    const result = await dbHelper.run(
      'UPDATE ai_conversations SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      [title, now, conversationId, userId]
    );
    return result.changes > 0;
  }

  // Tool Handlers
  private async handleGetAccountBalance(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { AccountingService } = await import('./accounting');
      let accountId = args.accountId;
      
      if (!accountId && args.accountName) {
        const account = await dbHelper.get(
          'SELECT id FROM accounts WHERE business_id = ? AND name LIKE ? LIMIT 1',
          [context.businessId, `%${args.accountName}%`]
        );
        if (account) accountId = account.id;
      }

      if (!accountId) {
        return { success: false, error: 'Account not found' };
      }

      // Get active fiscal year
      const fiscalYear = await dbHelper.get(
        'SELECT id FROM fiscal_years WHERE business_id = ? AND is_closed = 0 ORDER BY start_date_ad DESC LIMIT 1',
        [context.businessId]
      );
      const fiscalYearId = fiscalYear?.id || 1;

      const balance = await AccountingService.getAccountBalance(accountId, fiscalYearId);
      const account = await dbHelper.get('SELECT * FROM accounts WHERE id = ?', [accountId]);

      return { success: true, data: { ...balance, account } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetOutstandingReceivables(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = args.limit || 20;
      const minAmount = args.minAmount || 0;

      const fiscalYear = await dbHelper.get(
        'SELECT id FROM fiscal_years WHERE business_id = ? AND is_closed = 0 ORDER BY start_date_ad DESC LIMIT 1',
        [context.businessId]
      );
      const fiscalYearId = fiscalYear?.id || 1;

      const rows = await dbHelper.all(
        `SELECT a.id, a.name, a.code, a.phone, a.email, a.pan_number,
                ayb.opening_balance, ayb.opening_balance_type,
                (SELECT COALESCE(SUM(outstanding_balance), 0) 
                 FROM sales_invoices 
                 WHERE customer_account_id = a.id AND fiscal_year_id = ? AND status = 'POSTED' AND outstanding_balance > 0) as outstanding
         FROM accounts a
         LEFT JOIN account_year_balances ayb ON ayb.account_id = a.id AND ayb.fiscal_year_id = ?
         WHERE a.business_id = ? AND (a.group_nature = 'ASSET' OR a.group_name LIKE '%debtor%' OR a.group_name LIKE '%customer%')
         HAVING outstanding >= ?
         ORDER BY outstanding DESC
         LIMIT ?`,
        [fiscalYearId, fiscalYearId, context.businessId, minAmount, limit]
      );

      return { success: true, data: rows };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetOutstandingPayables(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = args.limit || 20;
      const minAmount = args.minAmount || 0;

      const fiscalYear = await dbHelper.get(
        'SELECT id FROM fiscal_years WHERE business_id = ? AND is_closed = 0 ORDER BY start_date_ad DESC LIMIT 1',
        [context.businessId]
      );
      const fiscalYearId = fiscalYear?.id || 1;

      const rows = await dbHelper.all(
        `SELECT a.id, a.name, a.code, a.phone, a.email, a.pan_number,
                (SELECT COALESCE(SUM(outstanding_balance), 0) 
                 FROM purchase_invoices 
                 WHERE supplier_account_id = a.id AND fiscal_year_id = ? AND status = 'POSTED' AND outstanding_balance > 0) as outstanding
         FROM accounts a
         WHERE a.business_id = ? AND (a.group_nature = 'LIABILITY' OR a.group_name LIKE '%creditor%' OR a.group_name LIKE '%supplier%')
         HAVING outstanding >= ?
         ORDER BY outstanding DESC
         LIMIT ?`,
        [fiscalYearId, context.businessId, minAmount, limit]
      );

      return { success: true, data: rows };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetSalesSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { fiscalYearId, startDateAd, endDateAd, customerId, itemId } = args;
      
      let whereClause = 'WHERE si.fiscal_year_id = ? AND si.business_id = ? AND si.status = "POSTED"';
      const params: any[] = [fiscalYearId, context.businessId];

      if (startDateAd) {
        whereClause += ' AND si.date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        whereClause += ' AND si.date_ad <= ?';
        params.push(endDateAd);
      }
      if (customerId) {
        whereClause += ' AND si.customer_account_id = ?';
        params.push(customerId);
      }
      if (itemId) {
        whereClause += ' AND EXISTS (SELECT 1 FROM sales_invoice_items sii WHERE sii.sales_invoice_id = si.id AND sii.item_id = ?)';
        params.push(itemId);
      }

      const summary = await dbHelper.get(
        `SELECT 
           COUNT(DISTINCT si.id) as invoice_count,
           COALESCE(SUM(si.total_amount), 0) as total_sales,
           COALESCE(SUM(si.taxable_amount), 0) as taxable_sales,
           COALESCE(SUM(si.vat_amount), 0) as total_vat,
           COALESCE(SUM(si.outstanding_balance), 0) as total_outstanding,
           COUNT(DISTINCT si.customer_account_id) as unique_customers
         FROM sales_invoices si
         ${whereClause}`,
        params
      );

      const byCustomer = await dbHelper.all(
        `SELECT c.name as customer_name, c.id as customer_id,
                COUNT(si.id) as invoice_count,
                COALESCE(SUM(si.total_amount), 0) as total_sales
         FROM sales_invoices si
         JOIN accounts c ON si.customer_account_id = c.id
         ${whereClause}
         GROUP BY c.id, c.name
         ORDER BY total_sales DESC
         LIMIT 10`,
        params
      );

      return { success: true, data: { summary, topCustomers: byCustomer } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetPurchaseSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { fiscalYearId, startDateAd, endDateAd, supplierId, itemId } = args;
      
      let whereClause = 'WHERE pi.fiscal_year_id = ? AND pi.business_id = ? AND pi.status = "POSTED"';
      const params: any[] = [fiscalYearId, context.businessId];

      if (startDateAd) {
        whereClause += ' AND pi.date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        whereClause += ' AND pi.date_ad <= ?';
        params.push(endDateAd);
      }
      if (supplierId) {
        whereClause += ' AND pi.supplier_account_id = ?';
        params.push(supplierId);
      }
      if (itemId) {
        whereClause += ' AND EXISTS (SELECT 1 FROM purchase_invoice_items pii WHERE pii.purchase_invoice_id = pi.id AND pii.item_id = ?)';
        params.push(itemId);
      }

      const summary = await dbHelper.get(
        `SELECT 
           COUNT(DISTINCT pi.id) as invoice_count,
           COALESCE(SUM(pi.total_amount), 0) as total_purchases,
           COALESCE(SUM(pi.taxable_amount), 0) as taxable_purchases,
           COALESCE(SUM(pi.vat_amount), 0) as total_vat,
           COALESCE(SUM(pi.outstanding_balance), 0) as total_outstanding,
           COUNT(DISTINCT pi.supplier_account_id) as unique_suppliers
         FROM purchase_invoices pi
         ${whereClause}`,
        params
      );

      return { success: true, data: { summary } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetInventoryStatus(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { InventoryService } = await import('./inventory');
      const fiscalYear = await dbHelper.get(
        'SELECT id FROM fiscal_years WHERE business_id = ? AND is_closed = 0 ORDER BY start_date_ad DESC LIMIT 1',
        [context.businessId]
      );
      const fiscalYearId = fiscalYear?.id || 1;

      let whereClause = 'WHERE i.business_id = ? AND i.is_active = 1';
      const params: any[] = [context.businessId];

      if (args.itemId) {
        whereClause += ' AND i.id = ?';
        params.push(args.itemId);
      } else if (args.itemName) {
        whereClause += ' AND i.name LIKE ?';
        params.push(`%${args.itemName}%`);
      }

      if (args.lowStockOnly) {
        whereClause += ' AND (SELECT COALESCE(SUM(iys.opening_qty), 0) FROM item_year_stocks iys WHERE iys.item_id = i.id AND iys.fiscal_year_id = ?) <= 10';
        params.push(fiscalYearId);
      }

      const limit = args.limit || 50;
      whereClause += ' ORDER BY i.name LIMIT ?';
      params.push(limit);

      const items = await dbHelper.all(
        `SELECT i.*, ig.name as group_name, u.symbol as unit_symbol
         FROM items i
         LEFT JOIN item_groups ig ON i.item_group_id = ig.id
         LEFT JOIN units u ON i.unit_id = u.id
         ${whereClause}`,
        params
      );

      // Get stock for each item
      const stockMap = await InventoryService.getAllItemsStock(fiscalYearId);
      const itemsWithStock = items.map(item => {
        const stock = stockMap.get(item.id) || { currentQty: 0, currentValue: 0, avgCost: 0 };
        return {
          ...item,
          currentStock: stock.currentQty,
          stockValue: stock.currentValue,
          avgCost: stock.avgCost,
        };
      });

      return { success: true, data: itemsWithStock };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetLowStockItems(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { InventoryService } = await import('./inventory');
      const fiscalYear = await dbHelper.get(
        'SELECT id FROM fiscal_years WHERE business_id = ? AND is_closed = 0 ORDER BY start_date_ad DESC LIMIT 1',
        [context.businessId]
      );
      const fiscalYearId = fiscalYear?.id || 1;
      const threshold = args.threshold || 10;
      const limit = args.limit || 50;

      const stockMap = await InventoryService.getAllItemsStock(fiscalYearId);
      const lowStockItems = Array.from(stockMap.entries())
        .filter(([, stock]) => stock.currentQty <= threshold)
        .sort((a, b) => a[1].currentQty - b[1].currentQty)
        .slice(0, limit)
        .map(([itemId, stock]) => ({ itemId, ...stock }));

      // Get item details
      if (lowStockItems.length > 0) {
        const placeholders = lowStockItems.map(() => '?').join(',');
        const items = await dbHelper.all(
          `SELECT i.*, ig.name as group_name, u.symbol as unit_symbol
           FROM items i
           LEFT JOIN item_groups ig ON i.item_group_id = ig.id
           LEFT JOIN units u ON i.unit_id = u.id
           WHERE i.id IN (${placeholders})`,
          lowStockItems.map(i => i.itemId)
        );

        const itemsMap = new Map(items.map(i => [i.id, i]));
        const result = lowStockItems.map(ls => ({
          ...itemsMap.get(ls.itemId),
          currentStock: ls.currentQty,
          stockValue: ls.currentValue,
          avgCost: ls.avgCost,
        }));

        return { success: true, data: result };
      }

      return { success: true, data: [] };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetTopSellingItems(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { fiscalYearId, startDateAd, endDateAd, by = 'quantity', limit = 20 } = args;
      
      let whereClause = 'WHERE si.fiscal_year_id = ? AND si.business_id = ? AND si.status = "POSTED"';
      const params: any[] = [fiscalYearId, context.businessId];

      if (startDateAd) {
        whereClause += ' AND si.date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        whereClause += ' AND si.date_ad <= ?';
        params.push(endDateAd);
      }

      const orderBy = by === 'revenue' ? 'total_revenue DESC' : 'total_quantity DESC';

      const items = await dbHelper.all(
        `SELECT i.id, i.code, i.name, i.unit_symbol, i.selling_price,
                SUM(sii.quantity) as total_quantity,
                SUM(sii.line_total) as total_revenue,
                COUNT(DISTINCT si.id) as invoice_count
         FROM sales_invoice_items sii
         JOIN sales_invoices si ON sii.sales_invoice_id = si.id
         JOIN items i ON sii.item_id = i.id
         ${whereClause}
         GROUP BY i.id, i.code, i.name, i.unit_symbol, i.selling_price
         ORDER BY ${orderBy}
         LIMIT ?`,
        [...params, limit]
      );

      return { success: true, data: items };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetTopCustomers(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { fiscalYearId, startDateAd, endDateAd, limit = 20 } = args;
      
      let whereClause = 'WHERE si.fiscal_year_id = ? AND si.business_id = ? AND si.status = "POSTED"';
      const params: any[] = [fiscalYearId, context.businessId];

      if (startDateAd) {
        whereClause += ' AND si.date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        whereClause += ' AND si.date_ad <= ?';
        params.push(endDateAd);
      }

      const customers = await dbHelper.all(
        `SELECT c.id, c.name, c.code, c.phone, c.email,
                COUNT(si.id) as invoice_count,
                COALESCE(SUM(si.total_amount), 0) as total_purchases,
                COALESCE(SUM(si.outstanding_balance), 0) as outstanding
         FROM sales_invoices si
         JOIN accounts c ON si.customer_account_id = c.id
         ${whereClause}
         GROUP BY c.id, c.name, c.code, c.phone, c.email
         ORDER BY total_purchases DESC
         LIMIT ?`,
        [...params, limit]
      );

      return { success: true, data: customers };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetCashFlowSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { fiscalYearId, startDateAd, endDateAd } = args;
      
      let whereClause = 'WHERE fiscal_year_id = ? AND business_id = ? AND status = "POSTED"';
      const params: any[] = [fiscalYearId, context.businessId];

      if (startDateAd) {
        whereClause += ' AND date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        whereClause += ' AND date_ad <= ?';
        params.push(endDateAd);
      }

      // Receipts (money in)
      const receipts = await dbHelper.get(
        `SELECT COALESCE(SUM(amount), 0) as total FROM vouchers WHERE voucher_type = 'RECEIPT' AND ${whereClause}`,
        params
      );

      // Payments (money out)
      const payments = await dbHelper.get(
        `SELECT COALESCE(SUM(amount), 0) as total FROM vouchers WHERE voucher_type = 'PAYMENT' AND ${whereClause}`,
        params
      );

      // Sales collections
      const salesCollections = await dbHelper.get(
        `SELECT COALESCE(SUM(paid_amount), 0) as total FROM sales_invoices WHERE ${whereClause}`,
        params
      );

      // Purchase payments
      const purchasePayments = await dbHelper.get(
        `SELECT COALESCE(SUM(paid_amount), 0) as total FROM purchase_invoices WHERE ${whereClause}`,
        params
      );

      return {
        success: true,
        data: {
          totalReceipts: receipts?.total || 0,
          totalPayments: payments?.total || 0,
          salesCollections: salesCollections?.total || 0,
          purchasePayments: purchasePayments?.total || 0,
          netCashFlow: (receipts?.total || 0) + (salesCollections?.total || 0) - (payments?.total || 0) - (purchasePayments?.total || 0),
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetProfitLossSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { fiscalYearId, startDateAd, endDateAd } = args;
      
      let whereClause = 'WHERE fiscal_year_id = ? AND business_id = ? AND status = "POSTED"';
      const params: any[] = [fiscalYearId, context.businessId];

      if (startDateAd) {
        whereClause += ' AND date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        whereClause += ' AND date_ad <= ?';
        params.push(endDateAd);
      }

      const sales = await dbHelper.get(
        `SELECT COALESCE(SUM(taxable_amount), 0) as taxable, COALESCE(SUM(exempt_amount), 0) as exempt, COALESCE(SUM(vat_amount), 0) as vat, COALESCE(SUM(total_amount), 0) as total FROM sales_invoices WHERE ${whereClause}`,
        params
      );

      const purchases = await dbHelper.get(
        `SELECT COALESCE(SUM(taxable_amount), 0) as taxable, COALESCE(SUM(exempt_amount), 0) as exempt, COALESCE(SUM(vat_amount), 0) as vat, COALESCE(SUM(total_amount), 0) as total FROM purchase_invoices WHERE ${whereClause}`,
        params
      );

      const salesReturns = await dbHelper.get(
        `SELECT COALESCE(SUM(total_amount), 0) as total FROM sales_returns WHERE fiscal_year_id = ? AND business_id = ? AND status = "POSTED"`,
        [fiscalYearId, context.businessId]
      );

      const purchaseReturns = await dbHelper.get(
        `SELECT COALESCE(SUM(total_amount), 0) as total FROM purchase_returns WHERE fiscal_year_id = ? AND business_id = ? AND status = "POSTED"`,
        [fiscalYearId, context.businessId]
      );

      const grossSales = (sales?.total || 0) - (salesReturns?.total || 0);
      const grossPurchases = (purchases?.total || 0) - (purchaseReturns?.total || 0);
      const grossProfit = grossSales - grossPurchases;

      return {
        success: true,
        data: {
          grossSales,
          grossPurchases,
          grossProfit,
          salesTaxable: sales?.taxable || 0,
          salesVat: sales?.vat || 0,
          purchaseTaxable: purchases?.taxable || 0,
          purchaseVat: purchases?.vat || 0,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchItems(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { query, limit = 20 } = args;
      const terms = query.toLowerCase().split(/\s+/).filter((t: string) => t.length > 0);

      let whereClause = 'WHERE i.business_id = ? AND i.is_active = 1';
      const params: any[] = [context.businessId];

      if (terms.length > 0) {
        whereClause += ' AND (';
        const termConditions = terms.map((_: string) => 'LOWER(i.name) LIKE ? OR LOWER(i.code) LIKE ? OR LOWER(i.alias) LIKE ?').join(' OR ');
        whereClause += termConditions + ')';
        for (const term of terms) {
          const likeTerm = `%${term}%`;
          params.push(likeTerm, likeTerm, likeTerm);
        }
      }

      whereClause += ' ORDER BY i.name LIMIT ?';
      params.push(limit);

      const items = await dbHelper.all(
        `SELECT i.id, i.code, i.name, i.alias, i.item_type, i.selling_price, i.purchase_price, i.mrp, i.unit_symbol, ig.name as group_name
         FROM items i
         LEFT JOIN item_groups ig ON i.item_group_id = ig.id
         ${whereClause}`,
        params
      );

      return { success: true, data: items };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchAccounts(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { query, nature, limit = 20 } = args;
      const terms = query.toLowerCase().split(/\s+/).filter((t: string) => t.length > 0);

      let whereClause = 'WHERE a.business_id = ? AND a.is_active = 1';
      const params: any[] = [context.businessId];

      if (nature) {
        whereClause += ' AND ag.nature = ?';
        params.push(nature);
      }

      if (terms.length > 0) {
        whereClause += ' AND (';
        const termConditions = terms.map((_t: string) => 'LOWER(a.name) LIKE ? OR LOWER(a.code) LIKE ?').join(' OR ');
        whereClause += termConditions + ')';
        for (const term of terms) {
          const likeTerm = `%${term}%`;
          params.push(likeTerm, likeTerm);
        }
      }

      whereClause += ' ORDER BY a.name LIMIT ?';
      params.push(limit);

      const accounts = await dbHelper.all(
        `SELECT a.*, ag.name as group_name, ag.nature as group_nature
         FROM accounts a
         LEFT JOIN account_groups ag ON a.group_id = ag.id
         ${whereClause}`,
        params
      );

      return { success: true, data: accounts };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetTrialBalance(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { AccountingService } = await import('./accounting');
      const { fiscalYearId, asOfDateAd } = args;

      const accounts = await dbHelper.all(
        `SELECT a.*, ag.name as group_name, ag.nature as group_nature,
                ayb.opening_balance, ayb.opening_balance_type
         FROM accounts a
         LEFT JOIN account_groups ag ON a.group_id = ag.id
         LEFT JOIN account_year_balances ayb ON ayb.account_id = a.id AND ayb.fiscal_year_id = ?
         WHERE a.business_id = ? AND a.is_active = 1
         ORDER BY ag.nature, a.name`,
        [fiscalYearId, context.businessId]
      );

      const balanceMap = await AccountingService.getAllAccountsBalance(fiscalYearId);
      
      let totalDebit = 0;
      let totalCredit = 0;
      const trialBalance = accounts.map(acc => {
        const bal = balanceMap.get(acc.id) || {
          balance: acc.opening_balance ? Number(acc.opening_balance) : 0,
          balanceType: (acc.opening_balance_type || 'DR') as 'DR' | 'CR',
        };
        if (bal.balanceType === 'DR') totalDebit += bal.balance;
        else totalCredit += bal.balance;
        return {
          ...acc,
          balance: bal.balance,
          balanceType: bal.balanceType,
        };
      });

      return {
        success: true,
        data: {
          accounts: trialBalance,
          totalDebit,
          totalCredit,
          isBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetOverdueCustomers(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { daysOverdue = 30, limit = 50 } = args;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOverdue);
      const cutoffAd = cutoffDate.toISOString().split('T')[0];

      const customers = await dbHelper.all(
        `SELECT c.id, c.name, c.code, c.phone, c.email, c.pan_number,
                COALESCE(SUM(si.outstanding_balance), 0) as total_outstanding,
                MIN(si.date_ad) as oldest_invoice_date,
                COUNT(si.id) as overdue_invoice_count
         FROM accounts c
         JOIN sales_invoices si ON c.id = si.customer_account_id
         WHERE c.business_id = ? AND si.business_id = ? 
           AND si.status = 'POSTED' AND si.outstanding_balance > 0
           AND si.date_ad <= ?
         GROUP BY c.id, c.name, c.code, c.phone, c.email, c.pan_number
         HAVING total_outstanding > 0
         ORDER BY total_outstanding DESC
         LIMIT ?`,
        [context.businessId, context.businessId, cutoffAd, limit]
      );

      return { success: true, data: customers };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleExplainFeature(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    const feature = args.feature.toLowerCase();
    const language = args.language || 'en';
    
    const explanations: Record<string, { en: string; ne: string; rn: string }> = {
      'sales invoice': {
        en: 'Sales Invoice (बिक्री बिल): Go to Sales > Add Sale. Select customer, date, add items with quantities and rates. Apply discounts if needed. Choose payment mode and save. The invoice will be posted and stock reduced.',
        ne: 'बिक्री बिल: बिक्री > बिक्री थप्नुहोस्। ग्राहक, मिति छान्नुहोस्, वस्तुहरू थप्नुहोस्। छुट दिनुहुन्छ। भुक्तानी तरिका छान्नुहोस् र बचत गर्नुहोस्।',
        rn: 'Sales Invoice: Sales > Add Sale. Customer, date select garnu. Items add garnu with quantity ra rate. Discount dinu parcha. Payment mode select garnu ra save garnu.',
      },
      'purchase invoice': {
        en: 'Purchase Invoice (खरिद बिल): Go to Purchases > Add Purchase. Select supplier, date, add items. Choose payment mode and save. Stock will increase.',
        ne: 'खरिद बिल: खरिद > खरिद थप्नुहोस्। आपूर्तिकर्ता, मिति छान्नुहोस्।',
        rn: 'Purchase Invoice: Purchases > Add Purchase. Supplier, date select garnu. Items add garnu.',
      },
      'credit note': {
        en: 'Credit Note (क्रेडिट नोट): Go to Sales > Add Sales Return. Select customer, optionally link to original invoice. Enter return quantity. Choose Credit Note (adjusts customer balance) or Refund (cash/bank).',
        ne: 'क्रेडिट नोट: बिक्री > बिक्री फिर्ता। ग्राहक छान्नुहोस्।',
        rn: 'Credit Note: Sales > Add Sales Return. Customer select garnu. Return quantity lekhnu.',
      },
      'debit note': {
        en: 'Debit Note (डेबिट नोट): Go to Purchases > Add Purchase Return. Similar to credit note but for supplier returns.',
        ne: 'डेबिट नोट: खरिद > खरिद फिर्ता।',
        rn: 'Debit Note: Purchases > Add Purchase Return.',
      },
      'journal voucher': {
        en: 'Journal Voucher (जनरल वाउचर): Go to Vouchers > Add Voucher. Select Journal type. Enter debit and credit accounts with amounts. Must balance. Used for adjustments, corrections, opening balances.',
        ne: 'जनरल वाउचर: वाउचर > वाउचर थप्नुहोस्।',
        rn: 'Journal Voucher: Vouchers > Add Voucher. Journal type select garnu. Debit ra credit accounts lekhnu.',
      },
      'receipt': {
        en: 'Receipt (रसिद): Go to Receipts > Add Receipt. Record money received from customer. Select customer, payment mode, amount. Reduces customer outstanding.',
        ne: 'रसिद: रसिद > रसिद थप्नुहोस्।',
        rn: 'Receipt: Receipts > Add Receipt. Customer select garnu. Amount lekhnu.',
      },
      'payment': {
        en: 'Payment (भुक्तानी): Go to Payments > Add Payment. Record money paid to supplier. Select supplier, payment mode, amount. Reduces supplier outstanding.',
        ne: 'भुक्तानी: भुक्तानी > भुक्तानी थप्नुहोस्।',
        rn: 'Payment: Payments > Add Payment. Supplier select garnu.',
      },
      'stock': {
        en: 'Stock/Inventory (स्टक): Go to Items > Items Catalog. View current stock, stock movements. Low stock items highlighted. Use Stock Summary report for detailed valuation.',
        ne: 'स्टक: वस्तु > वस्तु सूची। हालको स्टक हेर्नुहोस्।',
        rn: 'Stock: Items > Items Catalog. Current stock hernu. Low stock items highlight huncha.',
      },
      'reports': {
        en: 'Reports (रिपोर्ट): Go to Reports. Available: Sales Register, Purchase Register, Account Ledger, Stock Summary, Trial Balance, Profit & Loss, Balance Sheet, Cash Flow, Day Book.',
        ne: 'रिपोर्ट: रिपोर्ट जानुहोस्। बिक्री रजिस्टर, खरिद रजिस्टर, खाता लेजर, स्टक सारांश, ट्रायल बैलेन्स, नाफा नोक्सान।',
        rn: 'Reports: Reports januhos. Sales Register, Purchase Register, Account Ledger, Stock Summary, Trial Balance, P&L.',
      },
    };

    const explanation = explanations[feature] || explanations['reports'];
    const text = explanation[language as keyof typeof explanation] || explanation.en;

    return { success: true, data: { explanation: text, feature, language } };
  }

  private async handleNavigateToPage(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    const pageMap: Record<string, string> = {
      'dashboard': 'overview',
      'sales': 'sales-add',
      'sales list': 'sales-list',
      'purchases': 'purchases-add',
      'purchase list': 'purchases-list',
      'items': 'items',
      'accounts': 'accounts',
      'reports': 'reports',
      'receipts': 'receipts-add',
      'payments': 'payments-add',
      'vouchers': 'vouchers',
      'calendar': 'calendar',
      'settings': 'settings',
      'sales return': 'returns-sales-add',
      'sales returns list': 'returns-sales-list',
      'purchase return': 'returns-purchases-add',
      'purchase returns list': 'returns-purchases-list',
      'credit note': 'returns-sales-add',
      'debit note': 'returns-purchases-add',
      'receipt': 'receipts-add',
      'payment': 'payments-add',
      'journal': 'vouchers',
      'financial notes': 'financial-notes',
      'documents': 'documents',
    };

    const page = args.page.toLowerCase();
    const navKey = pageMap[page] || 'overview';
    const url = `/${navKey.replace('-', '/')}`;

    return {
      success: true,
      data: {
        page: navKey,
        url,
        label: args.page,
        params: args.params || {},
      },
    };
  }

  private async handleGetPlatformStats(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { periodDays = 30 } = args;
      const cutoffDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000).toISOString();

      const totalBusinesses = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status != 'DELETED'");
      const activeBusinesses = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE status = 'ACTIVE'");
      const newRegistrations = await dbHelper.get("SELECT COUNT(*) as c FROM businesses WHERE created_at >= ? AND status != 'DELETED'", [cutoffDate]);
      const totalUsers = await dbHelper.get('SELECT COUNT(DISTINCT user_id) as c FROM business_memberships WHERE is_active = 1');
      const openTickets = await dbHelper.get("SELECT COUNT(*) as c FROM support_tickets WHERE status IN ('OPEN', 'IN_PROGRESS', 'WAITING_FOR_BUSINESS')");

      return {
        success: true,
        data: {
          totalBusinesses: totalBusinesses?.c || 0,
          activeBusinesses: activeBusinesses?.c || 0,
          newRegistrations: newRegistrations?.c || 0,
          totalBusinessUsers: totalUsers?.c || 0,
          openSupportTickets: openTickets?.c || 0,
          periodDays,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetBusinessDetails(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { businessId } = args;
      const business = await dbHelper.get('SELECT * FROM businesses WHERE id = ?', [businessId]);
      if (!business) return { success: false, error: 'Business not found' };

      const settings = await dbHelper.get('SELECT * FROM business_settings WHERE business_id = ?', [businessId]);
      const members = await dbHelper.all(
        `SELECT bm.*, u.username, u.email FROM business_memberships bm JOIN users u ON bm.user_id = u.id WHERE bm.business_id = ?`,
        [businessId]
      );

      return { success: true, data: { business, settings, members } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async executeFunctionCall(
    name: string,
    args: any,
    context: { userId: number; businessId: string }
  ): Promise<any> {
    const handler = this.functionHandlers.get(name);
    if (!handler) {
      return { success: false, error: `Function ${name} not found` };
    }
    return handler(args, context);
  }
}

export const aiAssistant = AIAssistantService.getInstance();
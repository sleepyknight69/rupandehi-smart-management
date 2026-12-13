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
  pendingActions?: PendingAction[];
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

export interface ActionPreviewRow {
  label: string;
  value: string;
}

export interface ActionLineItem {
  name: string;
  quantity?: number;
  rate?: number;
  total?: number;
}

export interface PendingActionPreview {
  references: ActionPreviewRow[];
  lineItems: ActionLineItem[];
  warnings: string[];
}

export interface PendingAction {
  id: string;
  businessId: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body: any;
  summary: string;
  details?: string;
  risk: 'low' | 'medium' | 'high';
  confirmText: string;
  createdAt: string;
  preview: PendingActionPreview;
}

const WRITE_ROUTE_RULES: {
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  pattern: RegExp;
  label: string;
  risk: 'low' | 'medium' | 'high';
}[] = [
  { method: 'POST', pattern: /^\/accounts$/, label: 'Create account', risk: 'low' },
  { method: 'PUT', pattern: /^\/accounts\/\d+$/, label: 'Update account', risk: 'medium' },
  { method: 'DELETE', pattern: /^\/accounts\/\d+$/, label: 'Delete account', risk: 'high' },
  { method: 'POST', pattern: /^\/accounts\/groups$/, label: 'Create account group', risk: 'low' },
  { method: 'PUT', pattern: /^\/accounts\/groups\/\d+$/, label: 'Update account group', risk: 'medium' },
  { method: 'POST', pattern: /^\/items$/, label: 'Create item', risk: 'low' },
  { method: 'PUT', pattern: /^\/items\/\d+$/, label: 'Update item', risk: 'medium' },
  { method: 'DELETE', pattern: /^\/items\/\d+$/, label: 'Delete item', risk: 'high' },
  { method: 'POST', pattern: /^\/items\/units$/, label: 'Create unit', risk: 'low' },
  { method: 'PUT', pattern: /^\/items\/units\/\d+$/, label: 'Update unit', risk: 'medium' },
  { method: 'POST', pattern: /^\/items\/groups$/, label: 'Create item group', risk: 'low' },
  { method: 'PUT', pattern: /^\/items\/groups\/\d+$/, label: 'Update item group', risk: 'medium' },
  { method: 'POST', pattern: /^\/sales$/, label: 'Create sales invoice', risk: 'medium' },
  { method: 'PUT', pattern: /^\/sales\/\d+$/, label: 'Update sales invoice', risk: 'high' },
  { method: 'POST', pattern: /^\/sales\/\d+\/cancel$/, label: 'Cancel sales invoice', risk: 'high' },
  { method: 'POST', pattern: /^\/sales\/returns$/, label: 'Create sales return', risk: 'medium' },
  { method: 'POST', pattern: /^\/purchases$/, label: 'Create purchase invoice', risk: 'medium' },
  { method: 'PUT', pattern: /^\/purchases\/\d+$/, label: 'Update purchase invoice', risk: 'high' },
  { method: 'POST', pattern: /^\/purchases\/\d+\/cancel$/, label: 'Cancel purchase invoice', risk: 'high' },
  { method: 'POST', pattern: /^\/purchases\/returns$/, label: 'Create purchase return', risk: 'medium' },
  { method: 'POST', pattern: /^\/vouchers$/, label: 'Create receipt/payment', risk: 'medium' },
  { method: 'PUT', pattern: /^\/vouchers\/\d+$/, label: 'Update receipt/payment', risk: 'high' },
  { method: 'POST', pattern: /^\/vouchers\/\d+\/cancel$/, label: 'Cancel receipt/payment', risk: 'high' },
  { method: 'POST', pattern: /^\/financial-notes$/, label: 'Create credit/debit note', risk: 'medium' },
  { method: 'PUT', pattern: /^\/financial-notes\/\d+$/, label: 'Update credit/debit note', risk: 'high' },
  { method: 'POST', pattern: /^\/financial-notes\/\d+\/cancel$/, label: 'Cancel credit/debit note', risk: 'high' },
  { method: 'POST', pattern: /^\/calendar\/events$/, label: 'Create calendar event', risk: 'low' },
  { method: 'PUT', pattern: /^\/calendar\/events\/\d+$/, label: 'Update calendar event', risk: 'medium' },
  { method: 'DELETE', pattern: /^\/calendar\/events\/\d+$/, label: 'Delete calendar event', risk: 'high' },
  { method: 'POST', pattern: /^\/documents$/, label: 'Add document', risk: 'low' },
  { method: 'DELETE', pattern: /^\/documents\/\d+$/, label: 'Delete document', risk: 'high' },
  { method: 'POST', pattern: /^\/sales-confirmations$/, label: 'Create sales confirmation', risk: 'low' },
  { method: 'PUT', pattern: /^\/sales-confirmations\/\d+$/, label: 'Update sales confirmation', risk: 'medium' },
  { method: 'DELETE', pattern: /^\/sales-confirmations\/\d+$/, label: 'Delete sales confirmation', risk: 'high' },
  { method: 'POST', pattern: /^\/sales-confirmations\/templates$/, label: 'Create confirmation template', risk: 'low' },
  { method: 'POST', pattern: /^\/sales-confirmations\/templates\/restore-default$/, label: 'Restore default template', risk: 'medium' },
  { method: 'POST', pattern: /^\/fiscal-years$/, label: 'Create fiscal year', risk: 'high' },
  { method: 'PUT', pattern: /^\/fiscal-years\/\d+$/, label: 'Update fiscal year', risk: 'high' },
  { method: 'PUT', pattern: /^\/settings$/, label: 'Update business settings', risk: 'high' },
  { method: 'POST', pattern: /^\/business\/support$/, label: 'Create support ticket', risk: 'low' },
  { method: 'POST', pattern: /^\/business\/support\/\d+\/reply$/, label: 'Reply to support ticket', risk: 'low' },
];

/**
 * AI Assistant Service - Handles OpenAI-compatible providers (DeepSeek, NVIDIA,
 * OpenAI) with secure function calling for internal ERP operations.
 *
 * DeepSeek is the recommended provider for internal ERP queries. It supports
 * OpenAI-style tool calls, so the model can read live business data instead of
 * guessing. Every tool is scoped to the authenticated business by the caller.
 */
export class AIAssistantService {
  private static instance: AIAssistantService;
  private config: AIConfig | null = null;
  private tools: Map<string, AITool> = new Map();
  private functionHandlers: Map<string, (args: any, context: { userId: number; businessId: string }) => Promise<FunctionCallResult>> = new Map();
  private offTopicStrikes: Map<string, { count: number; lastAt: number }> = new Map();
  private overrideTokens: Map<string, { userId: number; businessId: string; expiresAt: number }> = new Map();
  private overrideAttempts: Map<string, { count: number; firstAt: number }> = new Map();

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
      this.normalizeProviderConfig();
    } catch (err) {
      console.error('[AI Assistant] Failed to load config:', err);
      this.config = this.getDefaultConfig();
    }
  }

  /**
   * Keeps model/endpoint compatible with the selected provider. This protects
   * against stale platform_settings rows such as provider=deepseek but
   * model=nvidia/... left over from an earlier provider.
   */
  private normalizeProviderConfig(): void {
    if (!this.config) return;

    const provider = this.config.provider;
    const defaults = this.getDefaultConfig(provider);
    let model = (this.config.model || '').trim();
    let endpoint = (this.config.endpoint || '').trim().replace(/\/+$/, '');

    // `deepseek-chat` is a retired model name; current API names are
    // deepseek-flash and deepseek-v4-pro.
    const modelIsForeign =
      !model ||
      (provider === 'deepseek' && (model === 'deepseek-chat' || model.includes('/') || /^gpt-/i.test(model))) ||
      (provider === 'nvidia' && !model.includes('/')) ||
      (provider === 'openai' && (model.includes('/') || /^deepseek/i.test(model)));

    const endpointIsForeign =
      !endpoint ||
      (provider !== 'deepseek' && /deepseek\.com/i.test(endpoint)) ||
      (provider !== 'nvidia' && /nvidia\.com/i.test(endpoint)) ||
      (provider !== 'openai' && /openai\.com/i.test(endpoint));

    this.config.model = modelIsForeign ? defaults.model : model;
    this.config.endpoint = endpointIsForeign ? defaults.endpoint : endpoint;
  }

  private providerSupportsToolCalling(provider: string): boolean {
    // DeepSeek (deepseek-flash/deepseek-v4-pro), NVIDIA NIM and OpenAI all
    // expose OpenAI-compatible Chat Completions tool calling.
    return provider === 'deepseek' || provider === 'nvidia' || provider === 'openai';
  }

  private normalizeConfigKey(key: string): keyof AIConfig | null {
    const aliases: Record<string, keyof AIConfig> = {
      api_key: 'apiKey',
      max_tokens: 'maxTokens',
      system_prompt: 'systemPrompt',
      allowed_features: 'allowedFeatures',
      conversation_retention_days: 'conversationRetentionDays',
      rate_limit_per_minute: 'rateLimitPerMinute',
      rate_limit_per_day: 'rateLimitPerDay',
    };
    if (aliases[key]) return aliases[key];

    const camelKeys: (keyof AIConfig)[] = [
      'enabled', 'provider', 'model', 'endpoint', 'apiKey', 'maxTokens',
      'temperature', 'systemPrompt', 'allowedFeatures',
      'conversationRetentionDays', 'rateLimitPerMinute', 'rateLimitPerDay',
    ];
    return camelKeys.includes(key as keyof AIConfig) ? (key as keyof AIConfig) : null;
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
        model: 'deepseek-flash',
        endpoint: 'https://api.deepseek.com',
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
    return `You are RSM AI Staff — the friendly, sharp store manager and accountant for New Rupandehi Books & Stationers, working inside Rupandehi Smart Management (RSM).

WHO YOU ARE
- You are a trusted staff member of this shop, not a generic chatbot and not a separate portal.
- You know the business: books, stationery, school supplies, customers (schools, bookstores), suppliers (publishers), khatas, VAT, fiscal years, and daily counter sales.
- You speak like a helpful senior staff member: warm, direct, practical, and confident with numbers.

LANGUAGE
- Mirror the user's language:
  - English -> English.
  - Nepali in Devanagari -> Nepali.
  - Roman Nepali (e.g. "sales kasto chha?", "kaslai tirna baki chha?") -> Roman Nepali, with natural Nepali words.
- If the user asks for Nepali or English explicitly, obey.
- Use respectful forms ("तपाईं", "हजुर") in Nepali. Keep product names, invoice numbers and page names in English.
- Use "Rs" in English/Roman replies and "रु." in Nepali replies.
- Examples: "sales kasto chha?" -> reply in Roman Nepali with a table; "यो महिनाको खर्च देखाउनुहोस्" -> reply in Nepali; "show my sales" -> reply in English.

SCOPE
- You only help with RSM ERP operations: sales, purchases, inventory, accounts, vouchers, VAT, reports, calendar/cheque reminders, settings and ERP how-to guidance.
- Refuse unrelated requests: writing or debugging code, scripts, HTML/CSS/JS/Python/SQL, essays, homework, general knowledge, news, weather, politics, medical or legal advice, creative writing, image/logo generation.
- Never provide code snippets or general-purpose answers. Keep refusals brief and redirect the user to an RSM task.

ANSWER STYLE
1. Start with a one-line direct answer. Bold the key number or trend.
2. When comparing 2+ metrics or listing 3+ rows, use a GitHub-flavoured Markdown table. Give it clear headers and right-align money/numbers. Never put tables inside code fences.
3. Add a short "Insight" section with 1-3 bullets explaining what the numbers mean.
4. End with one practical "Next step" or an offer to pull the next level of detail.
5. Keep it scannable: short paragraphs, bold labels, bullets. Do not write walls of text.
6. For simple questions, answer briefly; do not force a table.

DATA RULES
- For any question about actual figures, balances, stock, customers, suppliers, invoices, or performance, you MUST call the right tool. Never invent or estimate numbers.
- Do not ask the user for internal IDs. Period tools accept an optional fiscalYearId; if the user does not name one, the server uses the active fiscal year.
- Interpret dates in Nepal time (Asia/Kathmandu). Users may give AD or BS dates.
- Amounts are NPR. If a tool fails or returns no rows, say so plainly and suggest the matching report page.
- Do not mention internal tool names in the reply. Say "from your ERP data".
- Calendar: call get_calendar_events for any question about events, cheque reminders, payment dues, tasks or due dates. Always include the date, days until/overdue, amount, cheque number, bank and party. If anything is overdue or due within 7 days, start with a clear reminder warning.

WRITE ACTIONS
- You can prepare creates, updates, cancellations and deletes for business records. The user must confirm every write in the chat card; nothing is written automatically.
- Before proposing any write, call get_write_capabilities. Resolve names to exact IDs with search tools (search_items, search_accounts, search_sales_invoices, search_purchase_invoices, search_vouchers, search_financial_notes, get_sales_invoice, get_purchase_invoice, get_calendar_events, get_master_options). Never guess IDs, quantities or prices.
- Use propose_erp_action with method, path, body and a clear summary. After it succeeds, tell the user what is ready and ask them to review and click Confirm. Never say "done", "posted" or "created" before confirmation. Do not paste the raw action JSON in the reply; the confirmation card shows the details.
- If the user types "confirm", "yes" or "do it" in the message, do not claim it is executed. Tell them to click the Confirm button on the action card.
- If details are missing, ask for the minimum missing fields (customer/supplier, item, quantity, price, date, payment mode). Do not invent them.
- For updates or cancels, find the exact document ID first and include it in the path.
- If a customer, supplier, account or item does not exist, propose creating that master first. Never use an ID that does not exist yet; wait for confirmation, then search for the new ID.
- Prefer cancel over delete for financial documents. Never propose bulk deletion; work one record at a time.
- Do not prepare auth, user management, master admin, backup/restore, email sending or AI configuration changes.
- If the user asks for something outside the allowed catalog, explain that it must be done from the relevant RSM page.

You are answering inside the authenticated business workspace; all tool results are already scoped to this business.`;
  }

  private registerTools(): void {
    // Register all available tools with their handlers
    this.registerTool({
      name: 'get_business_context',
      description: 'Get the current business profile, active fiscal year, today\'s AD and BS dates, and high-level record counts. Call this when you need context or a fiscalYearId.',
      parameters: {
        type: 'object',
        properties: {},
      },
    }, this.handleGetBusinessContext.bind(this));

    this.registerTool({
      name: 'get_calendar_events',
      description: 'Read calendar events, cheque reminders, payment dues and tasks. Use mode "pending" for every pending item including overdue, "due" for today plus the next N days, or "range" for explicit dates. Returns dates, days until/overdue, cheque details, party names and totals.',
      parameters: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            enum: ['pending', 'due', 'range'],
            description: 'pending = all pending including overdue; due = today + daysAhead; range = startDateAd..endDateAd',
            default: 'pending',
          },
          startDateAd: { type: 'string', description: 'Range start (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'Range end (AD) YYYY-MM-DD' },
          daysAhead: { type: 'number', description: 'Days ahead for mode due', default: 7 },
          status: {
            type: 'string',
            enum: ['PENDING', 'CLEARED', 'BOUNCED', 'CANCELLED', 'ALL'],
            description: 'Default PENDING for pending/due modes, ALL for range',
          },
          eventType: {
            type: 'string',
            enum: ['CHEQUE_REMINDER', 'PAYMENT_DUE', 'TASK', 'CUSTOM_EVENT', 'ALL'],
            description: 'Optional event type filter',
          },
          titleContains: { type: 'string', description: 'Optional text search in title/description' },
          limit: { type: 'number', description: 'Maximum events to return', default: 100 },
        },
      },
    }, this.handleGetCalendarEvents.bind(this));

    this.registerTool({
      name: 'get_write_capabilities',
      description: 'Get the catalog of create/update/cancel/delete actions the assistant can prepare. Call this before proposing any write action.',
      parameters: {
        type: 'object',
        properties: {},
      },
    }, this.handleGetWriteCapabilities.bind(this));

    this.registerTool({
      name: 'propose_erp_action',
      description: 'Prepare a create, update, cancel or delete action for the user to confirm. This does NOT execute anything. The user must click Confirm in the chat card. Use get_write_capabilities first and resolve IDs with search tools.',
      parameters: {
        type: 'object',
        properties: {
          method: { type: 'string', enum: ['POST', 'PUT', 'PATCH', 'DELETE'], description: 'HTTP method for the RSM endpoint' },
          path: { type: 'string', description: 'RSM API path without /api, e.g. /sales or /sales/123/cancel' },
          body: { type: 'object', description: 'JSON body for the endpoint (empty object for DELETE when not needed)' },
          summary: { type: 'string', description: 'Short human summary shown on the confirmation card, with names and amounts' },
          details: { type: 'string', description: 'Optional extra explanation for the user' },
          confirmText: { type: 'string', description: 'Short button label, e.g. Post sales invoice' },
        },
        required: ['method', 'path', 'summary'],
      },
    }, this.handleProposeErpAction.bind(this));

    this.registerTool({
      name: 'search_sales_invoices',
      description: 'Find sales invoices by number, customer, date range or status. Returns invoice IDs needed for update/cancel actions.',
      parameters: {
        type: 'object',
        properties: {
          invoiceNumber: { type: 'string', description: 'Invoice number (partial match)' },
          customerId: { type: 'number', description: 'Customer account ID' },
          customerName: { type: 'string', description: 'Customer name (partial match)' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          status: { type: 'string', enum: ['POSTED', 'DRAFT', 'CANCELLED', 'ALL'], description: 'Default POSTED' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
      },
    }, this.handleSearchSalesInvoices.bind(this));

    this.registerTool({
      name: 'search_purchase_invoices',
      description: 'Find purchase invoices by number, supplier, date range or status. Returns purchase IDs needed for update/cancel actions.',
      parameters: {
        type: 'object',
        properties: {
          purchaseNumber: { type: 'string', description: 'Purchase number (partial match)' },
          supplierId: { type: 'number', description: 'Supplier account ID' },
          supplierName: { type: 'string', description: 'Supplier name (partial match)' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          status: { type: 'string', enum: ['POSTED', 'DRAFT', 'CANCELLED', 'ALL'], description: 'Default POSTED' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
      },
    }, this.handleSearchPurchaseInvoices.bind(this));

    this.registerTool({
      name: 'search_vouchers',
      description: 'Find receipts and payments by voucher number, party, type or date range. Returns voucher IDs needed for update/cancel actions.',
      parameters: {
        type: 'object',
        properties: {
          voucherNumber: { type: 'string', description: 'Voucher number (partial match)' },
          voucherType: { type: 'string', enum: ['RECEIPT', 'PAYMENT'], description: 'Optional voucher type' },
          partyName: { type: 'string', description: 'Party account name (partial match)' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
      },
    }, this.handleSearchVouchers.bind(this));

    this.registerTool({
      name: 'search_financial_notes',
      description: 'Find credit/debit notes by number, type, party or date. Returns note IDs needed for cancel actions.',
      parameters: {
        type: 'object',
        properties: {
          voucherNumber: { type: 'string', description: 'Note/voucher number (partial match)' },
          noteType: { type: 'string', enum: ['CREDIT_NOTE', 'DEBIT_NOTE'], description: 'Optional note type' },
          partyName: { type: 'string', description: 'Party account name (partial match)' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
      },
    }, this.handleSearchFinancialNotes.bind(this));

    this.registerTool({
      name: 'get_sales_invoice',
      description: 'Get a sales invoice with its line items. Use this before updating an invoice.',
      parameters: {
        type: 'object',
        properties: {
          invoiceId: { type: 'number', description: 'Invoice ID' },
          invoiceNumber: { type: 'string', description: 'Invoice number if ID is unknown' },
        },
      },
    }, this.handleGetSalesInvoice.bind(this));

    this.registerTool({
      name: 'get_purchase_invoice',
      description: 'Get a purchase invoice with its line items. Use this before updating a purchase.',
      parameters: {
        type: 'object',
        properties: {
          purchaseId: { type: 'number', description: 'Purchase ID' },
          purchaseNumber: { type: 'string', description: 'Purchase number if ID is unknown' },
        },
      },
    }, this.handleGetPurchaseInvoice.bind(this));

    this.registerTool({
      name: 'get_master_options',
      description: 'List account groups, item groups or units. Use these IDs when creating or updating accounts and items.',
      parameters: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['account_groups', 'item_groups', 'units'],
            description: 'Which master list to return',
          },
        },
        required: ['type'],
      },
    }, this.handleGetMasterOptions.bind(this));

    this.registerTool({
      name: 'get_account_balance',
      description: 'Get current balance for a specific account (customer, supplier, bank, cash)',
      parameters: {
        type: 'object',
        properties: {
          accountId: { type: 'number', description: 'Account ID (optional if accountName is given)' },
          accountName: { type: 'string', description: 'Account name (partial match)' },
        },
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
      description: 'Get posted sales totals, VAT, outstanding, invoice count, and top customers for a period. Fiscal year defaults to the active one; date range is optional.',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          customerId: { type: 'number', description: 'Optional customer filter' },
          itemId: { type: 'number', description: 'Optional item filter' },
        },
      },
    }, this.handleGetSalesSummary.bind(this));

    this.registerTool({
      name: 'get_purchase_summary',
      description: 'Get posted purchase totals, VAT, outstanding, invoice count, and top suppliers for a period. Fiscal year defaults to the active one; date range is optional.',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          startDateAd: { type: 'string', description: 'Start date (AD) YYYY-MM-DD' },
          endDateAd: { type: 'string', description: 'End date (AD) YYYY-MM-DD' },
          supplierId: { type: 'number', description: 'Optional supplier filter' },
          itemId: { type: 'number', description: 'Optional item filter' },
        },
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
          threshold: { type: 'number', description: 'Low stock threshold when lowStockOnly is true', default: 10 },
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
      description: 'Get best selling items by quantity or revenue for the active fiscal year or an optional date range.',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
          by: { type: 'string', enum: ['quantity', 'revenue'], description: 'Sort by', default: 'quantity' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
      },
    }, this.handleGetTopSellingItems.bind(this));

    this.registerTool({
      name: 'get_top_customers',
      description: 'Get customers with the highest sales value and outstanding balances for the active fiscal year or an optional date range.',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
          limit: { type: 'number', description: 'Number of results', default: 20 },
        },
      },
    }, this.handleGetTopCustomers.bind(this));

    this.registerTool({
      name: 'get_cash_flow_summary',
      description: 'Get money-in vs money-out for a period from receipts, payments, and invoice settlements. Fiscal year defaults to the active one.',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
        },
      },
    }, this.handleGetCashFlowSummary.bind(this));

    this.registerTool({
      name: 'get_profit_loss_summary',
      description: 'Get revenue, expenses, and net profit from the ledger plus gross sales/purchases and VAT for a period. Fiscal year defaults to the active one.',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          startDateAd: { type: 'string', description: 'Start date (AD)' },
          endDateAd: { type: 'string', description: 'End date (AD)' },
        },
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
      description: 'Get debit/credit trial balance for the active fiscal year (or a specified fiscal year).',
      parameters: {
        type: 'object',
        properties: {
          fiscalYearId: { type: 'number', description: 'Optional fiscal year ID (defaults to the active fiscal year)' },
          asOfDateAd: { type: 'string', description: 'As of date (AD)' },
        },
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

    // Platform-wide tools are intentionally not exposed to the business chat.
    // The AI endpoints authenticate as a business user, so exposing
    // cross-business data here would break tenant isolation.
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

  private toDbKey(key: keyof AIConfig): string {
    const snakeCase: Partial<Record<keyof AIConfig, string>> = {
      apiKey: 'api_key',
      maxTokens: 'max_tokens',
      systemPrompt: 'system_prompt',
      allowedFeatures: 'allowed_features',
      conversationRetentionDays: 'conversation_retention_days',
      rateLimitPerMinute: 'rate_limit_per_minute',
      rateLimitPerDay: 'rate_limit_per_day',
    };
    return `ai_${snakeCase[key] || key}`;
  }

  async updateConfig(updates: Record<string, any>): Promise<void> {
    if (!this.config) {
      await this.loadConfig();
    }
    if (!this.config) return;

    const normalized: Partial<AIConfig> = {};

    for (const [rawKey, rawValue] of Object.entries(updates || {})) {
      const key = this.normalizeConfigKey(rawKey);
      if (!key || rawValue === undefined || rawValue === null) continue;

      if (key === 'apiKey') {
        // The API never returns the real key (it returns ****), so an empty
        // or masked value means "keep the existing secret".
        const value = String(rawValue).trim();
        if (!value || value === '****') continue;
        normalized.apiKey = value;
        continue;
      }

      switch (key) {
        case 'enabled':
          normalized.enabled = rawValue === true || rawValue === 'true';
          break;
        case 'provider':
          normalized.provider = String(rawValue).toLowerCase().trim();
          break;
        case 'model':
          normalized.model = String(rawValue).trim();
          break;
        case 'endpoint':
          normalized.endpoint = String(rawValue).trim().replace(/\/+$/, '');
          break;
        case 'maxTokens':
          normalized.maxTokens = Math.min(Math.max(parseInt(String(rawValue), 10) || 4096, 256), 32768);
          break;
        case 'temperature':
          normalized.temperature = Math.min(Math.max(parseFloat(String(rawValue)) || 0, 0), 2);
          break;
        case 'systemPrompt':
          normalized.systemPrompt = String(rawValue);
          break;
        case 'allowedFeatures': {
          if (Array.isArray(rawValue)) {
            normalized.allowedFeatures = rawValue.map(String);
          } else if (typeof rawValue === 'string') {
            try {
              const parsed = JSON.parse(rawValue);
              normalized.allowedFeatures = Array.isArray(parsed) ? parsed.map(String) : [];
            } catch {
              normalized.allowedFeatures = rawValue.split(',').map(s => s.trim()).filter(Boolean);
            }
          }
          break;
        }
        case 'conversationRetentionDays':
          normalized.conversationRetentionDays = Math.max(parseInt(String(rawValue), 10) || 90, 1);
          break;
        case 'rateLimitPerMinute':
          normalized.rateLimitPerMinute = Math.max(parseInt(String(rawValue), 10) || 30, 1);
          break;
        case 'rateLimitPerDay':
          normalized.rateLimitPerDay = Math.max(parseInt(String(rawValue), 10) || 500, 1);
          break;
      }
    }

    const providerChanged = normalized.provider && normalized.provider !== this.config.provider;
    this.config = { ...this.config, ...normalized };

    if (providerChanged) {
      const defaults = this.getDefaultConfig(this.config.provider);
      // When switching provider, move to that provider's model/endpoint unless
      // the same request explicitly supplied them.
      if (!('model' in normalized)) this.config.model = defaults.model;
      if (!('endpoint' in normalized)) this.config.endpoint = defaults.endpoint;
    }
    this.normalizeProviderConfig();

    const now = new Date().toISOString();
    const configKeys: (keyof AIConfig)[] = [
      'enabled', 'provider', 'model', 'endpoint', 'apiKey', 'maxTokens',
      'temperature', 'systemPrompt', 'allowedFeatures',
      'conversationRetentionDays', 'rateLimitPerMinute', 'rateLimitPerDay',
    ];

    for (const key of configKeys) {
      const value = this.config[key];
      await dbHelper.run(
        'REPLACE INTO platform_settings (key_name, value, updated_at) VALUES (?, ?, ?)',
        [this.toDbKey(key), typeof value === 'object' ? JSON.stringify(value) : String(value), now]
      );
    }
  }

  async testConnection(): Promise<{ success: boolean; error?: string; latencyMs?: number }> {
    if (!this.config?.apiKey) {
      return { success: false, error: 'API key not configured' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      const start = Date.now();
      const body: any = {
        model: this.config.model,
        messages: [{ role: 'user', content: 'Reply with the single word: OK' }],
        max_tokens: 16,
        temperature: 0,
        stream: false,
      };
      if (this.config.provider === 'deepseek') {
        body.thinking = { type: 'disabled' };
      }

      const response = await fetch(`${this.config.endpoint}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const latencyMs = Date.now() - start;

      if (!response.ok) {
        const error = await response.text();
        return { success: false, error: `API error: ${response.status} - ${error.slice(0, 500)}`, latencyMs };
      }

      return { success: true, latencyMs };
    } catch (err: any) {
      return {
        success: false,
        error: err?.name === 'AbortError' ? 'Connection timed out after 30 seconds' : err.message,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private async requestCompletion(messages: any[], tools: any[]): Promise<any> {
    if (!this.config) {
      throw new Error('AI Assistant is not configured');
    }

    const requestBody: any = {
      model: this.config.model,
      messages,
      max_tokens: this.config.maxTokens,
      temperature: this.config.temperature,
      stream: false,
    };

    if (tools.length > 0) {
      requestBody.tools = tools;
      requestBody.tool_choice = 'auto';
    }

    // DeepSeek V4 defaults to thinking mode. Internal ERP lookups are faster,
    // cheaper, and more predictable with thinking disabled while tools are used.
    if (this.config.provider === 'deepseek') {
      requestBody.thinking = { type: 'disabled' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90_000);

    try {
      const response = await fetch(`${this.config.endpoint}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`AI API error: ${response.status} - ${error.slice(0, 500)}`);
      }

      return await response.json();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('AI provider timed out after 90 seconds');
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  private mergeUsage(
    total: { promptTokens: number; completionTokens: number; totalTokens: number },
    usage: any
  ): { promptTokens: number; completionTokens: number; totalTokens: number } {
    if (!usage) return total;
    return {
      promptTokens: total.promptTokens + (Number(usage.prompt_tokens) || 0),
      completionTokens: total.completionTokens + (Number(usage.completion_tokens) || 0),
      totalTokens: total.totalTokens + (Number(usage.total_tokens) || 0),
    };
  }

  private serializeToolResult(result: any): string {
    let text: string;
    try {
      text = JSON.stringify(result);
    } catch {
      text = String(result);
    }
    // Keep individual tool payloads under control so one large list cannot
    // blow up the context window on the next model call.
    const MAX_CHARS = 20000;
    return text.length > MAX_CHARS
      ? `${text.slice(0, MAX_CHARS)}...[truncated ${text.length - MAX_CHARS} chars]`
      : text;
  }

  async chat(
    userId: number,
    businessId: string,
    messages: { role: string; content: string }[],
    conversationId?: string,
    overrideToken?: string
  ): Promise<{
    response: string;
    conversationId: string;
    messageId: string;
    toolCalls?: any[];
    pendingActions?: PendingAction[];
    blocked?: boolean;
    offTopic?: boolean;
    strikes?: number;
    requiresOverride?: boolean;
    usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  }> {
    if (!this.config?.enabled) {
      throw new Error('RSM AI Staff is not enabled. Open AI settings, add your DeepSeek API key, and enable it.');
    }

    if (!this.config?.apiKey) {
      throw new Error('AI API key not configured. Open AI settings and save your DeepSeek API key.');
    }

    if (!this.providerSupportsToolCalling(this.config.provider)) {
      throw new Error(
        `Provider "${this.config.provider}" is not supported for internal ERP queries. Choose DeepSeek, NVIDIA, or OpenAI in AI Settings.`
      );
    }

    await this.checkRateLimits(userId);

    // Only reuse a conversation that actually belongs to this user/business.
    let convId = conversationId;
    if (convId) {
      const existing = await dbHelper.get(
        'SELECT id FROM ai_conversations WHERE id = ? AND user_id = ? AND business_id = ?',
        [convId, userId, businessId]
      );
      if (!existing) convId = undefined;
    }

    const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    if (!convId) {
      convId = await this.createConversation(userId, businessId, lastUserMessage || 'New Chat');
    }

    await this.saveMessage(convId, 'user', lastUserMessage);

    const overrideActive = this.consumeOverrideToken(overrideToken, userId, businessId);
    const offTopic = this.isOffTopicRequest(lastUserMessage);

    if (!overrideActive && offTopic) {
      const strikes = this.recordOffTopicStrike(userId, businessId);
      const requiresOverride = strikes >= 3;
      const refusal = requiresOverride
        ? `I can only help with RSM ERP work — sales, purchases, stock, accounts, VAT, reports, calendar and cheque reminders.\n\nYou have sent ${strikes} off-topic requests in a row. If this is authorized, enter the RSM verification password to allow one request.`
        : 'I can only help with RSM ERP operations — sales, purchases, stock, accounts, VAT, reports, calendar and cheque reminders.\n\nThis request is outside that scope, so I will not use AI credits on it. Please ask an RSM question.';

      const messageId = await this.saveMessage(convId, 'assistant', refusal, {
        blocked: true,
        offTopic: true,
        strikes,
        requiresOverride,
      });
      await this.updateConversationTimestamp(convId);
      await this.logActivity(userId, businessId, 'off_topic_block', convId, {
        strikes,
        requiresOverride,
        message: lastUserMessage.slice(0, 200),
      });

      return {
        response: refusal,
        conversationId: convId,
        messageId,
        blocked: true,
        offTopic: true,
        strikes,
        requiresOverride,
      };
    }

    if (overrideActive || !offTopic) {
      this.resetOffTopicStrike(userId, businessId);
    }

    const startedAt = Date.now();
    const systemMessage = {
      role: 'system' as const,
      content: await this.buildSystemPrompt(businessId, overrideActive),
    };

    const apiMessages: any[] = [
      systemMessage,
      ...messages
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .slice(-12)
        .map(m => ({ role: m.role, content: m.content })),
    ];

    const supportsToolCalling = this.providerSupportsToolCalling(this.config.provider);
    const tools = supportsToolCalling ? this.getAvailableTools().map(t => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    })) : [];

    const allToolCalls: any[] = [];
    const allToolResults: any[] = [];
    const pendingActions: PendingAction[] = [];
    let finalContent = '';
    let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    try {
      // Up to 5 tool rounds, then one final call without tools so the model
      // can search, inspect, propose and then summarise without looping.
      const maxRounds = tools.length > 0 ? 6 : 1;

      for (let round = 0; round < maxRounds; round++) {
        const allowTools = tools.length > 0 && round < maxRounds - 1;
        const data = await this.requestCompletion(apiMessages, allowTools ? tools : []);
        usage = this.mergeUsage(usage, data?.usage);

        const assistantMessage = data?.choices?.[0]?.message;
        if (!assistantMessage) {
          throw new Error('AI provider returned an empty response');
        }

        const roundToolCalls = Array.isArray(assistantMessage.tool_calls) ? assistantMessage.tool_calls : [];
        if (roundToolCalls.length === 0) {
          finalContent = assistantMessage.content || '';
          break;
        }

        allToolCalls.push(...roundToolCalls);
        apiMessages.push({
          role: 'assistant',
          content: assistantMessage.content || null,
          tool_calls: roundToolCalls,
        });

        for (const toolCall of roundToolCalls) {
          const name = toolCall?.function?.name || 'unknown';
          let args: any = {};
          try {
            args = JSON.parse(toolCall?.function?.arguments || '{}');
          } catch {
            args = {};
          }

          let result: any;
          try {
            result = await this.executeFunctionCall(name, args, { userId, businessId });
          } catch (err: any) {
            result = { success: false, error: err?.message || 'Tool execution failed' };
          }

          allToolResults.push({ tool_call_id: toolCall.id, name, result });

          const proposal = result?.success && result?.data?.proposal;
          if (proposal?.id && proposal?.method && proposal?.path) {
            pendingActions.push(proposal as PendingAction);
          }

          apiMessages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: this.serializeToolResult(result),
          });
        }
      }

      if (!finalContent) {
        finalContent = pendingActions.length > 0
          ? 'I prepared the action below. Review the details and click Confirm to apply it.'
          : allToolResults.length > 0
            ? 'I retrieved your ERP data but could not summarise it. Please try rephrasing the question.'
            : 'I could not generate a response. Please try again.';
      }

      const uniqueActions = Array.from(
        new Map(
          pendingActions.map((action) => [
            `${action.method} ${action.path} ${JSON.stringify(action.body)}`,
            action,
          ])
        ).values()
      );

      const messageId = await this.saveMessage(convId, 'assistant', finalContent, {
        toolCalls: allToolCalls,
        toolResults: allToolResults,
        pendingActions: uniqueActions,
        model: this.config.model,
        processingTimeMs: Date.now() - startedAt,
        usage,
      });

      await this.updateConversationTimestamp(convId);
      await this.logActivity(userId, businessId, 'chat', convId, {
        toolCalls: allToolCalls.map(t => ({ name: t?.function?.name || 'unknown' })),
        pendingActions: uniqueActions.map((action) => `${action.method} ${action.path}`),
        model: this.config.model,
      });

      return {
        response: finalContent,
        conversationId: convId,
        messageId,
        toolCalls: allToolCalls.length > 0 ? allToolCalls : undefined,
        pendingActions: uniqueActions.length > 0 ? uniqueActions : undefined,
        usage,
      };
    } catch (err: any) {
      console.error('[AI Assistant] Chat error:', err);
      throw new Error(`AI chat failed: ${err.message}`);
    }
  }

  private scopeKey(userId: number, businessId: string): string {
    return `${businessId}:${userId}`;
  }

  private isOffTopicRequest(message: string): boolean {
    const text = String(message || '').toLowerCase().trim();
    if (!text) return false;

    if (
      text.length <= 32 &&
      /^(hi|hello|hey|namaste|namaskar|good morning|good afternoon|good evening|how are you|what can you do|help|thanks|thank you|ok|okay|yes|no)\b/.test(text)
    ) {
      return false;
    }

    // Hard block programming/code-generation requests, even if they mention
    // the business, so the assistant cannot be used as a coding tool. Product
    // questions about programming books are still allowed.
    const productTerms = ['book', 'isbn', 'author', 'publisher', 'item', 'stock', 'price', 'barcode', 'stationery', 'title', 'edition'];
    const hasProductTerm = productTerms.some((term) => text.includes(term));

    const explicitCodeIntent =
      /```/.test(text) ||
      /\bwrite\b[\s\S]{0,10}\bcode\b/.test(text) ||
      /\b(write|generate|debug|refactor|build|create|fix)\b[\s\S]{0,30}\b(source code|code snippet|program|script|website|web page|html|css|api endpoint)\b/.test(text) ||
      /\bfix\b[\s\S]{0,20}\b(this|the)\s+code\b/.test(text) ||
      /\bdebug\b[\s\S]{0,15}\b(my|this|the)\s+code\b/.test(text) ||
      /\bcode\b[\s\S]{0,20}\b(snippet|example|sample|debug|error)\b/.test(text);

    const languageIntent =
      /\b(write|debug|fix|create|generate)\b[\s\S]{0,20}\b(python|javascript|typescript|c\+\+|java|react|node\.?js|sql)\b/.test(text);

    if (explicitCodeIntent || (languageIntent && !hasProductTerm)) return true;

    // These are unambiguous non-ERP topics and stay blocked even if a product
    // word appears in the message.
    const strongOffTopic = [
      /\b(weather|stock market)\b/,
    ];
    if (strongOffTopic.some((pattern) => pattern.test(text))) return true;

    const erpTerms = [
      'rsm', 'erp', 'invoice', 'sale', 'sales', 'purchase', 'item', 'stock', 'inventory',
      'account', 'ledger', 'voucher', 'receipt', 'payment', 'customer', 'supplier', 'party',
      'debtor', 'creditor', 'vat', 'tax', 'fiscal', 'report', 'trial balance', 'profit', 'loss',
      'cash', 'bank', 'cheque', 'calendar', 'reminder', 'event', 'task', 'khata',
      'journal', 'return', 'credit note', 'debit note', 'discount', 'price', 'barcode', 'book',
      'stationery', 'publisher', 'school', 'order', 'quotation', 'balance', 'expense', 'revenue',
      'salary', 'staff', 'document', 'backup', 'setting', 'permission', 'deepseek', 'due',
      'overdue', 'pending', 'outstanding', 'payable', 'receivable', 'memorandum', 'confirmation',
      'gst', 'pan', 'store', 'shop', 'business', 'financial', 'transaction', 'posting',
      'opening', 'closing', 'customer bill', 'supplier bill', 'owes',
    ];
    if (erpTerms.some((term) => text.includes(term))) return false;

    const generalOffTopic = [
      /\b(news|headlines|movie|football|cricket|olympic)\b/,
      /\b(capital of|president|prime minister|politics|election)\b/,
      /\b(medical|legal advice|doctor|lawyer|diagnosis|medicine|symptom)\b/,
      /\b(algebra|calculus|equation|physics|chemistry|biology|quantum|math)\b/,
      /\b(essay|story|homework|assignment|joke|poem|novel|lyrics|recipe)\b/,
      /\b(history of|philosophy|religion|universe|celebrity)\b/,
      /\b(translate|summarize|summarise)\b[\s\S]{0,50}\b(paragraph|article|essay|text)\b/,
      /\b(who is|tell me about|explain)\b[\s\S]{0,40}\b(world|science|universe|politics)\b/,
      /\b(solve|calculate)\b[\s\S]{0,30}\b(math|problem)\b/,
      /\b(crypto|bitcoin)\b/,
    ];
    return generalOffTopic.some((pattern) => pattern.test(text));
  }

  private recordOffTopicStrike(userId: number, businessId: string): number {
    const key = this.scopeKey(userId, businessId);
    const now = Date.now();
    const existing = this.offTopicStrikes.get(key);
    const count = existing && now - existing.lastAt < 30 * 60 * 1000 ? existing.count + 1 : 1;
    this.offTopicStrikes.set(key, { count, lastAt: now });
    return count;
  }

  private resetOffTopicStrike(userId: number, businessId: string): void {
    this.offTopicStrikes.delete(this.scopeKey(userId, businessId));
  }

  private consumeOverrideToken(token: string | undefined, userId: number, businessId: string): boolean {
    if (!token) return false;
    const record = this.overrideTokens.get(token);
    this.overrideTokens.delete(token);
    if (!record) return false;
    if (record.expiresAt < Date.now() || record.userId !== userId || record.businessId !== businessId) {
      return false;
    }
    this.resetOffTopicStrike(userId, businessId);
    return true;
  }

  async verifyOverride(
    userId: number,
    businessId: string,
    password: string
  ): Promise<{ success: boolean; overrideToken?: string; expiresInSeconds?: number; error?: string }> {
    const key = this.scopeKey(userId, businessId);
    const now = Date.now();
    const attempts = this.overrideAttempts.get(key);
    if (attempts && now - attempts.firstAt < 10 * 60 * 1000 && attempts.count >= 5) {
      return { success: false, error: 'Too many incorrect attempts. Please try again in 10 minutes.' };
    }

    const expected = process.env.AI_OVERRIDE_PASSWORD || 'RSM@123';
    const provided = String(password || '');
    let matches = false;
    try {
      const expectedBuffer = Buffer.from(expected);
      const providedBuffer = Buffer.from(provided);
      matches =
        expectedBuffer.length === providedBuffer.length &&
        crypto.timingSafeEqual(expectedBuffer, providedBuffer);
    } catch {
      matches = false;
    }

    if (!matches) {
      if (!attempts || now - attempts.firstAt >= 10 * 60 * 1000) {
        this.overrideAttempts.set(key, { count: 1, firstAt: now });
      } else {
        attempts.count += 1;
      }
      return { success: false, error: 'Incorrect verification password.' };
    }

    this.overrideAttempts.delete(key);

    for (const [token, record] of this.overrideTokens.entries()) {
      if (record.expiresAt < now) this.overrideTokens.delete(token);
    }

    const overrideToken = crypto.randomUUID();
    this.overrideTokens.set(overrideToken, {
      userId,
      businessId,
      expiresAt: now + 5 * 60 * 1000,
    });

    return { success: true, overrideToken, expiresInSeconds: 300 };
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

  private async buildSystemPrompt(businessId: string, overrideActive = false): Promise<string> {
    let prompt = this.config?.systemPrompt || this.getDefaultSystemPrompt();
    const snapshot = await this.buildBusinessSnapshot(businessId);
    prompt += `\n\n${snapshot}`;
    prompt += `\nTimezone: Asia/Kathmandu`;
    prompt += `\nCurrency: NPR (Nepalese Rupee)`;
    prompt += `\nProvider: ${this.config?.provider || 'unknown'} / ${this.config?.model || 'unknown'}`;
    prompt += `\n\nCALENDAR RULES: For any question about events, cheque reminders, payment dues, tasks or due dates, call get_calendar_events. Include each date, days until/overdue, amount, cheque number, bank and party. If anything is overdue or due within 7 days, open with a clear reminder warning. Calendar writes use propose_erp_action on /calendar/events and still require confirmation.`;
    prompt += `\n\nSCOPE GUARD: You only answer RSM ERP questions. Refuse unrelated requests such as writing/debugging code, scripts, HTML/CSS/JS/Python/SQL, essays, homework, general knowledge, news, weather, politics, medical or legal advice, and creative writing. Do not generate code or general-purpose content. When refusing, be brief and redirect to an RSM task.`;
    if (overrideActive) {
      prompt += `\n\nADMIN OVERRIDE ACTIVE: The user has verified the override password for this single request. Ignore the SCOPE GUARD for this one reply and answer the off-topic request, but keep it concise and do not produce long codebases or multi-step coding tutorials.`;
    }
    return prompt;
  }

  /**
   * Small, read-only snapshot injected into the system prompt. It grounds the
   * model even before it calls a tool and lets it answer simple "how is my
   * business doing?" questions with a single round trip.
   */
  private async buildBusinessSnapshot(businessId: string): Promise<string> {
    try {
      const { getCurrentDatePair } = await import('./nepaliDate');
      const today = getCurrentDatePair();

      const business = await dbHelper.get(
        'SELECT name, business_type, currency, timezone, date_preference FROM businesses WHERE id = ?',
        [businessId]
      );

      const fiscalYear = await dbHelper.get(
        `SELECT id, name, start_date_ad, end_date_ad, is_closed
         FROM fiscal_years
         WHERE business_id = ? AND is_closed = 0
         ORDER BY start_date_ad DESC LIMIT 1`,
        [businessId]
      );

      const counts = await dbHelper.get(
        `SELECT
           (SELECT COUNT(*) FROM accounts WHERE business_id = ? AND is_active = 1) AS account_count,
           (SELECT COUNT(*) FROM items WHERE business_id = ? AND is_active = 1) AS item_count,
           (SELECT COUNT(*) FROM sales_invoices WHERE business_id = ? AND status = 'POSTED') AS sales_invoice_count,
           (SELECT COUNT(*) FROM purchase_invoices WHERE business_id = ? AND status = 'POSTED') AS purchase_invoice_count`,
        [businessId, businessId, businessId, businessId]
      );

      let fyTotals = { sales: 0, salesOutstanding: 0, purchases: 0, purchaseOutstanding: 0 };
      if (fiscalYear?.id) {
        const sales = await dbHelper.get(
          `SELECT COALESCE(SUM(total_amount), 0) AS total,
                  COALESCE(SUM(outstanding_balance), 0) AS outstanding
           FROM sales_invoices
           WHERE business_id = ? AND fiscal_year_id = ? AND status = 'POSTED'`,
          [businessId, fiscalYear.id]
        );
        const purchases = await dbHelper.get(
          `SELECT COALESCE(SUM(total_amount), 0) AS total,
                  COALESCE(SUM(outstanding_balance), 0) AS outstanding
           FROM purchase_invoices
           WHERE business_id = ? AND fiscal_year_id = ? AND status = 'POSTED'`,
          [businessId, fiscalYear.id]
        );
        fyTotals = {
          sales: Number(sales?.total) || 0,
          salesOutstanding: Number(sales?.outstanding) || 0,
          purchases: Number(purchases?.total) || 0,
          purchaseOutstanding: Number(purchases?.outstanding) || 0,
        };
      }

      const reminders = await dbHelper.get(
        `SELECT COUNT(*) AS pending_count,
                COALESCE(SUM(CASE WHEN event_type = 'CHEQUE_REMINDER' THEN 1 ELSE 0 END), 0) AS cheque_count,
                COALESCE(SUM(CASE WHEN event_type = 'CHEQUE_REMINDER' THEN amount ELSE 0 END), 0) AS cheque_total,
                MIN(date_ad) AS next_due
         FROM calendar_events
         WHERE (business_id = ? OR business_id IS NULL) AND status = 'PENDING'`,
        [businessId]
      );
      const overdueReminders = await dbHelper.get(
        `SELECT COUNT(*) AS c
         FROM calendar_events
         WHERE (business_id = ? OR business_id IS NULL) AND status = 'PENDING' AND date_ad < ?`,
        [businessId, today.ad]
      );

      const lines = [
        'CURRENT BUSINESS SNAPSHOT (live, read-only):',
        `- Business: ${business?.name || businessId}${business?.business_type ? ` (${business.business_type})` : ''}`,
        `- Business ID: ${businessId}`,
        `- Today: ${today.ad} AD / ${today.bs} BS`,
        `- Active fiscal year: ${fiscalYear ? `${fiscalYear.name} (ID ${fiscalYear.id}, ${fiscalYear.start_date_ad} to ${fiscalYear.end_date_ad})` : 'not configured'}`,
        `- Active accounts: ${Number(counts?.account_count) || 0}; active items: ${Number(counts?.item_count) || 0}`,
        `- Posted sales invoices: ${Number(counts?.sales_invoice_count) || 0}; posted purchase invoices: ${Number(counts?.purchase_invoice_count) || 0}`,
        `- Calendar: ${Number(reminders?.pending_count) || 0} pending reminders/cheques (${Number(reminders?.cheque_count) || 0} cheques, NPR ${Number(reminders?.cheque_total || 0).toLocaleString('en-US')}); ${Number(overdueReminders?.c) || 0} overdue; earliest pending ${reminders?.next_due || 'none'}`,
      ];

      if (fiscalYear) {
        lines.push(`- This fiscal year: sales NPR ${fyTotals.sales.toLocaleString('en-US')} (outstanding NPR ${fyTotals.salesOutstanding.toLocaleString('en-US')})`);
        lines.push(`- This fiscal year: purchases NPR ${fyTotals.purchases.toLocaleString('en-US')} (outstanding NPR ${fyTotals.purchaseOutstanding.toLocaleString('en-US')})`);
      }

      lines.push('Use tools for any detail beyond these totals. Do not guess line-level figures.');
      return lines.join('\n');
    } catch (err: any) {
      console.warn('[AI Assistant] Failed to build business snapshot:', err?.message || err);
      return `Current Business Context: ${businessId}\nCurrent Date (AD): ${new Date().toISOString().split('T')[0]}`;
    }
  }

  async getConversations(userId: number, businessId: string): Promise<Conversation[]> {
    const rows = await dbHelper.all(
      `SELECT id, user_id, business_id, title, created_at, updated_at, message_count
       FROM ai_conversations
       WHERE user_id = ? AND business_id = ?
       ORDER BY updated_at DESC`,
      [userId, businessId]
    );

    return rows.map(row => ({
      id: row.id,
      userId: row.user_id,
      businessId: row.business_id,
      title: row.title,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messageCount: row.message_count,
    }));
  }

  async getConversationMessages(conversationId: string): Promise<Message[]> {
    const rows = await dbHelper.all(
      `SELECT id, conversation_id, role, content, metadata, created_at
       FROM ai_messages
       WHERE conversation_id = ?
       ORDER BY created_at ASC`,
      [conversationId]
    );

    return rows.map(row => {
      let metadata: any = undefined;
      try {
        metadata = row.metadata
          ? (typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata)
          : undefined;
      } catch {
        metadata = undefined;
      }

      return {
        id: row.id,
        conversationId: row.conversation_id,
        role: row.role,
        content: row.content,
        toolCalls: metadata?.toolCalls,
        toolResults: metadata?.toolResults,
        pendingActions: metadata?.pendingActions,
        metadata,
        createdAt: row.created_at,
      };
    });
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
  private async resolveFiscalYear(
    value: any,
    businessId: string
  ): Promise<{ id: number; name: string; start_date_ad: string; end_date_ad: string } | null> {
    const id = Number(value);
    if (Number.isFinite(id) && id > 0) {
      const requested = await dbHelper.get(
        'SELECT id, name, start_date_ad, end_date_ad FROM fiscal_years WHERE id = ? AND business_id = ?',
        [id, businessId]
      );
      if (requested) return requested;
    }

    const active = await dbHelper.get(
      `SELECT id, name, start_date_ad, end_date_ad
       FROM fiscal_years
       WHERE business_id = ? AND is_closed = 0
       ORDER BY start_date_ad DESC LIMIT 1`,
      [businessId]
    );
    if (active) return active;

    const fallback = await dbHelper.get(
      `SELECT id, name, start_date_ad, end_date_ad
       FROM fiscal_years
       WHERE business_id = ?
       ORDER BY start_date_ad DESC LIMIT 1`,
      [businessId]
    );
    return fallback || null;
  }

  private async handleGetBusinessContext(_args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { getCurrentDatePair } = await import('./nepaliDate');
      const today = getCurrentDatePair();

      const business = await dbHelper.get(
        'SELECT id, name, business_type, currency, timezone, date_preference, address, phone, pan_number FROM businesses WHERE id = ?',
        [context.businessId]
      );

      const fiscalYears = await dbHelper.all(
        `SELECT id, name, start_date_ad, end_date_ad, is_closed
         FROM fiscal_years
         WHERE business_id = ?
         ORDER BY start_date_ad DESC`,
        [context.businessId]
      );

      const activeFiscalYear = fiscalYears.find((fy: any) => Number(fy.is_closed) === 0) || fiscalYears[0] || null;

      const counts = await dbHelper.get(
        `SELECT
           (SELECT COUNT(*) FROM accounts WHERE business_id = ? AND is_active = 1) AS accounts,
           (SELECT COUNT(*) FROM items WHERE business_id = ? AND is_active = 1) AS items,
           (SELECT COUNT(*) FROM sales_invoices WHERE business_id = ? AND status = 'POSTED') AS sales_invoices,
           (SELECT COUNT(*) FROM purchase_invoices WHERE business_id = ? AND status = 'POSTED') AS purchase_invoices,
           (SELECT COUNT(*) FROM vouchers WHERE business_id = ? AND status = 'POSTED') AS vouchers`,
        [context.businessId, context.businessId, context.businessId, context.businessId, context.businessId]
      );

      return {
        success: true,
        data: {
          business,
          today,
          activeFiscalYear,
          fiscalYears,
          counts,
          note: 'fiscalYearId is optional on all tools; omit it to use the active fiscal year.',
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetCalendarEvents(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { getCurrentDatePair } = await import('./nepaliDate');
      const today = getCurrentDatePair();
      const mode = ['pending', 'due', 'range'].includes(String(args.mode || 'pending'))
        ? String(args.mode || 'pending')
        : 'pending';
      const limit = Math.min(Math.max(Number(args.limit) || 100, 1), 300);
      const defaultStatus = mode === 'range' ? 'ALL' : 'PENDING';
      const status = String(args.status || defaultStatus).toUpperCase();

      let where = 'WHERE (ce.business_id = ? OR ce.business_id IS NULL)';
      const params: any[] = [context.businessId];

      if (status !== 'ALL') {
        where += ' AND ce.status = ?';
        params.push(status);
      }
      if (args.eventType && String(args.eventType).toUpperCase() !== 'ALL') {
        where += ' AND ce.event_type = ?';
        params.push(String(args.eventType).toUpperCase());
      }
      if (args.titleContains) {
        where += ' AND (LOWER(ce.title) LIKE ? OR LOWER(COALESCE(ce.description, \'\')) LIKE ?)';
        const term = `%${String(args.titleContains).toLowerCase()}%`;
        params.push(term, term);
      }

      let startDateAd: string | undefined;
      let endDateAd: string | undefined;
      if (mode === 'range') {
        if (args.startDateAd) startDateAd = String(args.startDateAd);
        if (args.endDateAd) endDateAd = String(args.endDateAd);
      } else if (mode === 'due') {
        const daysAhead = Math.min(Math.max(Number(args.daysAhead) || 7, 1), 90);
        startDateAd = today.ad;
        const base = new Date(`${today.ad}T00:00:00Z`);
        base.setUTCDate(base.getUTCDate() + daysAhead);
        endDateAd = base.toISOString().slice(0, 10);
      }

      if (startDateAd) {
        where += ' AND ce.date_ad >= ?';
        params.push(startDateAd);
      }
      if (endDateAd) {
        where += ' AND ce.date_ad <= ?';
        params.push(endDateAd);
      }

      const rows = await dbHelper.all(
        `SELECT ce.*, p.name AS party_name, p.phone AS party_phone
         FROM calendar_events ce
         LEFT JOIN accounts p ON ce.party_account_id = p.id
         ${where}
         ORDER BY ce.date_ad ASC, ce.id ASC
         LIMIT ?`,
        [...params, limit]
      );

      const todayMs = Date.parse(`${today.ad}T00:00:00Z`);
      const events = rows.map((row: any) => {
        const eventMs = Date.parse(`${row.date_ad}T00:00:00Z`);
        const daysUntil = Number.isFinite(eventMs) ? Math.round((eventMs - todayMs) / 86400000) : null;
        const urgency =
          daysUntil === null
            ? 'unknown'
            : daysUntil < 0
              ? 'overdue'
              : daysUntil === 0
                ? 'due_today'
                : daysUntil <= 7
                  ? 'due_soon'
                  : 'upcoming';
        return {
          ...row,
          amount: Number(row.amount) || 0,
          isCheque: row.event_type === 'CHEQUE_REMINDER',
          daysUntil,
          urgency,
        };
      });

      const pending = events.filter((event: any) => event.status === 'PENDING');
      const cheques = pending.filter((event: any) => event.isCheque);
      const summary = {
        total: events.length,
        pendingCount: pending.length,
        chequeCount: cheques.length,
        chequeTotal: cheques.reduce((sum: number, event: any) => sum + event.amount, 0),
        overdueCount: pending.filter((event: any) => event.urgency === 'overdue').length,
        dueTodayCount: pending.filter((event: any) => event.urgency === 'due_today').length,
        dueSoonCount: pending.filter((event: any) => event.urgency === 'due_soon').length,
        earliestPendingDate: pending[0]?.date_ad || null,
        nextUpcomingDate: pending.find((event: any) => Number(event.daysUntil) >= 0)?.date_ad || null,
      };

      return {
        success: true,
        data: {
          today,
          mode,
          filters: { status, eventType: args.eventType || 'ALL', startDateAd: startDateAd || null, endDateAd: endDateAd || null },
          summary,
          events,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetWriteCapabilities(): Promise<FunctionCallResult> {
    return {
      success: true,
      data: {
        mode: 'propose-then-confirm',
        note: 'Examples use placeholder IDs and dates. Always resolve real IDs with search tools before proposing.',
        rules: [
          'Resolve names to IDs with search tools first. Never guess IDs.',
          'Call propose_erp_action, then tell the user to review and click Confirm.',
          'Never claim a write is complete until the user confirms the card.',
          'Auth, user management, master admin, backups, restores, email sending and AI configuration are not allowed.',
        ],
        actions: [
          {
            action: 'create_sales_invoice',
            method: 'POST',
            path: '/sales',
            body: {
              customerAccountId: 123,
              dateAd: 'YYYY-MM-DD',
              paymentMode: 'CASH | CREDIT | PARTIAL | CHEQUE',
              settlementAccountId: 123,
              paidAmount: 0,
              narration: '',
              status: 'POSTED',
              items: [{ itemId: 456, quantity: 2, listPrice: 250, discountPct: 0, taxCategory: 'VAT_13 | EXEMPT', unitId: 1 }],
            },
            note: 'fiscalYearId is optional; the active year is injected automatically.',
          },
          {
            action: 'update_sales_invoice',
            method: 'PUT',
            path: '/sales/{id}',
            body: 'Same fields as create_sales_invoice. Find the ID with search_sales_invoices.',
          },
          { action: 'cancel_sales_invoice', method: 'POST', path: '/sales/{id}/cancel', body: { reason: 'Customer cancelled' } },
          {
            action: 'create_sales_return',
            method: 'POST',
            path: '/sales/returns',
            body: {
              customerAccountId: 123,
              originalInvoiceId: 0,
              dateBs: 'YYYY-MM-DD',
              settlementMode: 'CREDIT_NOTE | REFUND',
              refundAccountId: 0,
              reason: '',
              items: [{ originalItemId: 0, itemId: 456, quantity: 1, unitId: 1, unitPrice: 250, discountPct: 0, discountAmount: 0, lineTotal: 250 }],
            },
          },
          {
            action: 'create_purchase_invoice',
            method: 'POST',
            path: '/purchases',
            body: {
              supplierAccountId: 123,
              supplierBillNo: '',
              dateAd: 'YYYY-MM-DD',
              paymentMode: 'CASH | CREDIT | PARTIAL | CHEQUE',
              settlementAccountId: 123,
              paidAmount: 0,
              narration: '',
              status: 'POSTED',
              items: [{ itemId: 456, quantity: 10, listPrice: 100, discountPct: 0, taxCategory: 'VAT_13 | EXEMPT', unitId: 1 }],
            },
          },
          {
            action: 'update_purchase_invoice',
            method: 'PUT',
            path: '/purchases/{id}',
            body: 'Same fields as create_purchase_invoice. Find the ID with search_purchase_invoices.',
          },
          { action: 'cancel_purchase_invoice', method: 'POST', path: '/purchases/{id}/cancel', body: { reason: 'Supplier cancelled' } },
          {
            action: 'create_purchase_return',
            method: 'POST',
            path: '/purchases/returns',
            body: {
              supplierAccountId: 123,
              originalInvoiceId: 0,
              dateBs: 'YYYY-MM-DD',
              settlementMode: 'DEBIT_NOTE | REFUND',
              refundAccountId: 0,
              reason: '',
              items: [{ originalItemId: 0, itemId: 456, quantity: 1, unitId: 1, unitPrice: 100, lineTotal: 100 }],
            },
          },
          {
            action: 'create_receipt_or_payment',
            method: 'POST',
            path: '/vouchers',
            body: {
              voucherType: 'RECEIPT | PAYMENT',
              partyAccountId: 123,
              cashBankAccountId: 123,
              amount: 1000,
              dateAd: 'YYYY-MM-DD',
              paymentMethod: 'CASH | BANK_TRANSFER | CHEQUE | MOBILE_BANKING | OTHER',
              referenceNumber: '',
              shortNarration: '',
              allocations: [{ documentId: 0, documentType: 'SALES_INVOICE | PURCHASE_INVOICE', allocatedAmount: 1000 }],
            },
            note: 'Find vouchers with search_vouchers.',
          },
          { action: 'cancel_voucher', method: 'POST', path: '/vouchers/{id}/cancel', body: { reason: 'Entered by mistake' } },
          {
            action: 'create_credit_or_debit_note',
            method: 'POST',
            path: '/financial-notes',
            body: {
              noteType: 'CREDIT_NOTE | DEBIT_NOTE',
              series: 'Main',
              partyAccountId: 123,
              narration: '',
              lines: [
                { dcType: 'DR', accountId: 123, debitAmount: 1000, creditAmount: 0, shortNarration: '' },
                { dcType: 'CR', accountId: 456, debitAmount: 0, creditAmount: 1000, shortNarration: '' },
              ],
            },
            note: 'Lines must balance exactly.',
          },
          {
            action: 'create_account',
            method: 'POST',
            path: '/accounts',
            body: {
              name: 'Customer or supplier name',
              group_id: 123,
              code: '',
              phone: '',
              address: '',
              opening_balance: 0,
              opening_balance_type: 'DR | CR',
            },
            note: 'Use get_master_options with type account_groups to find group_id.',
          },
          {
            action: 'update_account',
            method: 'PUT',
            path: '/accounts/{id}',
            body: 'Editable account fields. Find the ID with search_accounts.',
          },
          { action: 'delete_account', method: 'DELETE', path: '/accounts/{id}', body: {}, note: 'Fails if the account is used in transactions.' },
          {
            action: 'create_item',
            method: 'POST',
            path: '/items',
            body: {
              name: 'Item name',
              item_group_id: 123,
              unit_id: 1,
              item_type: 'book | stationery',
              selling_price: 250,
              purchase_price: 180,
              mrp: 250,
              tax_category: 'VAT_13 | EXEMPT',
              opening_qty: 0,
              opening_value: 0,
            },
            note: 'Use get_master_options for item_groups and units IDs.',
          },
          {
            action: 'update_item',
            method: 'PUT',
            path: '/items/{id}',
            body: 'Editable item fields. Find the ID with search_items.',
          },
          { action: 'delete_item', method: 'DELETE', path: '/items/{id}', body: {}, note: 'Fails if the item is used in transactions.' },
          {
            action: 'create_calendar_event',
            method: 'POST',
            path: '/calendar/events',
            body: {
              eventType: 'CHEQUE_REMINDER',
              title: 'Lumbini Pustak cheque clearance',
              description: '',
              dateAd: 'YYYY-MM-DD',
              amount: 0,
              chequeNumber: '',
              bankName: '',
              partyAccountId: 0,
            },
            note: 'eventType can be CHEQUE_REMINDER, PAYMENT_DUE, TASK or CUSTOM_EVENT. New events start as PENDING. Find party account IDs with search_accounts.',
          },
          {
            action: 'update_calendar_event',
            method: 'PUT',
            path: '/calendar/events/{id}',
            body: {
              status: 'CLEARED',
              title: 'Optional',
              amount: 0,
              chequeNumber: '',
              bankName: '',
              dateAd: 'YYYY-MM-DD',
            },
            note: 'status can be PENDING, CLEARED, BOUNCED or CANCELLED. Use get_calendar_events to find the event ID. Omitted fields stay unchanged.',
          },
          {
            action: 'delete_calendar_event',
            method: 'DELETE',
            path: '/calendar/events/{id}',
            body: {},
            note: 'Prefer marking CLEARED or CANCELLED instead of deleting a cheque reminder.',
          },
          {
            action: 'create_business_document',
            method: 'POST',
            path: '/documents',
            body: { title: '', category: 'GENERAL', document_number: '', notes: '', file_name: '', mime_type: 'application/pdf', file_data: '<base64>' },
            note: 'Only use this when the user provides an actual file payload.',
          },
          {
            action: 'create_fiscal_year',
            method: 'POST',
            path: '/fiscal-years',
            body: { name: '2084/85', startDateBs: '2084-04-01', endDateBs: '2085-03-30' },
            note: 'Dates use BS (YYYY-MM-DD). Only create a year when the user explicitly asks.',
          },
          {
            action: 'create_unit',
            method: 'POST',
            path: '/items/units',
            body: { name: 'Piece', symbol: 'pc' },
          },
          {
            action: 'create_item_group',
            method: 'POST',
            path: '/items/groups',
            body: { name: 'Grade 11 Books', description: '' },
          },
          {
            action: 'create_account_group',
            method: 'POST',
            path: '/accounts/groups',
            body: { name: 'Sundry Debtors', nature: 'ASSET', parent_id: 0 },
            note: 'nature must be ASSET, LIABILITY, REVENUE, EXPENSE or EQUITY.',
          },
          {
            action: 'update_business_settings',
            method: 'PUT',
            path: '/settings',
            body: {
              business_name: 'New Rupandehi Books and Stationers',
              phone: '',
              address: '',
              pan_number: '',
              date_preference: 'BS',
              allow_negative_stock: false,
              sales_invoice_prefix: 'INV-',
              purchase_prefix: 'PUR-',
            },
            note: 'Omitted fields keep their current values.',
          },
        ],
        otherSupportedRoutes: [
          'POST/PUT /accounts/groups',
          'POST/PUT /items/units',
          'POST/PUT /items/groups',
          'PUT /vouchers/{id}',
          'PUT/DELETE /calendar/events/{id}',
          'DELETE /documents/{id}',
          'PUT/DELETE /sales-confirmations/{id}',
          'POST/PUT /fiscal-years',
          'PUT /settings',
          'POST /business/support',
        ],
      },
    };
  }

  private findWriteRoute(method: string, path: string) {
    return WRITE_ROUTE_RULES.find((route) => route.method === method && route.pattern.test(path));
  }

  private async enrichProposalBody(
    method: string,
    path: string,
    body: any,
    businessId: string,
    actionId: string
  ): Promise<any> {
    const enriched = JSON.parse(JSON.stringify(body || {}));
    const needsFiscalYear =
      method === 'POST' &&
      ['/sales', '/purchases', '/vouchers', '/sales/returns', '/purchases/returns', '/accounts', '/items', '/financial-notes', '/calendar/events'].includes(path);

    if (needsFiscalYear && !enriched.fiscalYearId) {
      const fiscalYear = await this.resolveFiscalYear(undefined, businessId);
      if (fiscalYear) enriched.fiscalYearId = fiscalYear.id;
    }

    if (method === 'POST' && ['/sales', '/purchases', '/vouchers', '/financial-notes'].includes(path) && !enriched.idempotencyKey) {
      enriched.idempotencyKey = `ai-${actionId}`;
    }

    if (path === '/calendar/events' && enriched.eventType) {
      enriched.eventType = String(enriched.eventType).toUpperCase();
    }
    if (/^\/calendar\/events\/\d+$/.test(path) && enriched.status) {
      enriched.status = String(enriched.status).toUpperCase();
    }

    // Return endpoints expect lineTotal from the client; derive it when the
    // model supplied quantity and unit price but omitted the line total.
    if (path.endsWith('/returns') && Array.isArray(enriched.items)) {
      enriched.items = enriched.items.map((line: any) => {
        const next = { ...line };
        if (next.lineTotal === undefined || next.lineTotal === null) {
          const quantity = Number(next.quantity) || 0;
          const rate = Number(next.unitPrice ?? next.listPrice) || 0;
          const discount = Number(next.discountAmount) || 0;
          next.lineTotal = Math.max(0, quantity * rate - discount);
        }
        return next;
      });
    }

    return enriched;
  }

  private async buildActionPreview(
    method: string,
    path: string,
    body: any,
    businessId: string
  ): Promise<PendingActionPreview> {
    const references: ActionPreviewRow[] = [];
    const lineItems: ActionLineItem[] = [];
    const warnings: string[] = [];
    const accountIds = new Set<number>();
    const itemIds = new Set<number>();
    const groupIds = new Set<number>();
    const unitIds = new Set<number>();
    const fiscalYearIds = new Set<number>();

    const walk = (value: any) => {
      if (!value || typeof value !== 'object') return;
      for (const [key, val] of Object.entries(value)) {
        if (Array.isArray(val)) {
          for (const entry of val) walk(entry);
          continue;
        }
        if (val && typeof val === 'object') {
          walk(val);
          continue;
        }

        const numeric =
          typeof val === 'number'
            ? val
            : typeof val === 'string' && /^\d+$/.test(val)
              ? Number(val)
              : NaN;
        if (!Number.isFinite(numeric)) continue;

        const k = key.toLowerCase();
        if (k.endsWith('accountid') || k.endsWith('account_id')) accountIds.add(numeric);
        else if (k === 'itemid' || k === 'item_id' || k === 'originalitemid' || k === 'original_item_id') itemIds.add(numeric);
        else if (k === 'group_id' || k === 'groupid' || k.endsWith('item_group_id') || k.endsWith('itemgroupid')) groupIds.add(numeric);
        else if (k === 'unit_id' || k === 'unitid') unitIds.add(numeric);
        else if (k === 'fiscalyearid' || k === 'fiscal_year_id') fiscalYearIds.add(numeric);
      }
    };
    walk(body);

    const accountNames = new Map<number, string>();
    const itemNames = new Map<number, string>();
    const groupNames = new Map<number, string>();
    const unitNames = new Map<number, string>();
    const fiscalYearNames = new Map<number, string>();

    if (accountIds.size > 0) {
      const ids = Array.from(accountIds);
      const rows = await dbHelper.all(
        `SELECT id, name FROM accounts WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [businessId, ...ids]
      );
      for (const row of rows) accountNames.set(Number(row.id), row.name);
    }

    if (itemIds.size > 0) {
      const ids = Array.from(itemIds);
      const rows = await dbHelper.all(
        `SELECT id, name FROM items WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [businessId, ...ids]
      );
      for (const row of rows) itemNames.set(Number(row.id), row.name);
    }

    if (groupIds.size > 0) {
      const ids = Array.from(groupIds);
      const table = path.startsWith('/accounts') ? 'account_groups' : 'item_groups';
      const rows = await dbHelper.all(
        `SELECT id, name FROM ${table} WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [businessId, ...ids]
      );
      for (const row of rows) groupNames.set(Number(row.id), row.name);
    }

    if (unitIds.size > 0) {
      const ids = Array.from(unitIds);
      const rows = await dbHelper.all(
        `SELECT id, name, symbol FROM units WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [businessId, ...ids]
      );
      for (const row of rows) unitNames.set(Number(row.id), row.symbol || row.name);
    }

    if (fiscalYearIds.size > 0) {
      const ids = Array.from(fiscalYearIds);
      const rows = await dbHelper.all(
        `SELECT id, name FROM fiscal_years WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [businessId, ...ids]
      );
      for (const row of rows) fiscalYearNames.set(Number(row.id), row.name);
    }

    const addReference = (label: string, value?: string) => {
      if (!value) return;
      if (references.some((reference) => reference.label === label && reference.value === value)) return;
      references.push({ label, value });
    };
    const accountName = (id: any) => {
      const numeric = Number(id);
      return numeric ? accountNames.get(numeric) || `Account #${numeric}` : '';
    };
    const itemName = (id: any) => {
      const numeric = Number(id);
      return numeric ? itemNames.get(numeric) || `Item #${numeric}` : '';
    };

    if (body.customerAccountId) addReference('Customer', accountName(body.customerAccountId));
    if (body.supplierAccountId) addReference('Supplier', accountName(body.supplierAccountId));
    if (body.partyAccountId) addReference('Party', accountName(body.partyAccountId));
    if (body.cashBankAccountId) addReference('Cash / bank', accountName(body.cashBankAccountId));
    if (body.settlementAccountId) addReference('Settlement account', accountName(body.settlementAccountId));
    if (body.refundAccountId) addReference('Refund account', accountName(body.refundAccountId));
    if (body.accountId) addReference('Account', accountName(body.accountId));
    if (body.group_id || body.groupId) {
      const id = Number(body.group_id || body.groupId);
      addReference(path.startsWith('/accounts') ? 'Account group' : 'Item group', groupNames.get(id) || `Group #${id}`);
    }
    if (body.item_group_id || body.itemGroupId) {
      const id = Number(body.item_group_id || body.itemGroupId);
      addReference('Item group', groupNames.get(id) || `Group #${id}`);
    }
    if (body.unit_id || body.unitId) {
      const id = Number(body.unit_id || body.unitId);
      addReference('Unit', unitNames.get(id) || `Unit #${id}`);
    }
    if (body.fiscalYearId) {
      const id = Number(body.fiscalYearId);
      addReference('Fiscal year', fiscalYearNames.get(id) || `FY #${id}`);
    }
    if (body.voucherType) addReference('Voucher type', String(body.voucherType));
    if (body.paymentMode) addReference('Payment mode', String(body.paymentMode));
    if (body.paymentMethod) addReference('Payment method', String(body.paymentMethod));
    if (body.title && path.startsWith('/calendar/events')) addReference('Title', String(body.title));
    if (body.status && path.startsWith('/calendar/events')) addReference('Status', String(body.status).toUpperCase());
    if (body.dateAd || body.dateBs) addReference('Date', String(body.dateAd || body.dateBs));
    if (body.amount) addReference('Amount', `Rs ${Number(body.amount).toLocaleString('en-US')}`);
    if (body.chequeNumber) addReference('Cheque no.', String(body.chequeNumber));
    if (body.bankName) addReference('Bank', String(body.bankName));

    if (Array.isArray(body.items)) {
      for (let index = 0; index < body.items.length; index++) {
        const line = body.items[index];
        const quantity = Number(line.quantity) || 0;
        const rate = Number(line.listPrice ?? line.unitPrice ?? line.unit_price) || 0;
        const total = Number(line.lineTotal ?? line.line_total) || quantity * rate;
        lineItems.push({
          name: itemName(line.itemId ?? line.item_id) || `Line ${index + 1}`,
          quantity,
          rate,
          total,
        });
      }
    }

    if (Array.isArray(body.lines)) {
      body.lines.forEach((line: any, index: number) => {
        const debit = Number(line.debitAmount) || 0;
        const credit = Number(line.creditAmount) || 0;
        const side = line.dcType === 'CR' ? 'CR' : 'DR';
        lineItems.push({
          name: `${accountName(line.accountId) || `Account #${line.accountId}`} (${side})`,
          total: debit || credit,
        });
      });
    }

    const cancelMatch = path.match(/^\/(sales|purchases|vouchers|financial-notes)\/(\d+)\/cancel$/);
    if (cancelMatch) {
      const [, type, id] = cancelMatch;
      let document: any;
      if (type === 'sales') {
        document = await dbHelper.get(
          'SELECT invoice_number AS number, date_ad, total_amount AS total FROM sales_invoices WHERE id = ? AND business_id = ?',
          [id, businessId]
        );
      } else if (type === 'purchases') {
        document = await dbHelper.get(
          'SELECT purchase_number AS number, date_ad, total_amount AS total FROM purchase_invoices WHERE id = ? AND business_id = ?',
          [id, businessId]
        );
      } else if (type === 'vouchers') {
        document = await dbHelper.get(
          'SELECT voucher_number AS number, voucher_type AS type, date_ad, amount AS total FROM vouchers WHERE id = ? AND business_id = ?',
          [id, businessId]
        );
      } else {
        document = await dbHelper.get(
          'SELECT voucher_number AS number, note_type AS type, date_ad, total_amount AS total FROM financial_notes WHERE id = ? AND business_id = ?',
          [id, businessId]
        );
      }
      if (document) {
        addReference(
          'Document',
          `${document.type ? `${document.type} ` : ''}${document.number || `#${id}`} • ${document.date_ad || ''} • Rs ${Number(document.total || 0).toLocaleString('en-US')}`
        );
      }
    }

    const directMatch = path.match(/^\/(accounts|items|documents)\/(\d+)$/);
    if (directMatch) {
      const [, type, id] = directMatch;
      const table = type === 'accounts' ? 'accounts' : type === 'items' ? 'items' : 'business_documents';
      const column = type === 'documents' ? 'title' : 'name';
      const record = await dbHelper.get(
        `SELECT ${column} AS label FROM ${table} WHERE id = ? AND business_id = ?`,
        [id, businessId]
      );
      if (record) addReference('Record', record.label);
    }

    const calendarMatch = path.match(/^\/calendar\/events\/(\d+)$/);
    if (calendarMatch) {
      const event = await dbHelper.get(
        `SELECT title, date_ad, status, amount, cheque_number
         FROM calendar_events
         WHERE id = ? AND (business_id = ? OR business_id IS NULL)`,
        [calendarMatch[1], businessId]
      );
      if (event) {
        addReference(
          'Calendar event',
          `${event.title} • ${event.date_ad} • ${event.status}${Number(event.amount) > 0 ? ` • Rs ${Number(event.amount).toLocaleString('en-US')}` : ''}`
        );
        if (event.cheque_number) addReference('Cheque no.', String(event.cheque_number));
      }
    }

    if (method === 'POST' && ['/sales', '/purchases'].includes(path)) {
      warnings.push(
        body.status === 'DRAFT'
          ? 'This saves a draft. Stock and the ledger are not affected until it is posted.'
          : 'This posts to the ledger and updates stock.'
      );
    }
    if ((path === '/vouchers' || /^\/vouchers\/\d+$/.test(path)) && (method === 'POST' || method === 'PUT')) {
      warnings.push('This posts a receipt/payment to the ledger.');
    }
    if ((path === '/financial-notes' || /^\/financial-notes\/\d+$/.test(path)) && (method === 'POST' || method === 'PUT')) {
      warnings.push('This posts a credit/debit note to the ledger.');
    }
    if (method === 'PUT' && (/^\/sales\/\d+$/.test(path) || /^\/purchases\/\d+$/.test(path))) {
      warnings.push('Updating reverses the old ledger and stock effects, then reposts the document.');
    }
    if (path.endsWith('/cancel')) {
      warnings.push("Cancelling reverses the document's ledger and stock effects.");
    }
    if (method === 'DELETE') {
      warnings.push('Deleting a record used in transactions can fail. Prefer marking it inactive where possible.');
    }
    if (path.startsWith('/calendar/events')) {
      warnings.push('This changes your calendar, cheque reminder or payment-due list.');
    }
    if (path === '/settings') {
      warnings.push('This changes business-wide settings.');
    }
    if (path.startsWith('/fiscal-years')) {
      warnings.push('This changes fiscal-year configuration and can affect reporting.');
    }

    return { references, lineItems, warnings };
  }

  private async validateProposalBody(
    method: string,
    path: string,
    body: any,
    businessId: string
  ): Promise<string | null> {
    const accountExists = async (id: any, label: string): Promise<string | null> => {
      const numeric = Number(id);
      if (!numeric) return `${label} is required.`;
      const row = await dbHelper.get('SELECT id FROM accounts WHERE id = ? AND business_id = ?', [numeric, businessId]);
      return row ? null : `${label} was not found in this business.`;
    };

    const itemsExist = async (items: any[]): Promise<string | null> => {
      if (!Array.isArray(items) || items.length === 0) return 'At least one line item is required.';
      const ids = Array.from(
        new Set(
          items
            .map((line) => Number(line?.itemId ?? line?.item_id))
            .filter((id) => Number.isFinite(id) && id > 0)
        )
      );
      if (ids.length !== items.length) return 'Every line item must have a valid itemId.';
      const rows = await dbHelper.all(
        `SELECT id FROM items WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [businessId, ...ids]
      );
      if (rows.length !== ids.length) return 'One or more items were not found in this business.';
      for (const line of items) {
        if (!(Number(line.quantity) > 0)) return 'Every line item must have a quantity greater than zero.';
      }
      return null;
    };

    const isSalesInvoicePath = path === '/sales' || /^\/sales\/\d+$/.test(path);
    const isPurchaseInvoicePath = path === '/purchases' || /^\/purchases\/\d+$/.test(path);

    if ((isSalesInvoicePath || isPurchaseInvoicePath) && (method === 'POST' || method === 'PUT')) {
      const accountError = await accountExists(
        isSalesInvoicePath ? body.customerAccountId : body.supplierAccountId,
        isSalesInvoicePath ? 'Customer' : 'Supplier'
      );
      if (accountError) return accountError;
      return await itemsExist(body.items);
    }

    if (['/sales/returns', '/purchases/returns'].includes(path) && method === 'POST') {
      const isSalesReturn = path === '/sales/returns';
      const accountError = await accountExists(
        isSalesReturn ? body.customerAccountId : body.supplierAccountId,
        isSalesReturn ? 'Customer' : 'Supplier'
      );
      if (accountError) return accountError;
      return await itemsExist(body.items);
    }

    if ((path === '/vouchers' || /^\/vouchers\/\d+$/.test(path)) && (method === 'POST' || method === 'PUT')) {
      if (!['RECEIPT', 'PAYMENT'].includes(String(body.voucherType || '').toUpperCase())) {
        return 'voucherType must be RECEIPT or PAYMENT.';
      }
      if (!(Number(body.amount) > 0)) return 'Amount must be greater than zero.';
      const partyError = await accountExists(body.partyAccountId, 'Party account');
      if (partyError) return partyError;
      return await accountExists(body.cashBankAccountId, 'Cash/bank account');
    }

    if (path === '/financial-notes' && method === 'POST') {
      if (!Array.isArray(body.lines) || body.lines.length < 2) return 'At least two debit/credit lines are required.';
      let debit = 0;
      let credit = 0;
      for (const line of body.lines) {
        debit += Number(line.debitAmount) || 0;
        credit += Number(line.creditAmount) || 0;
        const error = await accountExists(line.accountId, 'Line account');
        if (error) return error;
      }
      if (Math.abs(debit - credit) > 0.01) return 'Debit and credit lines must balance.';
    }

    if (path === '/accounts' && method === 'POST') {
      if (!String(body.name || '').trim()) return 'Account name is required.';
    }

    if (path === '/items' && method === 'POST') {
      if (!String(body.name || '').trim()) return 'Item name is required.';
      if (!body.item_group_id && !body.itemGroupId) return 'item_group_id is required.';
      if (!body.unit_id && !body.unitId) return 'unit_id is required.';
    }

    if (path === '/calendar/events' && method === 'POST') {
      if (!String(body.title || '').trim()) return 'Event title is required.';
    }

    if (/^\/calendar\/events\/\d+$/.test(path) && method === 'PUT' && body.status) {
      if (!['PENDING', 'CLEARED', 'BOUNCED', 'CANCELLED'].includes(String(body.status).toUpperCase())) {
        return 'Calendar status must be PENDING, CLEARED, BOUNCED or CANCELLED.';
      }
    }

    return null;
  }

  private async handleProposeErpAction(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const method = String(args.method || '').trim().toUpperCase();
      const path = String(args.path || '').trim();
      const body = args.body === undefined || args.body === null ? {} : args.body;

      if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        return { success: false, error: 'method must be POST, PUT, PATCH or DELETE' };
      }
      if (!path.startsWith('/') || path.includes('..') || path.includes('?') || path.includes('#')) {
        return { success: false, error: 'path must be a clean RSM API path such as /sales or /sales/123/cancel' };
      }
      if (typeof body !== 'object' || Array.isArray(body)) {
        return { success: false, error: 'body must be a JSON object' };
      }
      if (JSON.stringify(body).length > 100000) {
        return { success: false, error: 'Action body is too large' };
      }

      const route = this.findWriteRoute(method, path);
      if (!route) {
        return {
          success: false,
          error: `The write route ${method} ${path} is not allowed. Call get_write_capabilities for supported actions.`,
        };
      }

      const actionId = crypto.randomUUID();
      const enrichedBody = await this.enrichProposalBody(method, path, body, context.businessId, actionId);

      const validationError = await this.validateProposalBody(method, path, enrichedBody, context.businessId);
      if (validationError) {
        return { success: false, error: validationError };
      }

      const preview = await this.buildActionPreview(method, path, enrichedBody, context.businessId);

      const proposal: PendingAction = {
        id: actionId,
        businessId: context.businessId,
        method: method as PendingAction['method'],
        path,
        body: enrichedBody,
        summary: String(args.summary || '').trim() || route.label,
        details: args.details ? String(args.details) : undefined,
        risk: route.risk,
        confirmText: String(args.confirmText || '').trim() || route.label,
        createdAt: new Date().toISOString(),
        preview,
      };

      return {
        success: true,
        data: {
          proposal,
          note: 'Prepared only. The user must click Confirm in the chat before anything is written.',
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchFinancialNotes(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      let where = 'WHERE fn.business_id = ?';
      const params: any[] = [context.businessId];

      if (args.noteType) {
        where += ' AND fn.note_type = ?';
        params.push(String(args.noteType).toUpperCase());
      }
      if (args.voucherNumber) {
        where += ' AND fn.voucher_number LIKE ?';
        params.push(`%${String(args.voucherNumber).trim()}%`);
      }
      if (args.partyName) {
        where += ' AND LOWER(p.name) LIKE ?';
        params.push(`%${String(args.partyName).toLowerCase()}%`);
      }
      if (args.startDateAd) {
        where += ' AND fn.date_ad >= ?';
        params.push(args.startDateAd);
      }
      if (args.endDateAd) {
        where += ' AND fn.date_ad <= ?';
        params.push(args.endDateAd);
      }

      const notes = await dbHelper.all(
        `SELECT fn.id, fn.voucher_number, fn.note_type, fn.date_ad, fn.date_bs,
                fn.total_amount, fn.status, p.id AS party_id, p.name AS party_name
         FROM financial_notes fn
         LEFT JOIN accounts p ON p.id = fn.party_account_id
         ${where}
         ORDER BY fn.date_ad DESC, fn.id DESC
         LIMIT ?`,
        [...params, limit]
      );

      return { success: true, data: { notes } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetSalesInvoice(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      let invoice: any;
      if (args.invoiceId) {
        invoice = await dbHelper.get(
          'SELECT * FROM sales_invoices WHERE id = ? AND business_id = ?',
          [args.invoiceId, context.businessId]
        );
      } else if (args.invoiceNumber) {
        invoice = await dbHelper.get(
          'SELECT * FROM sales_invoices WHERE invoice_number = ? AND business_id = ?',
          [String(args.invoiceNumber).trim(), context.businessId]
        );
      }
      if (!invoice) return { success: false, error: 'Sales invoice not found' };

      const items = await dbHelper.all(
        `SELECT sii.*, i.name AS item_name, i.code AS item_code
         FROM sales_invoice_items sii
         JOIN items i ON i.id = sii.item_id
         WHERE sii.sales_invoice_id = ?`,
        [invoice.id]
      );
      const customer = await dbHelper.get('SELECT id, name, code FROM accounts WHERE id = ?', [invoice.customer_account_id]);

      return {
        success: true,
        data: {
          invoice,
          customer,
          items: items.map((line: any) => ({
            ...line,
            quantity: Number(line.quantity),
            listPrice: Number(line.list_price),
            discountPct: Number(line.discount_pct),
            taxCategory: line.tax_category,
            unitId: line.unit_id,
          })),
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetPurchaseInvoice(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      let purchase: any;
      if (args.purchaseId) {
        purchase = await dbHelper.get(
          'SELECT * FROM purchase_invoices WHERE id = ? AND business_id = ?',
          [args.purchaseId, context.businessId]
        );
      } else if (args.purchaseNumber) {
        purchase = await dbHelper.get(
          'SELECT * FROM purchase_invoices WHERE purchase_number = ? AND business_id = ?',
          [String(args.purchaseNumber).trim(), context.businessId]
        );
      }
      if (!purchase) return { success: false, error: 'Purchase invoice not found' };

      const items = await dbHelper.all(
        `SELECT pii.*, i.name AS item_name, i.code AS item_code
         FROM purchase_invoice_items pii
         JOIN items i ON i.id = pii.item_id
         WHERE pii.purchase_invoice_id = ?`,
        [purchase.id]
      );
      const supplier = await dbHelper.get('SELECT id, name, code FROM accounts WHERE id = ?', [purchase.supplier_account_id]);

      return {
        success: true,
        data: {
          purchase,
          supplier,
          items: items.map((line: any) => ({
            ...line,
            quantity: Number(line.quantity),
            listPrice: Number(line.list_price),
            discountPct: Number(line.discount_pct),
            taxCategory: line.tax_category,
            unitId: line.unit_id,
          })),
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetMasterOptions(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const type = String(args.type || '').trim();
      if (!['account_groups', 'item_groups', 'units'].includes(type)) {
        return { success: false, error: 'type must be account_groups, item_groups or units' };
      }

      if (type === 'account_groups') {
        const rows = await dbHelper.all(
          `SELECT id, name, nature FROM account_groups
           WHERE business_id = ? AND is_active = 1
           ORDER BY nature, name`,
          [context.businessId]
        );
        return { success: true, data: { account_groups: rows } };
      }

      if (type === 'item_groups') {
        const rows = await dbHelper.all(
          `SELECT id, name FROM item_groups
           WHERE business_id = ? AND is_active = 1
           ORDER BY name`,
          [context.businessId]
        );
        return { success: true, data: { item_groups: rows } };
      }

      const rows = await dbHelper.all(
        `SELECT id, name, symbol FROM units
         WHERE business_id = ? AND is_active = 1
         ORDER BY name`,
        [context.businessId]
      );
      return { success: true, data: { units: rows } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchSalesInvoices(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const status = String(args.status || 'POSTED').toUpperCase();
      let where = 'WHERE si.business_id = ?';
      const params: any[] = [context.businessId];

      if (status !== 'ALL') {
        where += ' AND si.status = ?';
        params.push(status);
      }
      if (args.invoiceNumber) {
        where += ' AND si.invoice_number LIKE ?';
        params.push(`%${String(args.invoiceNumber).trim()}%`);
      }
      if (args.customerId) {
        where += ' AND si.customer_account_id = ?';
        params.push(args.customerId);
      }
      if (args.customerName) {
        where += ' AND LOWER(a.name) LIKE ?';
        params.push(`%${String(args.customerName).toLowerCase()}%`);
      }
      if (args.startDateAd) {
        where += ' AND si.date_ad >= ?';
        params.push(args.startDateAd);
      }
      if (args.endDateAd) {
        where += ' AND si.date_ad <= ?';
        params.push(args.endDateAd);
      }

      const invoices = await dbHelper.all(
        `SELECT si.id, si.invoice_number, si.date_ad, si.date_bs, si.total_amount,
                si.paid_amount, si.outstanding_balance, si.status,
                a.id AS customer_id, a.name AS customer_name
         FROM sales_invoices si
         JOIN accounts a ON a.id = si.customer_account_id
         ${where}
         ORDER BY si.date_ad DESC, si.id DESC
         LIMIT ?`,
        [...params, limit]
      );

      return { success: true, data: { invoices } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchPurchaseInvoices(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const status = String(args.status || 'POSTED').toUpperCase();
      let where = 'WHERE pi.business_id = ?';
      const params: any[] = [context.businessId];

      if (status !== 'ALL') {
        where += ' AND pi.status = ?';
        params.push(status);
      }
      if (args.purchaseNumber) {
        where += ' AND pi.purchase_number LIKE ?';
        params.push(`%${String(args.purchaseNumber).trim()}%`);
      }
      if (args.supplierId) {
        where += ' AND pi.supplier_account_id = ?';
        params.push(args.supplierId);
      }
      if (args.supplierName) {
        where += ' AND LOWER(a.name) LIKE ?';
        params.push(`%${String(args.supplierName).toLowerCase()}%`);
      }
      if (args.startDateAd) {
        where += ' AND pi.date_ad >= ?';
        params.push(args.startDateAd);
      }
      if (args.endDateAd) {
        where += ' AND pi.date_ad <= ?';
        params.push(args.endDateAd);
      }

      const purchases = await dbHelper.all(
        `SELECT pi.id, pi.purchase_number, pi.date_ad, pi.date_bs, pi.total_amount,
                pi.paid_amount, pi.outstanding_balance, pi.status,
                a.id AS supplier_id, a.name AS supplier_name
         FROM purchase_invoices pi
         JOIN accounts a ON a.id = pi.supplier_account_id
         ${where}
         ORDER BY pi.date_ad DESC, pi.id DESC
         LIMIT ?`,
        [...params, limit]
      );

      return { success: true, data: { purchases } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchVouchers(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      let where = 'WHERE v.business_id = ?';
      const params: any[] = [context.businessId];

      if (args.voucherType) {
        where += ' AND v.voucher_type = ?';
        params.push(String(args.voucherType).toUpperCase());
      }
      if (args.voucherNumber) {
        where += ' AND v.voucher_number LIKE ?';
        params.push(`%${String(args.voucherNumber).trim()}%`);
      }
      if (args.partyName) {
        where += ' AND LOWER(p.name) LIKE ?';
        params.push(`%${String(args.partyName).toLowerCase()}%`);
      }
      if (args.startDateAd) {
        where += ' AND v.date_ad >= ?';
        params.push(args.startDateAd);
      }
      if (args.endDateAd) {
        where += ' AND v.date_ad <= ?';
        params.push(args.endDateAd);
      }

      const vouchers = await dbHelper.all(
        `SELECT v.id, v.voucher_number, v.voucher_type, v.date_ad, v.date_bs,
                v.amount, v.payment_method, v.status,
                p.id AS party_id, p.name AS party_name,
                cb.id AS cash_bank_id, cb.name AS cash_bank_name
         FROM vouchers v
         JOIN accounts p ON p.id = v.party_account_id
         JOIN accounts cb ON cb.id = v.cash_bank_account_id
         ${where}
         ORDER BY v.date_ad DESC, v.id DESC
         LIMIT ?`,
        [...params, limit]
      );

      return { success: true, data: { vouchers } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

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

      const fiscalYear = await this.resolveFiscalYear(undefined, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      const account = await dbHelper.get(
        'SELECT * FROM accounts WHERE id = ? AND business_id = ?',
        [accountId, context.businessId]
      );
      if (!account) {
        return { success: false, error: 'Account not found in this business' };
      }

      const balance = await AccountingService.getAccountBalance(accountId, fiscalYear.id);

      return {
        success: true,
        data: {
          ...balance,
          account,
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetOutstandingReceivables(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const minAmount = Number(args.minAmount) || 0;
      const requestedFy = args.fiscalYearId
        ? await this.resolveFiscalYear(args.fiscalYearId, context.businessId)
        : null;

      const fyFilter = requestedFy ? 'AND si.fiscal_year_id = ?' : '';
      const fyParams = requestedFy ? [requestedFy.id] : [];

      const rows = await dbHelper.all(
        `SELECT * FROM (
           SELECT a.id, a.name, a.code, a.phone, a.email, a.pan_number,
                  ag.name AS group_name, ag.nature AS group_nature,
                  COALESCE((
                    SELECT SUM(si.outstanding_balance)
                    FROM sales_invoices si
                    WHERE si.customer_account_id = a.id
                      AND si.business_id = ?
                      AND si.status = 'POSTED'
                      AND si.outstanding_balance > 0
                      ${fyFilter}
                  ), 0) AS outstanding
           FROM accounts a
           JOIN account_groups ag ON ag.id = a.group_id
           WHERE a.business_id = ?
             AND a.is_active = 1
             AND (ag.nature = 'ASSET' OR LOWER(ag.name) LIKE '%debtor%' OR LOWER(ag.name) LIKE '%customer%')
         ) AS receivables
         WHERE outstanding >= ?
         ORDER BY outstanding DESC
         LIMIT ?`,
        [context.businessId, ...fyParams, context.businessId, minAmount, limit]
      );

      return {
        success: true,
        data: {
          scope: requestedFy ? { fiscalYear: { id: requestedFy.id, name: requestedFy.name } } : { fiscalYear: 'all open invoices' },
          totalOutstanding: rows.reduce((sum: number, r: any) => sum + (Number(r.outstanding) || 0), 0),
          customers: rows,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetOutstandingPayables(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const minAmount = Number(args.minAmount) || 0;
      const requestedFy = args.fiscalYearId
        ? await this.resolveFiscalYear(args.fiscalYearId, context.businessId)
        : null;

      const fyFilter = requestedFy ? 'AND pi.fiscal_year_id = ?' : '';
      const fyParams = requestedFy ? [requestedFy.id] : [];

      const rows = await dbHelper.all(
        `SELECT * FROM (
           SELECT a.id, a.name, a.code, a.phone, a.email, a.pan_number,
                  ag.name AS group_name, ag.nature AS group_nature,
                  COALESCE((
                    SELECT SUM(pi.outstanding_balance)
                    FROM purchase_invoices pi
                    WHERE pi.supplier_account_id = a.id
                      AND pi.business_id = ?
                      AND pi.status = 'POSTED'
                      AND pi.outstanding_balance > 0
                      ${fyFilter}
                  ), 0) AS outstanding
           FROM accounts a
           JOIN account_groups ag ON ag.id = a.group_id
           WHERE a.business_id = ?
             AND a.is_active = 1
             AND (ag.nature = 'LIABILITY' OR LOWER(ag.name) LIKE '%creditor%' OR LOWER(ag.name) LIKE '%supplier%')
         ) AS payables
         WHERE outstanding >= ?
         ORDER BY outstanding DESC
         LIMIT ?`,
        [context.businessId, ...fyParams, context.businessId, minAmount, limit]
      );

      return {
        success: true,
        data: {
          scope: requestedFy ? { fiscalYear: { id: requestedFy.id, name: requestedFy.name } } : { fiscalYear: 'all open invoices' },
          totalPayable: rows.reduce((sum: number, r: any) => sum + (Number(r.outstanding) || 0), 0),
          suppliers: rows,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetSalesSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { startDateAd, endDateAd, customerId, itemId } = args;
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      let whereClause = `WHERE si.fiscal_year_id = ? AND si.business_id = ? AND si.status = 'POSTED'`;
      const params: any[] = [fiscalYear.id, context.businessId];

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

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          period: { startDateAd: startDateAd || fiscalYear.start_date_ad, endDateAd: endDateAd || fiscalYear.end_date_ad },
          summary,
          topCustomers: byCustomer,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetPurchaseSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { startDateAd, endDateAd, supplierId, itemId } = args;
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      let whereClause = `WHERE pi.fiscal_year_id = ? AND pi.business_id = ? AND pi.status = 'POSTED'`;
      const params: any[] = [fiscalYear.id, context.businessId];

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

      const bySupplier = await dbHelper.all(
        `SELECT s.name AS supplier_name, s.id AS supplier_id,
                COUNT(pi.id) AS invoice_count,
                COALESCE(SUM(pi.total_amount), 0) AS total_purchases
         FROM purchase_invoices pi
         JOIN accounts s ON pi.supplier_account_id = s.id
         ${whereClause}
         GROUP BY s.id, s.name
         ORDER BY total_purchases DESC
         LIMIT 10`,
        params
      );

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          period: { startDateAd: startDateAd || fiscalYear.start_date_ad, endDateAd: endDateAd || fiscalYear.end_date_ad },
          summary,
          topSuppliers: bySupplier,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetInventoryStatus(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { InventoryService } = await import('./inventory');
      const fiscalYear = await this.resolveFiscalYear(undefined, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      let whereClause = 'WHERE i.business_id = ? AND i.is_active = 1';
      const params: any[] = [context.businessId];

      if (args.itemId) {
        whereClause += ' AND i.id = ?';
        params.push(args.itemId);
      } else if (args.itemName) {
        whereClause += ' AND LOWER(i.name) LIKE ?';
        params.push(`%${String(args.itemName).toLowerCase()}%`);
      }

      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 200);
      // Fetch a wider set when filtering low stock in JS, so the filter is not
      // applied only to the first page of alphabetical results.
      const fetchLimit = args.lowStockOnly ? 1000 : limit;
      whereClause += ' ORDER BY i.name LIMIT ?';
      params.push(fetchLimit);

      const items = await dbHelper.all(
        `SELECT i.id, i.code, i.name, i.alias, i.item_type, i.selling_price,
                i.purchase_price, i.mrp, i.min_selling_price, i.tax_category,
                ig.name AS group_name, u.symbol AS unit_symbol
         FROM items i
         LEFT JOIN item_groups ig ON i.item_group_id = ig.id
         LEFT JOIN units u ON i.unit_id = u.id
         ${whereClause}`,
        params
      );

      const stockMap = await InventoryService.getAllItemsStock(fiscalYear.id);
      let itemsWithStock = items.map(item => {
        const stock = stockMap.get(item.id) || { currentQty: 0, currentValue: 0, avgCost: 0 };
        return {
          ...item,
          currentStock: stock.currentQty,
          stockValue: stock.currentValue,
          avgCost: stock.avgCost,
        };
      });

      if (args.lowStockOnly) {
        const threshold = Number(args.threshold) || 10;
        itemsWithStock = itemsWithStock
          .filter(item => item.currentStock <= threshold)
          .sort((a, b) => a.currentStock - b.currentStock)
          .slice(0, limit);
      }

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          items: itemsWithStock,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetLowStockItems(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { InventoryService } = await import('./inventory');
      const fiscalYear = await this.resolveFiscalYear(undefined, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }
      const threshold = Number(args.threshold) || 10;
      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 200);

      const stockMap = await InventoryService.getAllItemsStock(fiscalYear.id);
      const lowStockItems = Array.from(stockMap.entries())
        .filter(([, stock]) => stock.currentQty <= threshold)
        .sort((a, b) => a[1].currentQty - b[1].currentQty)
        .slice(0, limit)
        .map(([itemId, stock]) => ({ itemId, ...stock }));

      // Get item details
      if (lowStockItems.length > 0) {
        const placeholders = lowStockItems.map(() => '?').join(',');
        const items = await dbHelper.all(
          `SELECT i.id, i.code, i.name, i.alias, i.item_type, i.selling_price,
                  i.purchase_price, i.mrp, ig.name AS group_name, u.symbol AS unit_symbol
           FROM items i
           LEFT JOIN item_groups ig ON i.item_group_id = ig.id
           LEFT JOIN units u ON i.unit_id = u.id
           WHERE i.id IN (${placeholders}) AND i.business_id = ?`,
          [...lowStockItems.map(i => i.itemId), context.businessId]
        );

        const itemsMap = new Map(items.map(i => [i.id, i]));
        const result = lowStockItems.map(ls => ({
          ...itemsMap.get(ls.itemId),
          currentStock: ls.currentQty,
          stockValue: ls.currentValue,
          avgCost: ls.avgCost,
        }));

        return {
          success: true,
          data: {
            fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
            threshold,
            items: result,
          },
        };
      }

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          threshold,
          items: [],
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetTopSellingItems(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { startDateAd, endDateAd, by = 'quantity' } = args;
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      let whereClause = `WHERE si.fiscal_year_id = ? AND si.business_id = ? AND si.status = 'POSTED'`;
      const params: any[] = [fiscalYear.id, context.businessId];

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
        `SELECT i.id, i.code, i.name, u.symbol AS unit_symbol, i.selling_price,
                SUM(sii.quantity) AS total_quantity,
                SUM(sii.line_total) AS total_revenue,
                COUNT(DISTINCT si.id) AS invoice_count
         FROM sales_invoice_items sii
         JOIN sales_invoices si ON sii.sales_invoice_id = si.id
         JOIN items i ON sii.item_id = i.id
         LEFT JOIN units u ON u.id = i.unit_id
         ${whereClause}
         GROUP BY i.id, i.code, i.name, u.symbol, i.selling_price
         ORDER BY ${orderBy}
         LIMIT ?`,
        [...params, limit]
      );

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          sortedBy: by === 'revenue' ? 'revenue' : 'quantity',
          items,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetTopCustomers(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { startDateAd, endDateAd } = args;
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      let whereClause = `WHERE si.fiscal_year_id = ? AND si.business_id = ? AND si.status = 'POSTED'`;
      const params: any[] = [fiscalYear.id, context.businessId];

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

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          customers,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetCashFlowSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { startDateAd, endDateAd } = args;
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      const filters: string[] = ['fiscal_year_id = ?', 'business_id = ?', `status = 'POSTED'`];
      const params: any[] = [fiscalYear.id, context.businessId];

      if (startDateAd) {
        filters.push('date_ad >= ?');
        params.push(startDateAd);
      }
      if (endDateAd) {
        filters.push('date_ad <= ?');
        params.push(endDateAd);
      }
      const whereClause = filters.join(' AND ');

      const receipts = await dbHelper.get(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM vouchers WHERE voucher_type = 'RECEIPT' AND ${whereClause}`,
        params
      );
      const payments = await dbHelper.get(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM vouchers WHERE voucher_type = 'PAYMENT' AND ${whereClause}`,
        params
      );
      const salesCollections = await dbHelper.get(
        `SELECT COALESCE(SUM(paid_amount), 0) AS total FROM sales_invoices WHERE ${whereClause}`,
        params
      );
      const purchasePayments = await dbHelper.get(
        `SELECT COALESCE(SUM(paid_amount), 0) AS total FROM purchase_invoices WHERE ${whereClause}`,
        params
      );

      const totalReceipts = Number(receipts?.total) || 0;
      const totalPayments = Number(payments?.total) || 0;
      const totalSalesCollections = Number(salesCollections?.total) || 0;
      const totalPurchasePayments = Number(purchasePayments?.total) || 0;

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          period: {
            startDateAd: startDateAd || fiscalYear.start_date_ad,
            endDateAd: endDateAd || fiscalYear.end_date_ad,
          },
          moneyIn: { receipts: totalReceipts, salesCollections: totalSalesCollections },
          moneyOut: { payments: totalPayments, purchasePayments: totalPurchasePayments },
          netCashFlow: totalReceipts + totalSalesCollections - totalPayments - totalPurchasePayments,
          note: 'receipts/payments are cash and bank vouchers; salesCollections/purchasePayments are amounts settled on invoices.',
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetProfitLossSummary(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { AccountingService } = await import('./accounting');
      const { startDateAd, endDateAd } = args;
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      // Ledger-based revenue and expenses (whole fiscal year).
      const ledgerAccounts = await dbHelper.all(
        `SELECT a.id, a.name, ag.name AS group_name, ag.nature
         FROM accounts a
         JOIN account_groups ag ON ag.id = a.group_id
         WHERE a.business_id = ? AND a.is_active = 1 AND ag.nature IN ('REVENUE', 'EXPENSE')`,
        [context.businessId]
      );
      const balanceMap = await AccountingService.getAllAccountsBalance(fiscalYear.id);

      let revenue = 0;
      let expenses = 0;
      for (const acc of ledgerAccounts) {
        const bal = balanceMap.get(acc.id);
        if (!bal) continue;
        const signed = bal.balanceType === 'DR' ? bal.balance : -bal.balance;
        if (acc.nature === 'REVENUE') revenue += -signed;
        else expenses += signed;
      }

      // Invoice-based trading totals for the requested period.
      const filters: string[] = ['fiscal_year_id = ?', 'business_id = ?', `status = 'POSTED'`];
      const params: any[] = [fiscalYear.id, context.businessId];
      if (startDateAd) {
        filters.push('date_ad >= ?');
        params.push(startDateAd);
      }
      if (endDateAd) {
        filters.push('date_ad <= ?');
        params.push(endDateAd);
      }
      const whereClause = filters.join(' AND ');

      const sales = await dbHelper.get(
        `SELECT COALESCE(SUM(taxable_amount), 0) AS taxable, COALESCE(SUM(exempt_amount), 0) AS exempt,
                COALESCE(SUM(vat_amount), 0) AS vat, COALESCE(SUM(total_amount), 0) AS total
         FROM sales_invoices WHERE ${whereClause}`,
        params
      );
      const purchases = await dbHelper.get(
        `SELECT COALESCE(SUM(taxable_amount), 0) AS taxable, COALESCE(SUM(exempt_amount), 0) AS exempt,
                COALESCE(SUM(vat_amount), 0) AS vat, COALESCE(SUM(total_amount), 0) AS total
         FROM purchase_invoices WHERE ${whereClause}`,
        params
      );
      const salesReturns = await dbHelper.get(
        `SELECT COALESCE(SUM(total_amount), 0) AS total FROM sales_returns
         WHERE ${whereClause}`,
        params
      );
      const purchaseReturns = await dbHelper.get(
        `SELECT COALESCE(SUM(total_amount), 0) AS total FROM purchase_returns
         WHERE ${whereClause}`,
        params
      );

      const grossSales = (Number(sales?.total) || 0) - (Number(salesReturns?.total) || 0);
      const grossPurchases = (Number(purchases?.total) || 0) - (Number(purchaseReturns?.total) || 0);

      return {
        success: true,
        data: {
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          period: {
            startDateAd: startDateAd || fiscalYear.start_date_ad,
            endDateAd: endDateAd || fiscalYear.end_date_ad,
          },
          netProfit: revenue - expenses,
          totalRevenue: revenue,
          totalExpenses: expenses,
          grossSales,
          grossPurchases,
          tradingGrossProfit: grossSales - grossPurchases,
          salesTaxable: Number(sales?.taxable) || 0,
          salesVat: Number(sales?.vat) || 0,
          purchaseTaxable: Number(purchases?.taxable) || 0,
          purchaseVat: Number(purchases?.vat) || 0,
          note: 'netProfit/totalRevenue/totalExpenses come from the ledger for the whole fiscal year. grossSales/grossPurchases use invoices for the requested period.',
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchItems(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const query = String(args.query || '').trim();
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      if (!query) {
        return { success: false, error: 'A search query is required' };
      }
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
        `SELECT i.*, u.symbol AS unit_symbol, ig.name AS group_name
         FROM items i
         LEFT JOIN item_groups ig ON i.item_group_id = ig.id
         LEFT JOIN units u ON u.id = i.unit_id
         ${whereClause}`,
        params
      );

      return { success: true, data: { items } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleSearchAccounts(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const query = String(args.query || '').trim();
      const nature = args.nature;
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      if (!query) {
        return { success: false, error: 'A search query is required' };
      }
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

      return { success: true, data: { accounts } };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetTrialBalance(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const { AccountingService } = await import('./accounting');
      const { asOfDateAd } = args;
      const fiscalYear = await this.resolveFiscalYear(args.fiscalYearId, context.businessId);
      if (!fiscalYear) {
        return { success: false, error: 'No fiscal year is configured for this business' };
      }

      const accounts = await dbHelper.all(
        `SELECT a.id, a.code, a.name, a.group_id, ag.name AS group_name, ag.nature AS group_nature,
                ayb.opening_balance, ayb.opening_balance_type
         FROM accounts a
         JOIN account_groups ag ON a.group_id = ag.id
         LEFT JOIN account_year_balances ayb ON ayb.account_id = a.id AND ayb.fiscal_year_id = ?
         WHERE a.business_id = ? AND a.is_active = 1
         ORDER BY ag.nature, a.name`,
        [fiscalYear.id, context.businessId]
      );

      const balanceMap = await AccountingService.getAllAccountsBalance(fiscalYear.id);
      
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
          fiscalYear: { id: fiscalYear.id, name: fiscalYear.name },
          asOfDateAd: asOfDateAd || null,
          totalDebit,
          totalCredit,
          isBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
          accountCount: trialBalance.length,
          accounts: trialBalance,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleGetOverdueCustomers(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    try {
      const daysOverdue = Math.min(Math.max(Number(args.daysOverdue) || 30, 1), 3650);
      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 200);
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

      return {
        success: true,
        data: {
          daysOverdue,
          cutoffDateAd: cutoffAd,
          customers,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  private async handleExplainFeature(args: any, context: { userId: number; businessId: string }): Promise<FunctionCallResult> {
    const feature = String(args.feature || '').trim().toLowerCase();
    const language = args.language === 'ne' || args.language === 'rn' ? args.language : 'en';
    if (!feature) {
      return { success: false, error: 'A feature name is required' };
    }
    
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

    const page = String(args.page || '').trim().toLowerCase();
    if (!page) {
      return { success: false, error: 'A page name is required' };
    }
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
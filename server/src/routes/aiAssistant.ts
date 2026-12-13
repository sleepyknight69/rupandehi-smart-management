import { Router, Request, Response } from 'express';
import { requireActiveAdmin } from '../middleware/auth';
import { aiAssistant } from '../services/aiAssistant';
import { dbHelper } from '../db/connection';
import crypto from 'crypto';

const router = Router();

// Initialize AI Assistant on first use
let initialized = false;
async function ensureInitialized() {
  if (!initialized) {
    await aiAssistant.initialize();
    initialized = true;
  }
}

/**
 * POST /api/ai/chat
 * Send a message to the AI Assistant and get a response
 */
router.post('/chat', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    const { messages, conversationId, overrideToken } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ success: false, error: 'Messages array is required' });
      return;
    }

    if (!req.user || !req.businessId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const result = await aiAssistant.chat(
      req.user.id,
      req.businessId,
      messages,
      conversationId,
      typeof overrideToken === 'string' ? overrideToken : undefined
    );

    res.json({ success: true, ...result });
  } catch (err: any) {
    console.error('[AI Chat Error]', err);
    res.status(500).json({ success: false, error: err.message || 'AI chat failed' });
  }
});

/**
 * POST /api/ai/verify-override
 * Verify the admin password after 3 consecutive off-topic requests.
 * Returns a single-use, 5-minute override token.
 */
router.post('/verify-override', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    if (!req.user || !req.businessId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = await aiAssistant.verifyOverride(req.user.id, req.businessId, password);
    res.json(result);
  } catch (err: any) {
    console.error('[AI Override Verify Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/conversations
 * Get all conversations for the current user/business
 */
router.get('/conversations', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    if (!req.user || !req.businessId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const conversations = await aiAssistant.getConversations(req.user.id, req.businessId);
    res.json({ success: true, conversations });
  } catch (err: any) {
    console.error('[AI Conversations Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/conversations/:id/messages
 * Get messages for a specific conversation
 */
router.get('/conversations/:id/messages', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    const { id } = req.params;
    if (!req.user || !req.businessId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    // A conversation ID is not a capability. Only the owner in the current
    // business may read its messages.
    const conversation = await dbHelper.get(
      'SELECT id FROM ai_conversations WHERE id = ? AND user_id = ? AND business_id = ?',
      [id, req.user.id, req.businessId]
    );
    if (!conversation) {
      res.status(404).json({ success: false, error: 'Conversation not found' });
      return;
    }

    const messages = await aiAssistant.getConversationMessages(id);
    res.json({ success: true, messages });
  } catch (err: any) {
    console.error('[AI Messages Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/ai/conversations/:id
 * Delete a conversation
 */
router.delete('/conversations/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const { id } = req.params;
    const deleted = await aiAssistant.deleteConversation(req.user.id, id);
    
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Conversation not found' });
      return;
    }

    res.json({ success: true, message: 'Conversation deleted' });
  } catch (err: any) {
    console.error('[AI Delete Conversation Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/ai/conversations/:id
 * Rename a conversation
 */
router.put('/conversations/:id', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const { id } = req.params;
    const { title } = req.body;

    if (!title || title.trim().length === 0) {
      res.status(400).json({ success: false, error: 'Title is required' });
      return;
    }

    const renamed = await aiAssistant.renameConversation(req.user.id, id, title.trim());
    
    if (!renamed) {
      res.status(404).json({ success: false, error: 'Conversation not found' });
      return;
    }

    res.json({ success: true, message: 'Conversation renamed' });
  } catch (err: any) {
    console.error('[AI Rename Conversation Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/config
 * Get AI Assistant configuration (admin only)
 */
router.get('/config', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    const config = aiAssistant.getConfig();
    if (!config) {
      res.json({ success: true, config: null });
      return;
    }

    // Don't expose API key in response
    const safeConfig = {
      ...config,
      apiKey: config.apiKey ? '****' : '',
    };

    res.json({ success: true, config: safeConfig });
  } catch (err: any) {
    console.error('[AI Config Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/ai/config
 * Update AI Assistant configuration (admin only)
 */
router.put('/config', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    const updates = req.body || {};
    const allowedKeys = [
      'enabled',
      'provider',
      'model',
      'endpoint',
      'apiKey',
      'maxTokens',
      'temperature',
      'systemPrompt',
      'allowedFeatures',
      'conversationRetentionDays',
      'rateLimitPerMinute',
      'rateLimitPerDay',
    ];

    // Pass camelCase fields through untouched. The service also accepts
    // snake_case aliases and applies the values to the in-memory config
    // immediately, so no server restart is needed after saving.
    const filteredUpdates: Record<string, any> = {};
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        filteredUpdates[key] = updates[key];
      }
    }

    await aiAssistant.updateConfig(filteredUpdates);

    const config = aiAssistant.getConfig();
    res.json({
      success: true,
      message: 'AI configuration updated',
      config: config ? { ...config, apiKey: config.apiKey ? '****' : '' } : null,
    });
  } catch (err: any) {
    console.error('[AI Config Update Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/ai/test-connection
 * Test the AI API connection
 */
router.post('/test-connection', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();
    const result = await aiAssistant.testConnection();
    res.json(result);
  } catch (err: any) {
    console.error('[AI Test Connection Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/available-tools
 * Get list of available AI tools
 */
router.get('/available-tools', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();
    const tools = aiAssistant.getAvailableTools();
    res.json({ success: true, tools });
  } catch (err: any) {
    console.error('[AI Tools Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/suggestions
 * Get contextual suggested questions based on current page
 */
router.get('/suggestions', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    await ensureInitialized();

    const { page, businessId } = req.query;
    const suggestions = getContextualSuggestions(page as string);
    
    res.json({ success: true, suggestions });
  } catch (err: any) {
    console.error('[AI Suggestions Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/activity-logs
 * Get AI activity logs (admin only)
 */
router.get('/activity-logs', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    if (!req.businessId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 1), 100);
    const offset = Math.max(parseInt(req.query.offset as string) || 0, 0);
    const userId = req.query.userId ? parseInt(req.query.userId as string) : undefined;

    // Always scope to the caller's business. Cross-business logs are never
    // exposed from the business AI endpoints.
    let whereClause = 'WHERE business_id = ?';
    const params: any[] = [req.businessId];

    if (userId) {
      whereClause += ' AND user_id = ?';
      params.push(userId);
    }

    const totalRow = await dbHelper.get<{ c: number }>(
      `SELECT COUNT(*) as c FROM ai_activity_logs ${whereClause}`,
      params
    );

    const logs = await dbHelper.all(
      `SELECT al.*, u.username, u.email 
       FROM ai_activity_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ${whereClause}
       ORDER BY al.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      logs: logs.map(log => ({
        ...log,
        details: log.details ? JSON.parse(log.details) : null,
      })),
      total: totalRow?.c || 0,
      limit,
      offset,
    });
  } catch (err: any) {
    console.error('[AI Activity Logs Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/ai/usage-stats
 * Get AI usage statistics (admin only)
 */
router.get('/usage-stats', requireActiveAdmin, async (req: Request, res: Response) => {
  try {
    if (!req.businessId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const periodDays = Math.min(Math.max(parseInt(req.query.periodDays as string) || 30, 1), 365);
    const cutoffDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000).toISOString();

    const totalConversations = await dbHelper.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM ai_conversations WHERE business_id = ? AND created_at >= ?',
      [req.businessId, cutoffDate]
    );

    const totalMessages = await dbHelper.get<{ c: number }>(
      `SELECT COUNT(*) as c
       FROM ai_messages m
       JOIN ai_conversations c ON c.id = m.conversation_id
       WHERE c.business_id = ? AND m.created_at >= ?`,
      [req.businessId, cutoffDate]
    );

    const uniqueUsers = await dbHelper.get<{ c: number }>(
      'SELECT COUNT(DISTINCT user_id) as c FROM ai_conversations WHERE business_id = ? AND created_at >= ?',
      [req.businessId, cutoffDate]
    );

    const avgMessagesPerConv = await dbHelper.get<{ avg: number }>(
      'SELECT AVG(message_count) as avg FROM ai_conversations WHERE business_id = ? AND created_at >= ?',
      [req.businessId, cutoffDate]
    );

    const toolCallRows = await dbHelper.all(
      `SELECT JSON_EXTRACT(m.metadata, '$.toolCalls') as tool_calls
       FROM ai_messages m
       JOIN ai_conversations c ON c.id = m.conversation_id
       WHERE c.business_id = ? AND m.role = 'assistant' AND m.created_at >= ?
         AND JSON_EXTRACT(m.metadata, '$.toolCalls') IS NOT NULL`,
      [req.businessId, cutoffDate]
    );

    const toolUsage: Record<string, number> = {};
    for (const row of toolCallRows) {
      let calls: any = row.tool_calls;
      try {
        if (typeof calls === 'string') calls = JSON.parse(calls);
      } catch {
        continue;
      }
      if (!Array.isArray(calls)) continue;
      for (const call of calls) {
        const name = call?.function?.name || 'unknown';
        toolUsage[name] = (toolUsage[name] || 0) + 1;
      }
    }

    res.json({
      success: true,
      stats: {
        periodDays,
        totalConversations: totalConversations?.c || 0,
        totalMessages: totalMessages?.c || 0,
        uniqueUsers: uniqueUsers?.c || 0,
        avgMessagesPerConversation: Math.round(Number(avgMessagesPerConv?.avg) || 0),
        toolUsage,
      },
    });
  } catch (err: any) {
    console.error('[AI Usage Stats Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

function getContextualSuggestions(page?: string): string[] {
  const baseSuggestions = [
    'How are my sales this week?',
    'Who owes me the most money?',
    'Which items are low on stock?',
    'Show my profit and loss this fiscal year',
    'Show my current cash and bank position',
    'Check my calendar and show pending cheques with dates',
    'यो हप्ताको बिक्री कस्तो छ?',
    'Sales kasto chha yo hapta?',
    'कसले मलाई सबैभन्दा धेरै तिर्न बाँकी छ?',
    'How do I create a credit note?',
  ];

  const pageSuggestions: Record<string, string[]> = {
    'sales-add': [
      'How do I create a sales invoice?',
      'What payment modes are available?',
      'How to apply discounts on items?',
    ],
    'purchases-add': [
      'How do I record a purchase invoice?',
      'How to handle purchase returns?',
    ],
    'items': [
      'Which items are low on stock?',
      'Show me top selling products',
      'How to add a new item?',
    ],
    'accounts': [
      'Show outstanding receivables',
      'Show outstanding payables',
      'How to add a new customer?',
    ],
    'reports': [
      'Generate trial balance',
      'Show profit and loss statement',
      'Sales register for this month',
    ],
    'receipts-add': [
      'How to record a receipt?',
      'What payment modes for receipts?',
    ],
    'payments-add': [
      'How to record a payment to supplier?',
      'Cheque payment entry process',
    ],
    'vouchers': [
      'How to create a journal voucher?',
      'Difference between payment and receipt',
    ],
    'returns-sales-add': [
      'How to process a sales return?',
      'Credit note vs refund difference',
    ],
  };

  const pageKey = page || 'overview';
  return [...(pageSuggestions[pageKey] || []), ...baseSuggestions].slice(0, 8);
}

export default router;
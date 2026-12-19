import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { GoogleGenAI, Type, type FunctionDeclaration } from 'npm:@google/genai@3.11.1';
import { readJsonWithLimit } from '../_shared/http.ts';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const MAX_PROMPT_CHARS = 800;
export const AI_TIMEOUT_MS = 25_000;
export const AI_RATE_LIMIT_MAX = 15;
export const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_TRACKED_USERS = 2_000;
const MAX_TOOL_ROUNDS = 4;
const MAX_HISTORY_TURNS = 6;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_ROLES = new Set(['admin', 'warehouse_manager', 'inventory_staff']);

export const ALLOWED_TOOL_NAMES = [
  'get_low_stock',
  'get_expiring_batches',
  'get_location_utilization',
  'get_shipment_status',
  'get_recent_movements',
] as const;

export type AllowedToolName = (typeof ALLOWED_TOOL_NAMES)[number];

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const userRateWindows = new Map<string, number[]>();

export function resetAiRateLimitsForTests(): void {
  userRateWindows.clear();
}

export function checkUserRateLimit(userId: string, nowMs = Date.now()): boolean {
  if (userRateWindows.size >= MAX_TRACKED_USERS && !userRateWindows.has(userId)) {
    for (const [k, hits] of userRateWindows.entries()) {
      const fresh = hits.filter((ts) => nowMs - ts < AI_RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) {
        userRateWindows.delete(k);
      } else {
        userRateWindows.set(k, fresh);
      }
    }
    if (userRateWindows.size >= MAX_TRACKED_USERS) {
      const oldest = userRateWindows.keys().next().value;
      if (oldest !== undefined) userRateWindows.delete(oldest);
    }
  }
  const prev = (userRateWindows.get(userId) ?? []).filter(
    (ts) => nowMs - ts < AI_RATE_LIMIT_WINDOW_MS,
  );
  if (prev.length >= AI_RATE_LIMIT_MAX) {
    userRateWindows.set(userId, prev);
    return false;
  }
  prev.push(nowMs);
  userRateWindows.set(userId, prev);
  return true;
}

export interface AiHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiAssistantRequestPayload {
  mode: 'qa' | 'reorder_insights';
  organization_id: string;
  prompt?: string;
  history?: AiHistoryTurn[];
}

function sanitizeControlChars(raw: string): string {
  return [...raw]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    })
    .join('')
    .trim();
}

export function validateAiRequestPayload(
  raw: unknown,
): { ok: true; data: AiAssistantRequestPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Payload must be a JSON object' };
  }
  const o = raw as Record<string, unknown>;
  const mode = o.mode === 'reorder_insights' ? 'reorder_insights' : 'qa';

  if (typeof o.organization_id !== 'string' || !UUID_RE.test(o.organization_id)) {
    return { ok: false, error: 'Invalid organization_id' };
  }

  let prompt: string | undefined;
  if (o.prompt !== undefined && o.prompt !== null) {
    if (typeof o.prompt !== 'string') {
      return { ok: false, error: 'Prompt must be a string' };
    }
    const trimmed = sanitizeControlChars(o.prompt);
    if (trimmed.length > MAX_PROMPT_CHARS) {
      return { ok: false, error: `Prompt exceeds maximum length of ${MAX_PROMPT_CHARS} characters` };
    }
    prompt = trimmed;
  }

  if (mode === 'qa' && (!prompt || prompt.length < 2)) {
    return { ok: false, error: 'Prompt is required for Q&A mode' };
  }

  let history: AiHistoryTurn[] | undefined;
  if (Array.isArray(o.history)) {
    history = o.history
      .slice(-MAX_HISTORY_TURNS)
      .flatMap((entry): AiHistoryTurn[] => {
        if (!entry || typeof entry !== 'object') return [];
        const item = entry as Record<string, unknown>;
        if ((item.role !== 'user' && item.role !== 'assistant') || typeof item.text !== 'string') {
          return [];
        }
        const cleaned = sanitizeControlChars(item.text).slice(0, MAX_PROMPT_CHARS);
        return cleaned ? [{ role: item.role, text: cleaned }] : [];
      });
  }

  return {
    ok: true,
    data: {
      mode,
      organization_id: o.organization_id,
      prompt,
      history,
    },
  };
}

export const READ_ONLY_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_low_stock',
    description:
      'Returns active products whose available stock is at or below reorder_level for the organization.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.INTEGER,
          description: 'Maximum rows to return (1 to 50, default 20).',
        },
      },
    },
  },
  {
    name: 'get_expiring_batches',
    description:
      'Returns batches whose status is expiring_soon or expired along with SKU, product name, expiry date, and days_remaining.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.INTEGER,
          description: 'Maximum rows to return (1 to 30, default 20).',
        },
      },
    },
  },
  {
    name: 'get_location_utilization',
    description:
      'Returns warehouse storage location occupancy metrics (capacity, total_on_hand, occupancy_pct, status).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        warehouse_id: {
          type: Type.STRING,
          description: 'Optional warehouse UUID filter.',
        },
      },
    },
  },
  {
    name: 'get_shipment_status',
    description:
      'Returns shipment counts grouped by status and the latest shipment statuses without customer PII.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_recent_movements',
    description:
      'Returns recent stock movements (receipt, transfer, adjustment, dispatch, reversal) for consumption velocity and reorder estimation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_id: {
          type: Type.STRING,
          description: 'Optional product UUID filter.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Maximum movements to return (1 to 50, default 30).',
        },
      },
    },
  },
];

export function isAllowedTool(name: string): name is AllowedToolName {
  return (ALLOWED_TOOL_NAMES as readonly string[]).includes(name);
}

export interface SupabaseQueryResult {
  data: unknown;
  error: { message: string } | null;
}

export interface SupabaseFilterBuilder extends PromiseLike<SupabaseQueryResult> {
  eq(column: string, value: unknown): SupabaseFilterBuilder;
  in(column: string, values: unknown[]): SupabaseFilterBuilder;
  order(column: string, options?: { ascending?: boolean }): SupabaseFilterBuilder;
  limit(count: number): SupabaseFilterBuilder;
}

export interface SupabaseUserClient {
  auth: {
    getUser(): Promise<{ data: { user: { id: string } | null }; error: { message: string } | null }>;
  };
  rpc(fn: string, params?: Record<string, unknown>): Promise<SupabaseQueryResult>;
  from(table: string): {
    select(columns: string): SupabaseFilterBuilder;
  };
}

export async function executeReadOnlyTool(
  userClient: SupabaseUserClient,
  orgId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!isAllowedTool(name)) {
    throw new Error(`Disallowed tool requested: ${name}`);
  }

  switch (name) {
    case 'get_low_stock': {
      const limit =
        typeof args.limit === 'number' && Number.isFinite(args.limit)
          ? Math.max(1, Math.min(Math.trunc(args.limit), 50))
          : 20;
      const { data, error } = await userClient.rpc('low_stock', {
        p_org_id: orgId,
        p_limit: limit,
      });
      if (error) throw new Error(error.message);
      return { items: data ?? [] };
    }

    case 'get_expiring_batches': {
      const limit =
        typeof args.limit === 'number' && Number.isFinite(args.limit)
          ? Math.max(1, Math.min(Math.trunc(args.limit), 30))
          : 20;
      const { data, error } = await userClient
        .from('batch_expiry_status')
        .select(
          'batch_id, expiry_date, status, days_remaining, batches(batch_number, product_id, products(sku, name))',
        )
        .eq('organization_id', orgId)
        .in('status', ['expiring_soon', 'expired'])
        .order('days_remaining', { ascending: true })
        .limit(limit);
      if (error) throw new Error(error.message);
      return { batches: data ?? [] };
    }

    case 'get_location_utilization': {
      let query = userClient
        .from('location_occupancy')
        .select(
          'location_id, warehouse_id, warehouse_name, location_code, location_name, location_type, capacity, total_on_hand, occupancy_pct, status',
        )
        .eq('organization_id', orgId)
        .order('occupancy_pct', { ascending: false })
        .limit(25);
      if (typeof args.warehouse_id === 'string' && UUID_RE.test(args.warehouse_id)) {
        query = query.eq('warehouse_id', args.warehouse_id);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return { locations: data ?? [] };
    }

    case 'get_shipment_status': {
      const [countsRes, recentRes] = await Promise.all([
        userClient.rpc('shipment_status_counts', { p_org_id: orgId }),
        userClient
          .from('shipments')
          .select('id, shipment_number, shipment_status, scheduled_dispatch, warehouses(name)')
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
          .limit(15),
      ]);
      if (countsRes.error) throw new Error(countsRes.error.message);
      if (recentRes.error) throw new Error(recentRes.error.message);
      return {
        status_counts: countsRes.data ?? [],
        recent_shipments: recentRes.data ?? [],
      };
    }

    case 'get_recent_movements': {
      const limit =
        typeof args.limit === 'number' && Number.isFinite(args.limit)
          ? Math.max(1, Math.min(Math.trunc(args.limit), 50))
          : 30;
      const productId =
        typeof args.product_id === 'string' && UUID_RE.test(args.product_id)
          ? args.product_id
          : null;
      const { data, error } = await userClient.rpc('stock_movements_page', {
        p_org_id: orgId,
        p_product_id: productId,
        p_movement_type: null,
        p_limit: limit,
        p_offset: 0,
      });
      if (error) throw new Error(error.message);
      const minimal = ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
        sku: row.sku,
        product_name: row.product_name,
        quantity: row.quantity,
        movement_type: row.movement_type,
        created_at: row.created_at,
      }));
      return { movements: minimal };
    }
  }
}

export interface GeminiClientLike {
  generateContent(params: {
    model: string;
    contents: unknown;
    config?: Record<string, unknown>;
  }): Promise<{
    text?: string;
    functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>;
    candidates?: Array<{ finishReason?: string; content?: unknown }>;
    promptFeedback?: { blockReason?: string };
  }>;
}

export interface AiHandlerDeps {
  createUserClient?: (authHeader: string) => SupabaseUserClient;
  createGeminiClient?: (apiKey: string) => GeminiClientLike;
  getEnv?: (key: string) => string | undefined;
  timeoutMs?: number;
}

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: CORS_HEADERS });
}

function mapGeminiError(err: unknown): { status: number; code: string; error: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'AI_TIMEOUT') {
    return { status: 504, code: 'timeout', error: 'AI assistant request timed out. Please retry.' };
  }
  if (msg === 'AI_BLOCKED') {
    return {
      status: 422,
      code: 'blocked_content',
      error: 'Response was blocked by safety filters. Try rephrasing your question.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg)) {
    return {
      status: 429,
      code: 'quota_exceeded',
      error: 'Gemini API quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    code: 'upstream_error',
    error: 'Unable to complete AI request right now.',
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function buildSuggestedActionsFromTools(
  usedTools: readonly AllowedToolName[],
): Array<{ label_key: string; route: string }> {
  const actions: Array<{ label_key: string; route: string }> = [];
  const seenRoutes = new Set<string>();
  const addAction = (label_key: string, route: string) => {
    if (!seenRoutes.has(route)) {
      seenRoutes.add(route);
      actions.push({ label_key, route });
    }
  };

  for (const tool of usedTools) {
    if (tool === 'get_low_stock' || tool === 'get_recent_movements') {
      addAction('ai.actions.openStock', '/stock');
    } else if (tool === 'get_location_utilization') {
      addAction('ai.actions.openStock', '/stock?tab=locations');
    } else if (tool === 'get_expiring_batches') {
      addAction('ai.actions.openAlerts', '/insights?tab=alerts');
    } else if (tool === 'get_shipment_status') {
      addAction('ai.actions.openShipments', '/shipments');
    }
  }
  return actions;
}

export async function handleAiRequest(req: Request, deps: AiHandlerDeps = {}): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed', code: 'method_not_allowed' }, 405);
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse({ error: 'Authentication required', code: 'unauthorized' }, 401);
  }

  const bodyResult = await readJsonWithLimit(req);
  if (!bodyResult.ok) {
    return jsonResponse({ error: bodyResult.error, code: 'invalid_request' }, bodyResult.status);
  }

  const parsed = validateAiRequestPayload(bodyResult.data);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error, code: 'validation_error' }, 400);
  }

  const getEnv = deps.getEnv ?? ((k: string) => Deno.env.get(k));
  const supabaseUrl = getEnv('SUPABASE_URL') ?? '';
  const anonKey = getEnv('SUPABASE_ANON_KEY') ?? '';
  const apiKey = getEnv('GEMINI_API_KEY') ?? '';
  const model = getEnv('GEMINI_MODEL') || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    return jsonResponse(
      { error: 'AI assistant is not configured on this environment.', code: 'not_configured' },
      503,
    );
  }

  const userClient: SupabaseUserClient = deps.createUserClient
    ? deps.createUserClient(authHeader)
    : (createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    }) as unknown as SupabaseUserClient);

  // Verify caller JWT and load org + role via user-scoped RLS client (never service_role)
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const userId = userData?.user?.id;
  if (userError || !userId) {
    return jsonResponse({ error: 'Invalid or expired session', code: 'unauthorized' }, 401);
  }

  const { data: ctxData, error: ctxError } = await userClient.rpc('get_my_context');
  if (ctxError || !ctxData || typeof ctxData !== 'object') {
    return jsonResponse({ error: 'Failed to load workspace context', code: 'forbidden' }, 403);
  }

  const memberships = Array.isArray((ctxData as { memberships?: unknown[] }).memberships)
    ? ((ctxData as { memberships: Array<{ organization_id?: string; role?: string }> }).memberships)
    : [];

  const targetMembership = memberships.find(
    (m) => m.organization_id === parsed.data.organization_id,
  );
  if (!targetMembership) {
    return jsonResponse({ error: 'Organization access denied', code: 'forbidden' }, 403);
  }
  if (!targetMembership.role || !ALLOWED_ROLES.has(targetMembership.role)) {
    return jsonResponse(
      { error: 'Your role does not permit AI Assistant access', code: 'forbidden' },
      403,
    );
  }

  if (!checkUserRateLimit(userId)) {
    return jsonResponse(
      { error: 'Rate limit exceeded. Please wait before asking again.', code: 'rate_limited' },
      429,
    );
  }

  const geminiClient: GeminiClientLike = deps.createGeminiClient
    ? deps.createGeminiClient(apiKey)
    : (() => {
      const ai = new GoogleGenAI({ apiKey });
      return {
        generateContent: (p) =>
          ai.models.generateContent(p as Parameters<typeof ai.models.generateContent>[0]),
      };
    })();

  const timeoutMs = deps.timeoutMs ?? AI_TIMEOUT_MS;
  const orgId = parsed.data.organization_id;

  try {
    const systemInstruction =
      'You are Supply Sarthi Inventory & Operations Advisor. You are strictly READ-ONLY and advisory. ' +
      'Never claim you changed stock, created shipments, or modified records. When suggesting an action (such as receiving stock, transferring between locations, or creating a request token), frame it clearly as a recommendation the user must verify and confirm in the app UI. ' +
      'Base every numeric answer strictly on tool outputs for the authenticated organization. Never invent SKUs, quantities, or PII. ' +
      'Format answers as concise plain text using simple "- " bullets and line breaks, without Markdown headings (#) or ** bold asterisks.';

    const usedTools: AllowedToolName[] = [];

    if (parsed.data.mode === 'reorder_insights') {
      const [lowStockData, movementsData] = await Promise.all([
        executeReadOnlyTool(userClient, orgId, 'get_low_stock', { limit: 25 }),
        executeReadOnlyTool(userClient, orgId, 'get_recent_movements', { limit: 50 }),
      ]);
      usedTools.push('get_low_stock', 'get_recent_movements');

      const promptText =
        parsed.data.prompt && parsed.data.prompt.length > 0
          ? parsed.data.prompt
          : 'Analyze low-stock risk and suggest practical reorder quantities based on reorder_level deficits and recent outbound dispatch/movement velocity.';

      const insightPrompt =
        `${promptText}\n\n` +
        `Verified organization data (JSON, read-only):\n` +
        `LOW_STOCK: ${JSON.stringify(lowStockData.items)}\n` +
        `RECENT_MOVEMENTS: ${JSON.stringify(movementsData.movements)}\n\n` +
        `Provide: (1) highest-risk SKUs first, (2) suggested reorder quantity with brief reasoning from reorder_level and recent movements, and (3) a reminder to confirm receipts in Stock / Requests.`;

      const resp = await withTimeout(
        geminiClient.generateContent({
          model,
          contents: insightPrompt,
          config: { systemInstruction, temperature: 0.2 },
        }),
        timeoutMs,
      );

      if (
        resp.promptFeedback?.blockReason ||
        resp.candidates?.some((c) => c.finishReason === 'SAFETY')
      ) {
        throw new Error('AI_BLOCKED');
      }

      return jsonResponse(
        {
          mode: 'reorder_insights',
          answer: (resp.text ?? '').trim() || 'No reorder insights could be generated.',
          tools_used: usedTools,
          advisory: true,
          suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock' }],
        },
        200,
      );
    }

    // Q&A mode with allow-listed Gemini function calling + bounded chat history
    const userPrompt = parsed.data.prompt!;
    const conversation: unknown[] = [
      ...(parsed.data.history ?? []).map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts: [{ text: userPrompt }] },
    ];

    let response = await withTimeout(
      geminiClient.generateContent({
        model,
        contents: conversation,
        config: {
          systemInstruction,
          temperature: 0.2,
          tools: [{ functionDeclarations: READ_ONLY_FUNCTION_DECLARATIONS }],
        },
      }),
      timeoutMs,
    );

    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      if (
        response.promptFeedback?.blockReason ||
        response.candidates?.some((c) => c.finishReason === 'SAFETY')
      ) {
        throw new Error('AI_BLOCKED');
      }

      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        break;
      }

      const modelContent = response.candidates?.[0]?.content ?? {
        role: 'model',
        parts: calls.map((c) => ({ functionCall: c })),
      };
      const responseParts: Array<{ functionResponse: Record<string, unknown> }> = [];

      for (const call of calls) {
        const toolName = call.name ?? '';
        if (!isAllowedTool(toolName)) {
          return jsonResponse(
            { error: `Requested tool "${toolName}" is not permitted`, code: 'disallowed_tool' },
            400,
          );
        }

        const toolResult = await executeReadOnlyTool(
          userClient,
          orgId,
          toolName,
          call.args ?? {},
        );
        if (!usedTools.includes(toolName)) {
          usedTools.push(toolName);
        }

        responseParts.push({
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: toolName,
            response: toolResult,
          },
        });
      }

      conversation.push(modelContent, {
        role: 'user',
        parts: responseParts,
      });

      response = await withTimeout(
        geminiClient.generateContent({
          model,
          contents: conversation,
          config: {
            systemInstruction,
            temperature: 0.2,
            tools: [{ functionDeclarations: READ_ONLY_FUNCTION_DECLARATIONS }],
          },
        }),
        timeoutMs,
      );
    }

    if (
      response.promptFeedback?.blockReason ||
      response.candidates?.some((c) => c.finishReason === 'SAFETY')
    ) {
      throw new Error('AI_BLOCKED');
    }

    return jsonResponse(
      {
        mode: 'qa',
        answer: (response.text ?? '').trim() || 'No answer could be generated for this query.',
        tools_used: usedTools,
        advisory: true,
        suggested_actions: buildSuggestedActionsFromTools(usedTools),
      },
      200,
    );
  } catch (err) {
    const mapped = mapGeminiError(err);
    return jsonResponse({ error: mapped.error, code: mapped.code }, mapped.status);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleAiRequest(req));
}

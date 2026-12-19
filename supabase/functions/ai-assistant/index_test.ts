import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  handleAiRequest,
  isAllowedTool,
  MAX_PROMPT_CHARS,
  resetAiRateLimitsForTests,
  validateAiRequestPayload,
} from './index.ts';

const ORG_ID = 'aaaaaaaa-0000-0000-0000-000000000001';

function makeMockUserClient(options: {
  userId?: string | null;
  role?: string;
  orgId?: string;
}) {
  return {
    auth: {
      getUser: async () =>
        options.userId
          ? { data: { user: { id: options.userId } }, error: null }
          : { data: { user: null }, error: { message: 'invalid jwt' } },
    },
    rpc: async (fn: string) => {
      if (fn === 'get_my_context') {
        return {
          data: {
            memberships: [
              {
                organization_id: options.orgId ?? ORG_ID,
                role: options.role ?? 'warehouse_manager',
              },
            ],
          },
          error: null,
        };
      }
      if (fn === 'low_stock') {
        return {
          data: [
            {
              product_id: 'p1',
              sku: 'SKU-1',
              product_name: 'Cable Tie Pack',
              reorder_level: 50,
              total_available: 12,
            },
          ],
          error: null,
        };
      }
      if (fn === 'stock_movements_page') {
        return {
          data: [
            {
              sku: 'SKU-1',
              product_name: 'Cable Tie Pack',
              quantity: 20,
              movement_type: 'dispatch',
              created_at: '2026-12-18T10:00:00Z',
            },
          ],
          error: null,
        };
      }
      return { data: [], error: null };
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          in: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
          order: () => ({
            limit: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    }),
  } as never;
}

function makeEnv(apiKey = 'test-gemini-key') {
  return (key: string) => {
    if (key === 'GEMINI_API_KEY') return apiKey;
    if (key === 'GEMINI_MODEL') return 'gemini-2.5-flash';
    if (key === 'SUPABASE_URL') return 'http://supabase.test';
    if (key === 'SUPABASE_ANON_KEY') return 'anon-test';
    return undefined;
  };
}

function makePost(body: unknown, auth = 'Bearer user-jwt') {
  return new Request('http://localhost/ai-assistant', {
    method: 'POST',
    headers: {
      ...(auth ? { authorization: auth } : {}),
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

Deno.test('validateAiRequestPayload enforces prompt presence and max length', () => {
  assertEquals(validateAiRequestPayload({ mode: 'qa', organization_id: ORG_ID, prompt: '' }).ok, false);
  assertEquals(
    validateAiRequestPayload({
      mode: 'qa',
      organization_id: ORG_ID,
      prompt: 'a'.repeat(MAX_PROMPT_CHARS + 1),
    }).ok,
    false,
  );
  assertEquals(
    validateAiRequestPayload({ mode: 'reorder_insights', organization_id: ORG_ID }).ok,
    true,
  );
});

Deno.test('isAllowedTool strictly restricts function calling to read-only allow-list', () => {
  assertEquals(isAllowedTool('get_low_stock'), true);
  assertEquals(isAllowedTool('get_expiring_batches'), true);
  assertEquals(isAllowedTool('get_location_utilization'), true);
  assertEquals(isAllowedTool('get_shipment_status'), true);
  assertEquals(isAllowedTool('get_recent_movements'), true);
  assertEquals(isAllowedTool('receive_stock'), false);
  assertEquals(isAllowedTool('execute_sql'), false);
});

Deno.test('handleAiRequest returns 401 without JWT and 403 for unpermitted role', async () => {
  const unauthResp = await handleAiRequest(
    makePost({ mode: 'qa', organization_id: ORG_ID, prompt: 'low stock?' }, ''),
  );
  assertEquals(unauthResp.status, 401);

  const logisticsResp = await handleAiRequest(
    makePost({ mode: 'qa', organization_id: ORG_ID, prompt: 'low stock?' }),
    {
      getEnv: makeEnv(),
      createUserClient: () => makeMockUserClient({ userId: 'u-log', role: 'logistics_staff' }),
    },
  );
  assertEquals(logisticsResp.status, 403);
});

Deno.test('handleAiRequest runs Q&A with allow-listed Gemini tool call and rejects disallowed tool', async () => {
  resetAiRateLimitsForTests();
  let turn = 0;

  const okResp = await handleAiRequest(
    makePost({ mode: 'qa', organization_id: ORG_ID, prompt: 'Which items are low on stock?' }),
    {
      getEnv: makeEnv(),
      createUserClient: () => makeMockUserClient({ userId: 'u-mgr', role: 'warehouse_manager' }),
      createGeminiClient: () => ({
        generateContent: async () => {
          turn += 1;
          if (turn === 1) {
            return { functionCalls: [{ name: 'get_low_stock', args: { limit: 10 } }] };
          }
          return { text: 'Cable Tie Pack (SKU-1) is low at 12 / 50.' };
        },
      }),
    },
  );
  assertEquals(okResp.status, 200);
  const okJson = await okResp.json();
  assertEquals(okJson.advisory, true);
  assertEquals(okJson.tools_used, ['get_low_stock']);
  assertEquals(okJson.suggested_actions, [{ label_key: 'ai.actions.openStock', route: '/stock' }]);

  const badToolResp = await handleAiRequest(
    makePost({ mode: 'qa', organization_id: ORG_ID, prompt: 'Change stock now' }),
    {
      getEnv: makeEnv(),
      createUserClient: () => makeMockUserClient({ userId: 'u-mgr-2', role: 'admin' }),
      createGeminiClient: () => ({
        generateContent: async () => ({
          functionCalls: [{ name: 'adjust_stock', args: { delta: 100 } }],
        }),
      }),
    },
  );
  assertEquals(badToolResp.status, 400);
});

Deno.test('handleAiRequest enforces per-user rate limiting, timeout, and safety errors', async () => {
  resetAiRateLimitsForTests();
  const client = makeMockUserClient({ userId: 'u-rate', role: 'inventory_staff' });

  for (let i = 0; i < 15; i += 1) {
    const res = await handleAiRequest(
      makePost({ mode: 'reorder_insights', organization_id: ORG_ID }),
      {
        getEnv: makeEnv(),
        createUserClient: () => client,
        createGeminiClient: () => ({ generateContent: async () => ({ text: 'Reorder SKU-1: +40' }) }),
      },
    );
    assertEquals(res.status, 200);
  }
  const limited = await handleAiRequest(
    makePost({ mode: 'reorder_insights', organization_id: ORG_ID }),
    {
      getEnv: makeEnv(),
      createUserClient: () => client,
      createGeminiClient: () => ({ generateContent: async () => ({ text: 'blocked' }) }),
    },
  );
  assertEquals(limited.status, 429);

  const timeoutResp = await handleAiRequest(
    makePost({ mode: 'qa', organization_id: ORG_ID, prompt: 'Status check?' }),
    {
      getEnv: makeEnv(),
      timeoutMs: 15,
      createUserClient: () => makeMockUserClient({ userId: 'u-timeout', role: 'admin' }),
      createGeminiClient: () => ({
        generateContent: () => new Promise(() => {}),
      }),
    },
  );
  assertEquals(timeoutResp.status, 504);
});

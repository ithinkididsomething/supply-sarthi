import {
  DEMO_INVENTORY_OVERVIEW,
  DEMO_LOCATIONS,
  DEMO_MOVEMENTS,
  DEMO_SHIPMENTS,
  isDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';

export type AiAssistantMode = 'qa' | 'reorder_insights';

export interface AiSuggestedAction {
  label_key: string;
  route: string;
}

export interface AiAssistantResponse {
  mode: AiAssistantMode;
  answer: string;
  tools_used: string[];
  advisory: true;
  suggested_actions: AiSuggestedAction[];
}

export interface AiChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiAssistantRequestInput {
  organizationId: string;
  mode: AiAssistantMode;
  prompt?: string;
  history?: AiChatHistoryTurn[];
}

export const aiKeys = {
  all: ['ai-assistant'] as const,
  reorder: (orgId: string) => ['ai-assistant', 'reorder', orgId] as const,
};

function buildDemoAiResponse(input: AiAssistantRequestInput): AiAssistantResponse {
  const lowItems = DEMO_INVENTORY_OVERVIEW.filter(
    (item) => (item.reorder_level ?? 0) > 0 && item.quantity_available <= (item.reorder_level ?? 0),
  );

  if (input.mode === 'reorder_insights') {
    if (lowItems.length === 0) {
      return {
        mode: 'reorder_insights',
        answer: 'All demo products are currently above their reorder levels.',
        tools_used: ['get_low_stock', 'get_recent_movements'],
        advisory: true,
        suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock' }],
      };
    }
    const lines = lowItems.map((item) => {
      const deficit = Math.max((item.reorder_level ?? 0) * 2 - item.quantity_available, 10);
      return `• ${item.product_name} (${item.sku}): ${item.quantity_available} available vs reorder level ${item.reorder_level}. Suggested reorder: ~${deficit} units (verify before receiving).`;
    });
    return {
      mode: 'reorder_insights',
      answer: `Demo Advisory Reorder Insights (${lowItems.length} low-stock SKUs):\n${lines.join('\n')}`,
      tools_used: ['get_low_stock', 'get_recent_movements'],
      advisory: true,
      suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock' }],
    };
  }

  const q = (input.prompt ?? '').toLowerCase();
  if (q.includes('ship') || q.includes('dispatch') || q.includes('transit')) {
    const active = DEMO_SHIPMENTS.filter(
      (s) => s.shipment_status !== 'delivered' && s.shipment_status !== 'cancelled',
    );
    return {
      mode: 'qa',
      answer: `Demo Advisory: ${DEMO_SHIPMENTS.length} total shipments (${active.length} active). Latest: ${DEMO_SHIPMENTS.slice(0, 3).map((s) => `${s.shipment_number} (${s.shipment_status})`).join(', ')}.`,
      tools_used: ['get_shipment_status'],
      advisory: true,
      suggested_actions: [{ label_key: 'ai.actions.openShipments', route: '/shipments' }],
    };
  }
  if (q.includes('locat') || q.includes('util') || q.includes('capac')) {
    return {
      mode: 'qa',
      answer: `Demo Advisory: ${DEMO_LOCATIONS.length} tracked storage locations across demo warehouses. Review utilization in Stock → Locations.`,
      tools_used: ['get_location_utilization'],
      advisory: true,
      suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock?tab=locations' }],
    };
  }
  if (q.includes('expir') || q.includes('batch')) {
    return {
      mode: 'qa',
      answer: `Demo Advisory: Check Stock / Insights → Alerts for batches marked expiring_soon or expired before dispatching.`,
      tools_used: ['get_expiring_batches'],
      advisory: true,
      suggested_actions: [{ label_key: 'ai.actions.openAlerts', route: '/insights?tab=alerts' }],
    };
  }

  return {
    mode: 'qa',
    answer: `Demo Advisory: ${lowItems.length} item(s) are at/below reorder level, and ${DEMO_MOVEMENTS.length} recent demo stock movements are recorded.`,
    tools_used: ['get_low_stock', 'get_recent_movements'],
    advisory: true,
    suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock' }],
  };
}

export async function invokeAiAssistant(
  input: AiAssistantRequestInput,
): Promise<AiAssistantResponse> {
  if (!input.organizationId) {
    throw new Error('Organization is required');
  }
  if (isDemoSessionActive()) {
    return buildDemoAiResponse(input);
  }

  const { data, error } = await supabase.functions.invoke<
    AiAssistantResponse & { error?: string; code?: string }
  >('ai-assistant', {
    body: {
      organization_id: input.organizationId,
      mode: input.mode,
      ...(input.prompt !== undefined ? { prompt: input.prompt } : {}),
      ...(input.history && input.history.length > 0 ? { history: input.history.slice(-6) } : {}),
    },
  });

  if (error) {
    let detailedError: string | undefined;
    try {
      const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
      const body = await ctx?.json?.();
      if (body && typeof body.error === 'string' && body.error.trim().length > 0) {
        detailedError = body.error;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detailedError || error.message || 'AI assistant request failed');
  }
  if (!data || typeof data.answer !== 'string') {
    throw new Error(data?.error || 'Unexpected AI assistant response');
  }

  return {
    mode: data.mode,
    answer: data.answer,
    tools_used: Array.isArray(data.tools_used) ? data.tools_used : [],
    advisory: true,
    suggested_actions: Array.isArray(data.suggested_actions) ? data.suggested_actions : [],
  };
}

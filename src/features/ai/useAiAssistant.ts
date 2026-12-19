import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import {
  aiKeys,
  invokeAiAssistant,
  type AiChatHistoryTurn,
  type AiSuggestedAction,
} from '@/services/ai.service';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolsUsed?: string[];
  suggestedActions?: AiSuggestedAction[];
}

export function useAiAssistant(organizationId: string) {
  const [messagesByOrg, setMessagesByOrg] = useState<Record<string, AiChatMessage[]>>({});
  const messages = useMemo(
    () => (organizationId ? (messagesByOrg[organizationId] ?? []) : []),
    [messagesByOrg, organizationId],
  );

  const qaMutation = useMutation({
    mutationFn: ({
      targetOrgId,
      prompt,
      history,
    }: {
      targetOrgId: string;
      prompt: string;
      history: AiChatHistoryTurn[];
    }) =>
      invokeAiAssistant({
        organizationId: targetOrgId,
        mode: 'qa',
        prompt,
        history,
      }),
    onMutate: ({ targetOrgId, prompt }) => {
      const id = `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setMessagesByOrg((prev) => ({
        ...prev,
        [targetOrgId]: [...(prev[targetOrgId] ?? []), { id, role: 'user', text: prompt }],
      }));
    },
    onSuccess: (response, { targetOrgId }) => {
      const id = `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setMessagesByOrg((prev) => ({
        ...prev,
        [targetOrgId]: [
          ...(prev[targetOrgId] ?? []),
          {
            id,
            role: 'assistant',
            text: response.answer,
            toolsUsed: response.tools_used,
            suggestedActions: response.suggested_actions,
          },
        ],
      }));
    },
  });

  const reorderQuery = useQuery({
    queryKey: aiKeys.reorder(organizationId),
    queryFn: () =>
      invokeAiAssistant({
        organizationId,
        mode: 'reorder_insights',
      }),
    enabled: false,
    retry: false,
    staleTime: 60_000,
  });

  const askQuestion = useCallback(
    (rawPrompt: string) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || !organizationId || qaMutation.isPending) return;
      const history: AiChatHistoryTurn[] = messages
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));
      qaMutation.mutate({ targetOrgId: organizationId, prompt: trimmed, history });
    },
    [messages, organizationId, qaMutation],
  );

  const clearChat = useCallback(() => {
    if (organizationId) {
      setMessagesByOrg((prev) => ({ ...prev, [organizationId]: [] }));
    }
    qaMutation.reset();
  }, [organizationId, qaMutation]);

  return {
    messages,
    askQuestion,
    clearChat,
    isAsking: qaMutation.isPending,
    askError: qaMutation.error instanceof Error ? qaMutation.error.message : null,
    reorderData: reorderQuery.data ?? null,
    isGeneratingReorder: reorderQuery.isFetching,
    reorderError: reorderQuery.error instanceof Error ? reorderQuery.error.message : null,
    generateReorderInsights: reorderQuery.refetch,
  };
}

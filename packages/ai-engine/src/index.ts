/** Phase 6 AI Gateway extension point scaffold — advisory only. */
export type AiGatewayCapability =
  | 'quote_summarization'
  | 'risk_explanation'
  | 'missing_information_detection'
  | 'underwriting_recommendation'
  | 'document_extraction'
  | 'customer_conversation'
  | 'agent_assistance';

export type AiGatewayRequest = {
  capability: AiGatewayCapability;
  tenantId: string;
  quoteId?: string;
  payload: Record<string, unknown>;
};

export type AiGatewayResponse = {
  capability: AiGatewayCapability;
  advisory: true;
  content: string;
  citations?: string[];
};

/**
 * AI must never become authoritative for premium or rules.
 * Register a provider later; default is a no-op extension point.
 */
export type AiGateway = {
  invoke(request: AiGatewayRequest): Promise<AiGatewayResponse>;
};

export const nullAiGateway: AiGateway = {
  async invoke(request) {
    return {
      capability: request.capability,
      advisory: true,
      content: '',
    };
  },
};

export const ai_enginePackage = {
  name: '@insuranex/ai-engine',
  phase: 6,
} as const;

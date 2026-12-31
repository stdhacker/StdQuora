import type { ProviderConnection } from "@std-quora/shared";

export interface ProviderConnectionPolicy {
  providerId: string;
  quotaScope: "project" | "account" | "key";
  allowsMultipleAuthorizedProjects: boolean;
  policySummary: string;
  duplicateProjectWarning: string;
}

const PROVIDER_POLICIES: Record<string, ProviderConnectionPolicy> = {
  "google-gemini": {
    providerId: "google-gemini",
    quotaScope: "project",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "Google Gemini quotas (RPM/TPM/RPD) are enforced per Google Cloud / AI Studio project, not per API key. Multiple keys in the same project share one quota.",
    duplicateProjectWarning:
      "Another connection already uses this Google Cloud / AI Studio project label. Adding a second key from the same project will not increase throughput.",
  },
  groq: {
    providerId: "groq",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "Groq rate limits apply per organization/account tier. Multiple keys within one organization share the same limits.",
    duplicateProjectWarning:
      "Another Groq connection uses this organization/project label and will share its rate limits.",
  },
  openrouter: {
    providerId: "openrouter",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "OpenRouter :free models share account-wide RPM/RPD limits across all keys; per-key spend limits apply only to paid credits.",
    duplicateProjectWarning:
      "Another OpenRouter connection uses this account/project label; free-tier limits remain shared per account.",
  },
  mistral: {
    providerId: "mistral",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "Mistral API limits (TPM/RPS) apply per organization spend tier; pay-as-you-go billing is required for API calls.",
    duplicateProjectWarning:
      "Another Mistral connection shares this organization label and upstream limits.",
  },
  freellmapi: {
    providerId: "freellmapi",
    quotaScope: "key",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "FreeLLMAPI routes requests through your self-hosted gateway endpoint and respects the upstream provider accounts you configured.",
    duplicateProjectWarning: "Another FreeLLMAPI connection points to this project/endpoint label.",
  },
  openai: {
    providerId: "openai",
    quotaScope: "project",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "OpenAI limits (RPM/TPM/monthly budget) are shared across your organization/project tier.",
    duplicateProjectWarning:
      "Another OpenAI connection already uses this project/organization label.",
  },
  anthropic: {
    providerId: "anthropic",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "Anthropic limits (RPM, ITPM, OTPM) are enforced at the organization level across keys.",
    duplicateProjectWarning: "Another Anthropic connection already uses this organization label.",
  },
  cerebras: {
    providerId: "cerebras",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary: "Cerebras developer/trial quotas apply per account and model.",
    duplicateProjectWarning:
      "Another Cerebras connection uses this account label and shares its quota.",
  },
  cohere: {
    providerId: "cohere",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary:
      "Cohere trial keys share a 20 RPM and 1,000 calls/month cap across your account.",
    duplicateProjectWarning:
      "Another Cohere connection uses this account label and shares trial caps.",
  },
  deepseek: {
    providerId: "deepseek",
    quotaScope: "account",
    allowsMultipleAuthorizedProjects: true,
    policySummary: "DeepSeek uses account-level credit balance and dynamic concurrency control.",
    duplicateProjectWarning: "Another DeepSeek connection shares this account label.",
  },
  ollama: {
    providerId: "ollama",
    quotaScope: "key",
    allowsMultipleAuthorizedProjects: true,
    policySummary: "Ollama runs locally on your device with no cloud quota limits.",
    duplicateProjectWarning: "Another Ollama connection already uses this endpoint label.",
  },
};

export function getProviderConnectionPolicy(providerId: string): ProviderConnectionPolicy {
  return (
    PROVIDER_POLICIES[providerId] ?? {
      providerId,
      quotaScope: "account",
      allowsMultipleAuthorizedProjects: true,
      policySummary:
        "Multiple authorized connections are allowed only within the provider's terms of service; never create multiple identities to bypass free-tier limits.",
      duplicateProjectWarning:
        "Another connection already uses this project/account label and may share upstream limits.",
    }
  );
}

/**
 * Checks if adding or updating a connection overlaps an existing project/account label
 * or could give a false expectation of multiplied quota.
 */
export function evaluateConnectionPolicyNotice(
  existingConnections: readonly ProviderConnection[],
  candidateProviderId: string,
  candidateProjectLabel?: string,
  excludeConnectionId?: string,
): string | null {
  const policy = getProviderConnectionPolicy(candidateProviderId);
  const normalizedProject = candidateProjectLabel?.trim().toLowerCase();
  const sameProvider = existingConnections.filter(
    (c) => c.providerId === candidateProviderId && c.id !== excludeConnectionId,
  );

  if (normalizedProject) {
    const duplicate = sameProvider.some(
      (c) => c.projectLabel?.trim().toLowerCase() === normalizedProject,
    );
    if (duplicate) {
      return policy.duplicateProjectWarning;
    }
  }

  if (sameProvider.length > 0 && policy.quotaScope !== "key") {
    return policy.policySummary;
  }

  return null;
}

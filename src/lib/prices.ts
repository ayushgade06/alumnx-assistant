/** USD per 1M tokens, paid tier, checked on 30 Dec 2026. */
export const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  "gemini-3.1-flash-lite": { input: 0.25, cached: 0.025, output: 1.5 },
  "gemini-3.5-flash-lite": { input: 0.3, cached: 0.03, output: 2.5 },
  "gemini-embedding-001": { input: 0.15, cached: 0.15, output: 0 },
};

export type TokenCount = {
  /** All input tokens, including the cached ones. */
  input: number;
  cached: number;
  output: number;
};

export function costUsd(model: string, { input, cached, output }: TokenCount): number {
  const price = PRICES[model];
  if (!price) throw new Error(`No price for model ${model}`);
  return ((input - cached) * price.input + cached * price.cached + output * price.output) / 1e6;
}

/** The proxy does not report embedding tokens, so they are estimated. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

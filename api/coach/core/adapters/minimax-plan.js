/* MiniMax's subscription plan (M Plan, once Token Plan): the same Chat Completions API as MiniMax
 * API, called with the plan's own key. */
import { httpAdapter } from './http.js';
import { chatCompletionsSpec } from './openai.js';

export const minimaxPlanSpec = chatCompletionsSpec('minimax-plan', { maxTokensField: 'max_tokens' });
export default httpAdapter(minimaxPlanSpec);

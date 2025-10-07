import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';

export const ai = genkit({
  promptDir: './prompts',
  plugins: [
    googleAI({
      apiKey: process.env.GOOGLE_GENAI_API_KEY,
    }),
  ],
  // Explicitly set the default model to ensure consistency
  model: 'googleai/gemini-2.0-flash',
  defaultOptions: {
    config: {
      maxOutputTokens: 8192, // Max output token for gemini 2.0 flash
    },
  },
});

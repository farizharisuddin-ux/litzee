
'use server';
/**
 * @fileOverview A Genkit flow to generate a concise title for a chat conversation.
 *
 * - generateChatTitleFlow - A function that takes a conversation excerpt and returns a title.
 * - GenerateChatTitleInput - The input type for the flow.
 * - GenerateChatTitleOutput - The return type for the flow.
 */

import { ai } from '@/ai/ai-instance';
import { z } from 'genkit';

const LOG_PREFIX_GEN_TITLE_FLOW = "[GenerateChatTitleFlow]";

const GenerateChatTitleInputSchema = z.object({
  conversationExcerpt: z.string().describe('A short excerpt of the conversation, typically the first few messages, to generate a title from.'),
});
export type GenerateChatTitleInput = z.infer<typeof GenerateChatTitleInputSchema>;

const GenerateChatTitleOutputSchema = z.object({
  title: z.string().describe('A concise and relevant title for the chat conversation (max 5-7 words).'),
});
export type GenerateChatTitleOutput = z.infer<typeof GenerateChatTitleOutputSchema>;


export async function generateChatTitle(input: GenerateChatTitleInput): Promise<GenerateChatTitleOutput> {
  console.log(`${LOG_PREFIX_GEN_TITLE_FLOW} Starting flow with excerpt: "${input.conversationExcerpt.substring(0, 100)}..."`);
  try {
    const result = await generateChatTitleFlow(input);
    console.log(`${LOG_PREFIX_GEN_TITLE_FLOW} Flow completed successfully. Title: "${result.title}"`);
    return result;
  } catch (error: any) {
    console.error(`${LOG_PREFIX_GEN_TITLE_FLOW} Error executing flow: ${error.message}`, error.stack);
    // Return a default title in case of any unhandled error in the flow itself
    return { title: "Chat Session (Default)" };
  }
}

const titlePrompt = ai.definePrompt({
  name: 'generateChatTitlePrompt',
  input: { schema: GenerateChatTitleInputSchema },
  output: { schema: GenerateChatTitleOutputSchema },
  model: 'googleai/gemini-2.0-flash', 
  prompt: `Based on the following conversation excerpt, generate a very short, concise, and relevant title (max 5-7 words) that captures the main topic.

Conversation Excerpt:
"
{{conversationExcerpt}}
"

Return ONLY the title as a JSON object with a "title" key. For example: {"title": "Your Generated Title"}
`,
  output: { format: 'json' }, // Ensure output format is JSON
});

const generateChatTitleFlow = ai.defineFlow(
  {
    name: 'generateChatTitleFlow',
    inputSchema: GenerateChatTitleInputSchema,
    outputSchema: GenerateChatTitleOutputSchema,
  },
  async (input) => {
    console.log(`${LOG_PREFIX_GEN_TITLE_FLOW} Inside flow execution. Input excerpt: "${input.conversationExcerpt.substring(0, 100)}..."`);
    let outputTitle = "Chat Session (Flow Default)";
    try {
      const { output } = await titlePrompt(input);
      if (!output || typeof output.title !== 'string' || output.title.trim() === "") {
        console.warn(`${LOG_PREFIX_GEN_TITLE_FLOW} AI failed to generate a valid title string or title was empty. Output was:`, output);
        // Keep default title
      } else {
        outputTitle = output.title;
        console.log(`${LOG_PREFIX_GEN_TITLE_FLOW} AI generated title: "${outputTitle}"`);
      }
    } catch (error: any) {
      console.error(`${LOG_PREFIX_GEN_TITLE_FLOW} Error calling titlePrompt: ${error.message}`, error.stack);
      // Keep default title on error
    }
    return { title: outputTitle };
  }
);


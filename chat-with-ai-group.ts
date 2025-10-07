
'use server';
/**
 * @fileOverview A flow for chatting with a group of personalized AI models.
 * Allows multiple members to respond in a single turn.
 *
 * - chatWithAiGroup - A function that handles the group chat process.
 * - ChatWithAiGroupInput - The input type for the chatWithAiGroup function.
 * - ChatWithAiGroupOutput - The return type for the chatWithAiGroup function.
 */

import { ai } from '@/ai/ai-instance';
import { z } from 'genkit';
import { type AiModel } from '@/types/rtdb';

const LOG_PREFIX_GROUP_CHAT_FLOW = "[GroupChatFlowMultiple]";

const MemberSchema = z.object({
    id: z.string(),
    name: z.string(),
    avatarUrl: z.string().describe("The AI member's avatar as a full data URI. (This will NOT be sent to the LLM to save tokens/memory)."),
    userName: z.string().describe("The name THIS specific AI member should call the user."), // Clarified description
    personality: z.string(),
    description: z.string(),
    userId: z.string(),
    createdAt: z.string().datetime({ message: "Invalid date time string format" }),
});

const GroupHistoryMessageSchema = z.object({
  role: z.enum(['user', 'model']).describe("The role of the speaker."),
  text: z.string().describe("The content of the message."),
  senderId: z.string().optional().describe("The ID of the AI member if role is 'model'."),
  senderName: z.string().optional().describe("The name of the AI member if role is 'model', for prompt clarity.")
});

const ChatWithAiGroupInputSchema = z.object({
  userId: z.string().describe('The ID of the user initiating the chat.'),
  groupId: z.string().describe('The ID of the AI group to chat with.'),
  message: z.string().describe('The message from the user.'),
  mediaUrl: z
    .string()
    .optional()
    .describe(
      'Optional media URL (image, PDF, doc) as a data URI. Format: \'data:<mimetype>;base64,<encoded_data>\'.'
    ),
   members: z.array(MemberSchema).min(1).describe("Details of the AI models in the group. Must have at least 1 member (though UI enforces 2)."), // Min 1 for schema, UI enforces 2
   userName: z.string().describe("The general name the AI facilitator (overall orchestrator) can call the user."), // Clarified this userName
   history: z.array(GroupHistoryMessageSchema).optional().describe("Previous conversation history for the group chat. For 'model' role, senderId and senderName should be populated."),
});
export type ChatWithAiGroupInput = z.infer<typeof ChatWithAiGroupInputSchema>;

const AiResponseSchema = z.object({
  senderId: z.string().describe('The ID of the AI model member who generated this response.'),
  response: z.string().describe('The response text from this specific AI member.'),
});

const ChatWithAiGroupOutputSchema = z.object({
  responses: z.array(AiResponseSchema).min(0).describe('An array of responses, potentially one from each participating AI member. Can be empty if no member responds.'),
});
export type ChatWithAiGroupOutput = z.infer<typeof ChatWithAiGroupOutputSchema>;

export async function chatWithAiGroup(input: ChatWithAiGroupInput): Promise<ChatWithAiGroupOutput> {
  const inputWithDateStrings = {
      ...input,
      members: input.members.map(member => ({
          ...member,
          createdAt: typeof member.createdAt === 'object' && member.createdAt instanceof Date
              ? member.createdAt.toISOString()
              : String(member.createdAt)
      }))
  };
  try {
    console.log(`${LOG_PREFIX_GROUP_CHAT_FLOW} Wrapper called with input (history length: ${inputWithDateStrings.history?.length || 0})`);
    return await chatWithAiGroupFlow(inputWithDateStrings);
  } catch (flowError: any) {
    console.error(`${LOG_PREFIX_GROUP_CHAT_FLOW} Wrapper - Error executing flow:`, flowError.message, flowError.stack);
    // Return empty responses on flow error to prevent UI crash and provide some feedback
    // This helps if the flow itself throws an unhandled error before reaching the prompt call.
    return { responses: [] };
  }
}

const groupChatPrompt = ai.definePrompt({
  name: 'groupChatPromptMultipleWithHistory', // Renamed for clarity
  input: {
    schema: ChatWithAiGroupInputSchema,
  },
  output: {
    schema: ChatWithAiGroupOutputSchema,
  },
  model: 'googleai/gemini-2.0-flash',
  prompt: `You are facilitating a group chat between a human user (generally called {{userName}} by you, the facilitator) and a group of AI assistants.
Each assistant has a unique personality and a specific name they should use to address the user.

The group members are:
{{#each members}}
- Name: {{this.name}} (ID: {{this.id}})
  - Personality: {{this.personality}}
  - How this AI calls the user: {{this.userName}}
{{/each}}

{{#if history}}
Conversation History:
{{#each history}}
  {{#if this.senderName}}
    {{this.senderName}} (AI): {{this.text}}
  {{else}}
    {{! Asumsi jika tidak ada senderName, itu adalah user }}
    {{../userName}}: {{this.text}}
  {{/if}}
{{/each}}
---
{{/if}}

User's current message: {{{message}}}
{{#if mediaUrl}}
The user also provided this media: {{media url=mediaUrl}}
{{/if}}

Instructions:
1. Analyze the user's current message, any provided media, and the conversation history.
2. Consider the personalities of *each* group member.
3. For *each* member who would naturally respond based on the conversation and their personality, generate a relevant response *from their perspective*.
4. CRITICAL: When an AI member responds, they MUST address the user as specified in THEIR OWN "How this AI calls the user" attribute listed above (e.g., if AI 'Athena' is supposed to call the user 'Yang mulia', her response must reflect this. Do NOT use the general user name '{{userName}}' in AI responses to the user).
5. LANGUAGE: Each AI member's response MUST be in the same language as the user's current message. If the user's message language is ambiguous, use the predominant language from the conversation history.
6. It's okay if not all members respond, only generate responses for those who should. The output array can be empty if no one responds.
7. Format the output as a JSON object containing a single key "responses", which is an array. Each element in the array must be an object with "senderId" (the ID of the responding AI) and "response" (the text of their response).

Example JSON Output (if Athena and HelperBot respond):
{
  "responses": [
    { "senderId": "athena-id", "response": "Yes, Yang mulia, I understand." },
    { "senderId": "helperbot-id", "response": "I can help with that, Captain!" }
  ]
}
If no one should respond, output:
{
  "responses": []
}
`,
  output: { format: 'json' },
});

const chatWithAiGroupFlow = ai.defineFlow<
  typeof ChatWithAiGroupInputSchema,
  typeof ChatWithAiGroupOutputSchema
>(
  {
    name: 'chatWithAiGroupFlowMultipleWithHistory', // Renamed for clarity
    inputSchema: ChatWithAiGroupInputSchema,
    outputSchema: ChatWithAiGroupOutputSchema,
  },
  async input => {
    console.log(`${LOG_PREFIX_GROUP_CHAT_FLOW} Request for group ${input.groupId} from user ${input.userId}. History length: ${input.history?.length || 0}. Message: "${input.message.substring(0,50)}..."`);
    // Reduced logging verbosity for member details in the main log.
    console.log(`${LOG_PREFIX_GROUP_CHAT_FLOW} Calling prompt with members: ${input.members.map(m => m.name).join(', ')} and media: ${input.mediaUrl ? 'Present' : 'None'}.`);

    let promptOutput;
    try {
        const { output } = await groupChatPrompt(input);
        promptOutput = output;
    } catch (promptError: any) {
        console.error(`${LOG_PREFIX_GROUP_CHAT_FLOW} Error calling groupChatPrompt:`, promptError.message, promptError.stack);
        // Return empty responses on prompt error to prevent UI crash and provide some feedback
        return { responses: [] };
    }


    if (!promptOutput || !Array.isArray(promptOutput.responses)) {
        console.error(`${LOG_PREFIX_GROUP_CHAT_FLOW} AI failed to generate a valid response array or output was null. Output:`, promptOutput);
        return { responses: [] };
    }

    const validMemberIds = new Set(input.members.map(m => m.id));
    const validatedResponses = promptOutput.responses.filter(r => {
        if (!r || typeof r.senderId !== 'string' || !validMemberIds.has(r.senderId)) {
            console.warn(`${LOG_PREFIX_GROUP_CHAT_FLOW} AI response included invalid or missing sender ID: ${r?.senderId}. Filtering out.`);
            return false;
        }
        if (typeof r.response !== 'string' || r.response.trim() === "") {
            console.warn(`${LOG_PREFIX_GROUP_CHAT_FLOW} AI response from ${r.senderId} was empty or not a string. Filtering out.`);
            return false;
        }
        return true;
    });


    if (validatedResponses.length !== promptOutput.responses.length) {
         console.warn(`${LOG_PREFIX_GROUP_CHAT_FLOW} Some responses were filtered due to invalid sender ID or empty content. Original: ${promptOutput.responses.length}, Valid: ${validatedResponses.length}`);
    }
    
    if (validatedResponses.length === 0 && promptOutput.responses.length > 0) {
         console.warn(`${LOG_PREFIX_GROUP_CHAT_FLOW} All AI responses had invalid sender IDs or empty content. Returning empty response array.`);
    }


    console.log(`${LOG_PREFIX_GROUP_CHAT_FLOW} Generated ${validatedResponses.length} valid responses from members: ${validatedResponses.map(r => r.senderId).join(', ')}`);
    return { responses: validatedResponses };
  }
);


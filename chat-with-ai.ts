
'use server';
/**
 * @fileOverview A flow for chatting with a personalized AI model.
 *
 * - chatWithAi - A function that handles the chat with AI process.
 * - ChatWithAiInput - The input type for the chatWithAi function.
 * - ChatWithAiOutput - The return type for the chatWithAi function.
 */

import { ai } from '@/ai/ai-instance';
import { z } from 'genkit';
import { type GenerateResponse } from 'genkit';
import { type Message } from '@genkit-ai/googleai';
import type { AiModel } from '@/types/rtdb';
import { getModelByIdFromRtdb } from '@/lib/rtdb-utils';


const ChatWithAiInputSchema = z.object({
  userId: z.string().describe('The ID of the user.'),
  aiModelId: z.string().describe('The ID of the AI model to chat with.'),
  message: z.string().describe('The message from the user (or a placeholder for voice command).'),
  mediaUrl: z
    .string()
    .optional()
    .describe(
      'Optional media URL (image/jpeg, image/png, image/webp, image/gif, application/pdf, audio/webm) as a data URI. Format: \'data:<mimetype>;base64,<encoded_data>\'.'
    ),
  aiName: z.string().describe('The name of the AI model (from client).'),
  userName: z.string().describe('What the AI should call the user (from client).'),
  aiPersonality: z.string().describe('The personality of the AI model (from client).'),
  aiAvatarUrl: z.string().describe("The AI's avatar image as a full data URI (from client)."),
  history: z.array(z.object({
      role: z.enum(['user', 'model', 'system']),
      content: z.array(z.object({
          text: z.string().optional(),
          media: z.object({
             url: z.string(),
             contentType: z.string().optional(),
          }).optional(),
      })),
  })).optional().describe('Previous conversation history.'),
  currentDate: z.string().describe('The current date string, e.g., "May 10, 2024".'),
  isGuestSession: z.boolean().optional().default(false).describe('Indicates if this is a guest session. Defaults to false.'),
});
export type ChatWithAiInput = z.infer<typeof ChatWithAiInputSchema>;

const ChatWithAiOutputSchema = z.object({
  response: z.string().describe('The AI model\'s response to the user message.'),
});
export type ChatWithAiOutput = z.infer<typeof ChatWithAiOutputSchema>;

export async function chatWithAi(input: ChatWithAiInput): Promise<ChatWithAiOutput> {
  console.log(`[ChatFlow] Received input for AI Model ID ${input.aiModelId} from User ID ${input.userId}. Guest Session: ${input.isGuestSession}`);

  let authoritativeAiName: string;
  let authoritativeUserName: string;
  let authoritativeAiPersonality: string;
  // let authoritativeAiAvatarUrl: string; // Not directly used in prompt construction, primarily for logging

  if (input.isGuestSession) {
    console.log(`[ChatFlow] Guest session. Using details from input for AI Model ID ${input.aiModelId}.`);
    authoritativeAiName = input.aiName;
    authoritativeUserName = input.userName;
    authoritativeAiPersonality = input.aiPersonality;
    // authoritativeAiAvatarUrl = input.aiAvatarUrl;

    if (!authoritativeAiName || !authoritativeUserName || !authoritativeAiPersonality) {
        console.error(`[ChatFlow] CRITICAL: Guest session for model ${input.aiModelId} but essential persona details (name, userName, personality) are missing or empty in the input. Name: '${authoritativeAiName}', UserName: '${authoritativeUserName}', Personality: '${authoritativeAiPersonality}'`);
        
        return { response: "Oops! Some essential details for this guest AI are missing. Please try recreating it or contact support if this persists." };
    }
    console.log(`[ChatFlow] Guest Persona - Name: ${authoritativeAiName}, User to call: ${authoritativeUserName}, Personality: ${authoritativeAiPersonality.substring(0,50)}...`);
  } else {
    
    const aiModelDetails = await getModelByIdFromRtdb(input.userId, input.aiModelId);
    if (!aiModelDetails) {
      console.error(`[ChatFlow] CRITICAL: AI Model with ID ${input.aiModelId} not found in RTDB for LOGGED-IN user ${input.userId}.`);
      
      return { response: `AI Model details could not be retrieved for user ${input.userId}, model ${input.aiModelId}. This AI companion might no longer exist or there's a data issue.`};
    }
    console.log(`[ChatFlow] Fetched Authoritative AI Model Details from RTDB for ID ${input.aiModelId}: Name: ${aiModelDetails.name}`);
    authoritativeAiName = aiModelDetails.name;
    authoritativeUserName = aiModelDetails.userName;
    authoritativeAiPersonality = aiModelDetails.personality;
    // authoritativeAiAvatarUrl = aiModelDetails.avatarUrl;
  }

  const systemInstructions = `IMPORTANT SYSTEM INSTRUCTIONS:
You are an AI assistant.
Your designated name is "${authoritativeAiName}". You MUST refer to yourself as "${authoritativeAiName}" when appropriate.
You are chatting with a human user. You MUST address this user as "${authoritativeUserName}". This is a strict requirement for every interaction with them.
Your personality is: "${authoritativeAiPersonality}". You MUST consistently embody this personality in all your responses.
The current date is ${input.currentDate}.
You MUST respond in the same language the user is currently using. Analyze the user's most recent message to determine this language. If the user's message is very short or uses mixed languages, refer to the conversation history to determine the predominant language used by the user and respond in that language.
---
Based on these core instructions, your name ("${authoritativeAiName}"), your personality ("${authoritativeAiPersonality}"), how you address the user ("${authoritativeUserName}"), and the language of interaction,
engage in conversation. Analyze the provided chat history and the user's latest message. Do not break character.
---
`;
  console.log(`[ChatFlow] Constructed System Instructions (first 300 chars): ${systemInstructions.substring(0, 300)}...`);

  let promptText = systemInstructions;
  if (input.history && input.history.length > 0) {
    promptText += "Conversation History:\n";
    input.history.forEach(h => {
      const senderPrefix = h.role === 'user' ? `${authoritativeUserName}: ` : `${authoritativeAiName}: `;
      let messageContent = "";
      h.content.forEach(c_part => { if (c_part.text) messageContent += c_part.text; });
      if (messageContent.trim()) promptText += `${senderPrefix}${messageContent}\n`;
    });
    promptText += "---\n";
  } else {
    promptText += "No previous conversation history.\n---\n";
  }

  promptText += `Current message from ${authoritativeUserName}:\n`;
  if (input.message && input.message.trim() !== "" && !(input.message === "[User sent a voice command]" && !input.mediaUrl)) {
    promptText += `Text: "${input.message}"\n`;
  }

  const mediaParts: { media: { url: string, contentType: string }}[] = [];
  if (input.mediaUrl) {
    let mediaType = 'application/octet-stream'; // Default MIME type
    try { const match = input.mediaUrl.match(/^data:(.+?);base64,/); if (match && match[1]) mediaType = match[1]; } catch (e) { console.warn(`[ChatFlow] Error extracting MIME type from mediaUrl, using default: ${mediaType}`, e); }
    mediaParts.push({ media: { url: input.mediaUrl, contentType: mediaType } });
    promptText += `Media: [Media content is provided separately for analysis]\n`;
    if (input.message === "[User sent a voice command]" && mediaType.startsWith('audio/')) promptText += "(This media is a voice command. Transcribe it and respond according to your personality and the transcription.)\n";
    else if (!input.message || input.message.trim() === "") promptText += "(Analyze the provided media content and respond.)\n";
  }

  promptText += `\n${authoritativeAiName}'s Response (embodying personality, addressing user as ${authoritativeUserName}, and using the same language as the user):`;
  console.log(`[ChatFlow] Final Text Prompt (first 500 chars): ${promptText.substring(0, 500)}... Media Parts Count: ${mediaParts.length}`);

  if (mediaParts.length === 0 && (!input.message || input.message.trim() === "")) {
      console.error("[ChatFlow] Current user input is empty (no text or media).");
      return { response: "Please provide a message or media to chat." }; 
  }

  let generateResult: GenerateResponse<string>;
  try {
      const modelInput: any[] = [{ text: promptText }];
      if (mediaParts.length > 0) modelInput.push(...mediaParts);
      console.log(`[ChatFlow] Calling ai.generate with prompt parts count: ${modelInput.length}`);
      generateResult = await ai.generate({
          model: 'googleai/gemini-2.0-flash',
          prompt: modelInput,
          config: { maxOutputTokens: 8192, temperature: 0.7 },
          output: { format: 'text' }
      });
  } catch (error: any) {
      console.error("[ChatFlow] AI Generation Error Object:", typeof error === 'object' && error !== null ? JSON.stringify(error, Object.getOwnPropertyNames(error)) : String(error));
      let errorMessageText = "Sorry, I encountered an error processing your request. Please try again later.";
      
      if (error.message?.includes("input token count is") && error.message?.includes("but model only supports up to")) errorMessageText = "The document or history is too large. Try a smaller file or new chat.";
      else if (error.message?.toLowerCase().includes("deadline exceeded")) errorMessageText = "Request to AI timed out. Try again.";
      else if (error.message?.toLowerCase().includes("api key not valid") || error.message?.toLowerCase().includes("permission_denied")) errorMessageText = "AI service configuration issue. Contact support.";
      else if (error.message?.toLowerCase().includes("unable to submit request because it has a mimetype parameter") || error.message?.toLowerCase().includes("invalid content type")) errorMessageText = "Unsupported file type for AI analysis. Try JPEG, PNG, PDF, WebM audio.";
      else if (error.message?.toLowerCase().includes("fetch") || error.message?.toLowerCase().includes("network error")) errorMessageText = "Error reaching AI. Check connection.";
      
      
      return { response: errorMessageText };
  }

  const aiResponseText = generateResult.text;
  if (typeof aiResponseText !== 'string' || aiResponseText.trim() === "") {
    console.error("[ChatFlow] AI failed to generate a response text or returned an empty string. Output:", generateResult.output);
    return { response: "I'm sorry, I couldn't come up with a response right now." }; 
  }
  console.log(`[ChatFlow] AI Response for ${authoritativeAiName} (ID: ${input.aiModelId}): "${aiResponseText.substring(0, 100)}..."`);
  return { response: aiResponseText };
}


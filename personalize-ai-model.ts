
'use server';

/**
 * @fileOverview A flow to personalize an AI model with a name, avatar, and personality.
 * This flow generates a description and creates the model object in Firebase Realtime Database.
 *
 * - personalizeAiModel - A function that handles the AI model personalization process.
 * - PersonalizeAiModelInput - The input type for the personalizeAiModel function.
 * - PersonalizeAiModelOutput - The return type for the personalizeAiModel function.
 */

import {ai} from '@/ai/ai-instance';
import {z} from 'genkit';
import { type GenerateResponse } from 'genkit';
// Import RTDB utils and AiModel type
import { saveModelToRtdb, getModelByIdFromRtdb } from '@/lib/rtdb-utils';
import { type AiModel } from '@/types/rtdb'; // Updated type import


const PersonalizeAiModelInputSchema = z.object({
  userId: z.string().describe("The ID of the user creating the model."),
  aiAvatar: z
    .string()
    .describe(
      "A URL or data URI representing the AI's avatar image. If a data URI, it must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
  aiName: z.string().describe('The name of the AI model.'),
  userName: z.string().describe('What the AI should call the user.'),
  aiPersonality: z
    .string()
    .describe('A description of the AI model personality.'),
});

export type PersonalizeAiModelInput = z.infer<typeof PersonalizeAiModelInputSchema>;

// Output now returns the complete AiModel object
const PersonalizeAiModelOutputSchema = z.custom<AiModel>();
export type PersonalizeAiModelOutput = AiModel;

export async function personalizeAiModel(
  input: PersonalizeAiModelInput
): Promise<PersonalizeAiModelOutput> {
  return personalizeAiModelFlow(input);
}

const generateDescriptionPrompt = ai.definePrompt({
  name: 'generateAiModelDescriptionPrompt',
  input: {
    schema: z.object({
      aiAvatar: z
        .string()
        .describe(
          "A URL or data URI representing the AI's avatar image. If a data URI, it must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
        ),
      aiName: z.string().describe('The name of the AI model.'),
      userName: z.string().describe('What the AI should call the user.'),
      aiPersonality: z
        .string()
        .describe('A description of the AI model personality.'),
    }),
  },
  output: {
     schema: z.string().nullable().optional().describe('A concise description of the AI model based on the provided attributes.')
  },
  model: 'googleai/gemini-2.0-flash',
  prompt: `Generate a concise, engaging description (1-2 sentences) for an AI model based on the following user-provided information:

AI Avatar: {{media url=aiAvatar}}
AI Name: {{aiName}}
User Name (what AI calls user): {{userName}}
AI Personality: {{aiPersonality}}

Focus on capturing the essence of the AI's name and personality.
`,
});


const personalizeAiModelFlow = ai.defineFlow<
  typeof PersonalizeAiModelInputSchema,
  typeof PersonalizeAiModelOutputSchema
>(
  {
    name: 'personalizeAiModelFlow',
    inputSchema: PersonalizeAiModelInputSchema,
    outputSchema: PersonalizeAiModelOutputSchema,
  },
  async (input: PersonalizeAiModelInput): Promise<AiModel> => {
    let aiModelDescription: string | null | undefined;

    try {
      console.log("[PersonalizeFlow] Generating description for AI Name:", input.aiName, "User Name:", input.userName, "Personality:", input.aiPersonality);
      const generateResponse: GenerateResponse<string | null | undefined> = await generateDescriptionPrompt({
          aiAvatar: input.aiAvatar,
          aiName: input.aiName,
          userName: input.userName,
          aiPersonality: input.aiPersonality,
      });

      aiModelDescription = generateResponse.output;
      console.log("[PersonalizeFlow] Generated description:", aiModelDescription);

      if (typeof aiModelDescription !== 'string' || aiModelDescription.trim() === '') {
            console.warn("[PersonalizeFlow] LLM did not return a valid description string. Using fallback.");
            aiModelDescription = `A personalized AI named ${input.aiName}.`;
      }

    } catch (error: any) {
        console.error("[PersonalizeFlow] Error generating AI model description:", error);
        aiModelDescription = `A personalized AI named ${input.aiName}.`; // Fallback description
        console.warn("[PersonalizeFlow] Using fallback description due to error during generation.");
    }

    // 2. Prepare model data for saving to RTDB
    const modelDataToSave: Omit<AiModel, 'id' | 'userId' | 'createdAt'> = {
        name: input.aiName, // This is AI's name
        avatarUrl: input.aiAvatar, // This is the data URI for avatar
        userName: input.userName, // This is what AI calls the user
        personality: input.aiPersonality,
        description: aiModelDescription,
    };
    
    console.log("[PersonalizeFlow] Saving model to RTDB for user:", input.userId, "with data:", JSON.stringify(modelDataToSave));
    const newModelId = await saveModelToRtdb(input.userId, modelDataToSave);
    console.log("[PersonalizeFlow] Model saved to RTDB with ID:", newModelId);

    // 3. Fetch the newly created model from RTDB to get the complete object (including server-generated createdAt and the ID)
    const newModel = await getModelByIdFromRtdb(input.userId, newModelId);
    if (!newModel) {
        console.error(`[PersonalizeFlow] Critical error: Model ${newModelId} not found in RTDB after saving for user ${input.userId}.`);
        // This case should be highly unlikely if saveModelToRtdb was successful and newModelId is valid.
        // Construct a fallback if strictly necessary, but this indicates a deeper issue.
        throw new Error(`Failed to retrieve model ${newModelId} after saving. Data integrity issue.`);
    }
    console.log("[PersonalizeFlow] Model object retrieved from RTDB, returning to client:", newModel.id, "Data:", JSON.stringify(newModel));

    return newModel;
  }
);

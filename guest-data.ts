
// src/lib/guest-data.ts
import type { AiModel } from '@/types/rtdb';
// import { saveModelToRtdb } from './rtdb-utils'; // For transferring data - Temporarily commented out

const GUEST_MODELS_KEY = 'litzeeGuestModels';
const GUEST_CHAT_COUNTS_KEY = 'litzeeGuestChatCounts';

export interface GuestAiModel extends Omit<AiModel, 'userId' | 'createdAt' | 'id'> {
  id: string; // Temporary client-side ID
  createdAt?: string | number; // Optional, can be set on transfer
}

// --- Guest Model Management ---
export function getGuestModels(): GuestAiModel[] {
  if (typeof window === 'undefined') return [];
  const storedModels = localStorage.getItem(GUEST_MODELS_KEY);
  return storedModels ? JSON.parse(storedModels) : [];
}

export function saveGuestModels(models: GuestAiModel[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(GUEST_MODELS_KEY, JSON.stringify(models));
}

export function addGuestModel(newModelData: Omit<GuestAiModel, 'id'>): GuestAiModel {
  const models = getGuestModels();
  const newModel: GuestAiModel = {
    ...newModelData,
    id: `guest-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  models.push(newModel);
  saveGuestModels(models);
  return newModel;
}

export function updateGuestModel(updatedModel: GuestAiModel): void {
  const models = getGuestModels();
  const modelIndex = models.findIndex(m => m.id === updatedModel.id);
  if (modelIndex !== -1) {
    models[modelIndex] = updatedModel;
    saveGuestModels(models);
  }
}

export function deleteGuestModel(modelId: string): void {
  let models = getGuestModels();
  models = models.filter(m => m.id !== modelId);
  saveGuestModels(models);
  // Also clear chat count for this model
  const chatCounts = getGuestChatCounts();
  delete chatCounts[modelId];
  saveGuestChatCounts(chatCounts);
}

// --- Guest Chat Count Management ---
export function getGuestChatCounts(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  const storedCounts = localStorage.getItem(GUEST_CHAT_COUNTS_KEY);
  return storedCounts ? JSON.parse(storedCounts) : {};
}

export function saveGuestChatCounts(counts: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(GUEST_CHAT_COUNTS_KEY, JSON.stringify(counts));
}

export function getChatCount(modelId: string): number {
  const counts = getGuestChatCounts();
  return counts[modelId] || 0;
}

export function incrementChatCount(modelId: string): number {
  const counts = getGuestChatCounts();
  counts[modelId] = (counts[modelId] || 0) + 1;
  saveGuestChatCounts(counts);
  return counts[modelId];
}

export function resetChatCount(modelId: string): void {
  const counts = getGuestChatCounts();
  delete counts[modelId];
  saveGuestChatCounts(counts);
}

// --- Data Transfer on Login/Register ---
// Temporarily commented out as saveModelToRtdb imports firebase-admin
// This logic needs to be moved to a backend API route
/*
export async function transferGuestDataToUser(userId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const guestModels = getGuestModels();
  if (guestModels.length === 0) return;

  console.log(`[GuestData] Transferring ${guestModels.length} guest models to user ${userId}`);
  try {
    for (const guestModel of guestModels) {
      const { id, createdAt, ...modelDataForRtdb } = guestModel;
      // `saveModelToRtdb` will generate a new ID and server timestamp
      await saveModelToRtdb(userId, modelDataForRtdb);
    }
    console.log(`[GuestData] Successfully transferred guest models to RTDB for user ${userId}.`);
    // Clear guest data after successful transfer
    localStorage.removeItem(GUEST_MODELS_KEY);
    localStorage.removeItem(GUEST_CHAT_COUNTS_KEY);
  } catch (error) {
    console.error(`[GuestData] Error transferring guest models to user ${userId}:`, error);
    // Decide on error handling: maybe leave data for manual retry or notify user.
    // For now, we don't clear if transfer fails to allow potential retry.
  }
}
*/

export function clearGuestData(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(GUEST_MODELS_KEY);
    localStorage.removeItem(GUEST_CHAT_COUNTS_KEY);
    console.log("[GuestData] All guest data cleared from localStorage.");
}

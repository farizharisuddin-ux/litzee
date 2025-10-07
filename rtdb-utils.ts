
// src/lib/rtdb-utils.ts
import admin from 'firebase-admin';
import { adminDb } from './db'; // Imports the initialized adminDb instance
import type { User, AiModel, AiGroup, Campaign, Promo, ChatMessageRTDB, ChatTopicMeta } from '@/types/rtdb';

const LOG_PREFIX_RTDB_UTILS = "[RTDB Utils]";

/**
 * Throws an error if the adminDb instance from db.ts is not initialized.
 * This should be called at the beginning of any function that uses adminDb.
 */
function ensureAdminDbInitialized() {
    if (!adminDb) {
        const errorMessage = `${LOG_PREFIX_RTDB_UTILS} CRITICAL: Firebase Admin SDK (Realtime Database) instance (adminDb from src/lib/db.ts) is UNDEFINED. Semua operasi RTDB akan gagal. Periksa log dari [FirebaseAdmin:MyCoreAppInstance] (di file db.ts) untuk detail mengapa inisialisasi database mungkin gagal (misalnya, URL database salah, kredensial salah, atau masalah jaringan).`;
        console.error(errorMessage);
        throw new Error(errorMessage);
    }
}

// Helper function to convert RTDB snapshot to an array of objects
// Ensures that 'id' is part of the returned objects, taken from snapshot key.
function snapshotToArray<T>(snapshot: admin.database.DataSnapshot): (T & { id: string })[] {
    const items: (T & { id: string })[] = [];
    snapshot.forEach((childSnapshot) => {
        items.push({ id: childSnapshot.key!, ...childSnapshot.val() } as T & { id: string });
        return false; // continue iterating
    });
    return items;
}

// --- User Functions ---
export async function saveUserToRtdb(userId: string, userData: Partial<Omit<User, 'id'>>): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Saving user ${userId}. Data:`, userData);
    try {
        const userRef = adminDb.ref(`users/${userId}`);
        const dataToSave: any = { ...userData };

        if (dataToSave.createdAt === undefined || typeof dataToSave.createdAt === 'object') {
            const existingUserSnapshot = await userRef.once('value');
            if (existingUserSnapshot.exists() && existingUserSnapshot.val().createdAt) {
                if (userData.createdAt === undefined) { 
                    dataToSave.createdAt = existingUserSnapshot.val().createdAt;
                }
            } else {
                dataToSave.createdAt = admin.database.ServerValue.TIMESTAMP;
            }
        }
        
        await userRef.update(dataToSave); 
        console.log(`${LOG_PREFIX_RTDB_UTILS} User ${userId} data saved/updated.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error saving user ${userId}:`, error);
        throw new Error(`Failed to save user to RTDB: ${error.message}`);
    }
}

export async function getUserFromRtdb(userId: string): Promise<User | null> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching user ${userId}.`);
    try {
        const snapshot = await adminDb.ref(`users/${userId}`).once('value');
        if (snapshot.exists()) {
            const userData = snapshot.val();
            if (userData.createdAt && typeof userData.createdAt === 'number') {
                userData.createdAt = new Date(userData.createdAt).toISOString();
            }
            if (userData.birthdate && typeof userData.birthdate !== 'string') {
                 try { userData.birthdate = new Date(userData.birthdate).toISOString().split('T')[0]; }
                 catch (e) { console.warn("Could not parse user.birthdate from DB:", userData.birthdate); userData.birthdate = String(userData.birthdate); }
            }
            console.log(`${LOG_PREFIX_RTDB_UTILS} User ${userId} found.`);
            return { id: userId, ...userData } as User;
        }
        console.log(`${LOG_PREFIX_RTDB_UTILS} User ${userId} not found.`);
        return null;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching user ${userId}:`, error);
        throw new Error(`Failed to fetch user from RTDB: ${error.message}`);
    }
}

export async function getAllUsersFromRtdb(): Promise<User[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching all users.`);
    try {
        const usersRef = adminDb.ref('users').orderByChild('createdAt'); 
        const snapshot = await usersRef.once('value');
        if (!snapshot.exists()) {
            console.log(`${LOG_PREFIX_RTDB_UTILS} No users found.`);
            return [];
        }
        const users = snapshotToArray<Omit<User, 'id'>>(snapshot).map(u => ({
            ...u,
            createdAt: u.createdAt ? (typeof u.createdAt === 'number' ? new Date(u.createdAt).toISOString() : String(u.createdAt)) : new Date(0).toISOString(),
            birthdate: u.birthdate ? (typeof u.birthdate !== 'string' ? new Date(u.birthdate).toISOString().split('T')[0] : String(u.birthdate)) : 'N/A',
        }));
        return users.sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching all users:`, error);
        throw new Error(`Failed to fetch all users from RTDB: ${error.message}`);
    }
}

// --- AI Model Functions ---
export async function saveModelToRtdb(userId: string, modelData: Omit<AiModel, 'id' | 'userId' | 'createdAt'>): Promise<string> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Saving model for user ${userId}. Name: ${modelData.name}`);
    if (!userId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Attempted to save model with no userId.`);
        throw new Error("User ID is required to save an AI model.");
    }
    try {
        const userModelsRef = adminDb.ref(`aiModels/${userId}`);
        const newModelRef = userModelsRef.push(); 
        const newModelId = newModelRef.key!;

        await newModelRef.set({
            ...modelData,
            userId: userId, 
            createdAt: admin.database.ServerValue.TIMESTAMP,
        });
        console.log(`${LOG_PREFIX_RTDB_UTILS} Model ${newModelId} saved for user ${userId}.`);
        return newModelId;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error saving model for user ${userId}:`, error);
        throw new Error(`Failed to save AI model to RTDB: ${error.message}`);
    }
}

export async function updateModelInRtdb(userId: string, modelId: string, modelData: Partial<Omit<AiModel, 'id' | 'userId'>>): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Updating model ${modelId} for user ${userId}. Data:`, modelData);
    if (!userId || !modelId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} User ID and Model ID are required for model update.`);
        throw new Error("User ID and Model ID are required for model update.");
    }
    try {
        const modelPath = `aiModels/${userId}/${modelId}`;
        const modelRef = adminDb.ref(modelPath);

        const existingModelSnapshot = await modelRef.once('value');
        if (!existingModelSnapshot.exists()) {
            throw new Error(`Model with ID ${modelId} not found for user ${userId}.`);
        }
        
        const dataToUpdate: any = { ...modelData };
        // Preserve createdAt if not explicitly being updated
        if (dataToUpdate.createdAt === undefined && existingModelSnapshot.val().createdAt) {
            dataToUpdate.createdAt = existingModelSnapshot.val().createdAt;
        }

        await modelRef.update(dataToUpdate); // Use update to only change specified fields
        console.log(`${LOG_PREFIX_RTDB_UTILS} Model ${modelId} updated for user ${userId}.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error updating model ${modelId} for user ${userId}:`, error);
        throw new Error(`Failed to update AI model in RTDB: ${error.message}`);
    }
}


export async function getModelsForUserFromRtdb(userId: string): Promise<AiModel[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching models for user ${userId}.`);
    if (!userId) return [];
    try {
        const userModelsRef = adminDb.ref(`aiModels/${userId}`).orderByChild('createdAt');
        const snapshot = await userModelsRef.once('value');
        if (!snapshot.exists()) {
            console.log(`${LOG_PREFIX_RTDB_UTILS} No models found for user ${userId}.`);
            return [];
        }
        const models = snapshotToArray<Omit<AiModel, 'id'>>(snapshot).map(m => ({
            ...m,
            createdAt: m.createdAt ? (typeof m.createdAt === 'number' ? new Date(m.createdAt).toISOString() : String(m.createdAt)) : new Date(0).toISOString(),
        }));
        return models.sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching models for user ${userId}:`, error);
        throw new Error(`Failed to fetch AI models for user from RTDB: ${error.message}`);
    }
}

export async function getModelByIdFromRtdb(userId: string, modelId: string): Promise<AiModel | null> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching model by ID ${modelId} for user ${userId}.`);
    if (!userId || !modelId) {
        console.warn(`${LOG_PREFIX_RTDB_UTILS} User ID and Model ID are required to fetch model details.`);
        return null;
    }
    try {
        const modelPath = `aiModels/${userId}/${modelId}`;
        const snapshot = await adminDb.ref(modelPath).once('value');

        if (snapshot.exists()) {
            const modelData = snapshot.val();
            console.log(`${LOG_PREFIX_RTDB_UTILS} Found model ${modelId} for user ${userId}.`);
            return {
                id: modelId,
                userId: userId,
                ...modelData,
                createdAt: modelData.createdAt ? (typeof modelData.createdAt === 'number' ? new Date(modelData.createdAt).toISOString() : String(modelData.createdAt)) : new Date(0).toISOString(),
            };
        }
        console.log(`${LOG_PREFIX_RTDB_UTILS} Model ${modelId} not found for user ${userId} at path ${modelPath}.`);
        return null;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching model by ID ${modelId} for user ${userId}:`, error);
        throw new Error(`Failed to fetch model by ID from RTDB: ${error.message}`);
    }
}


export async function deleteModelFromRtdb(userId: string, modelId: string): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Deleting model ${modelId} for user ${userId}.`);
    if (!userId || !modelId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} User ID and Model ID are required for deletion.`);
        throw new Error("User ID and Model ID are required for deletion.");
    }
    try {
        const updates: { [key: string]: any } = {};
        const modelPathKey = `aiModels/${userId}/${modelId}`;
        updates[modelPathKey] = null;

        const topicsRef = adminDb.ref(`chatTopics/${userId}`).orderByChild('modelIdOrGroupId').equalTo(modelId);
        const topicsSnapshot = await topicsRef.once('value');
        topicsSnapshot.forEach(topicSnap => {
            if (topicSnap.val().isGroupChat === false) { 
                const topicPath = `chatTopics/${userId}/${topicSnap.key}`;
                updates[topicPath] = null;
                const messagesPath = `chatMessages/${userId}/${topicSnap.key}`;
                updates[messagesPath] = null;
            }
            return false;
        });
        
        const groupsRef = adminDb.ref(`aiGroups/${userId}`);
        const groupsSnapshot = await groupsRef.once('value');
        groupsSnapshot.forEach(groupSnap => {
            const groupData = groupSnap.val() as AiGroup;
            if (groupData.memberModelIds && groupData.memberModelIds.includes(modelId)) {
                const updatedMemberIds = groupData.memberModelIds.filter(id => id !== modelId);
                const groupMemberPath = `aiGroups/${userId}/${groupSnap.key}/memberModelIds`;
                updates[groupMemberPath] = updatedMemberIds.length > 0 ? updatedMemberIds : null; // Set to null if array becomes empty
            }
            return false;
        });

        await adminDb.ref().update(updates);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Model ${modelId} and its associated data deleted for user ${userId}.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error deleting model ${modelId} for user ${userId}:`, error);
        throw new Error(`Failed to delete AI model from RTDB: ${error.message}`);
    }
}

// --- AI Group Functions ---
export async function saveGroupToRtdb(userId: string, groupData: Omit<AiGroup, 'id' | 'userId' | 'createdAt'>): Promise<string> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Saving group for user ${userId}. Name: ${groupData.name}`);
    if (!userId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Attempted to save group with no userId.`);
        throw new Error("User ID is required to save an AI group.");
    }
    try {
        const userGroupsRef = adminDb.ref(`aiGroups/${userId}`);
        const newGroupRef = userGroupsRef.push();
        const newGroupId = newGroupRef.key!;

        await newGroupRef.set({
            ...groupData,
            userId: userId,
            createdAt: admin.database.ServerValue.TIMESTAMP,
        });
        console.log(`${LOG_PREFIX_RTDB_UTILS} Group ${newGroupId} saved for user ${userId}.`);
        return newGroupId;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error saving group for user ${userId}:`, error);
        throw new Error(`Failed to save AI group to RTDB: ${error.message}`);
    }
}

export async function updateGroupInRtdb(userId: string, groupId: string, groupData: Partial<Omit<AiGroup, 'id' | 'userId' | 'createdAt'>>): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Updating group ${groupId} for user ${userId}. Data:`, groupData);
    if (!userId || !groupId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} User ID and Group ID are required for update.`);
        throw new Error("User ID and Group ID are required for update.");
    }
    try {
        const path = `aiGroups/${userId}/${groupId}`;
        await adminDb.ref(path).update(groupData);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Group ${groupId} for user ${userId} updated.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error updating group ${groupId} for user ${userId}:`, error);
        throw new Error(`Failed to update group in RTDB: ${error.message}`);
    }
}

export async function getGroupsForUserFromRtdb(userId: string): Promise<AiGroup[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching groups for user ${userId}.`);
    if (!userId) return [];
    try {
        const userGroupsRef = adminDb.ref(`aiGroups/${userId}`).orderByChild('createdAt');
        const snapshot = await userGroupsRef.once('value');
        if (!snapshot.exists()) {
            console.log(`${LOG_PREFIX_RTDB_UTILS} No groups found for user ${userId}.`);
            return [];
        }
        const groups = snapshotToArray<Omit<AiGroup, 'id'>>(snapshot).map(g => ({
            ...g,
            createdAt: g.createdAt ? (typeof g.createdAt === 'number' ? new Date(g.createdAt).toISOString() : String(g.createdAt)) : new Date(0).toISOString(),
        }));
        return groups.sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching groups for user ${userId}:`, error);
        throw new Error(`Failed to fetch AI groups for user from RTDB: ${error.message}`);
    }
}

export async function getGroupByIdFromRtdb(userId: string, groupId: string): Promise<AiGroup | null> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching group ${groupId} for user ${userId}.`);
    if (!userId || !groupId) return null;
    try {
        const path = `aiGroups/${userId}/${groupId}`;
        const snapshot = await adminDb.ref(path).once('value');
        if (snapshot.exists()) {
            const data = snapshot.val();
            console.log(`${LOG_PREFIX_RTDB_UTILS} Group ${groupId} for user ${userId} found.`);
            return {
                id: groupId,
                userId: userId,
                ...data,
                createdAt: data.createdAt ? (typeof data.createdAt === 'number' ? new Date(data.createdAt).toISOString() : String(data.createdAt)) : new Date(0).toISOString(),
            };
        }
        console.warn(`${LOG_PREFIX_RTDB_UTILS} Group ${groupId} for user ${userId} not found at path ${path}.`);
        return null;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching group ${groupId} for user ${userId}:`, error);
        throw new Error(`Failed to fetch group from RTDB: ${error.message}`);
    }
}

export async function deleteGroupFromRtdb(userId: string, groupId: string): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Deleting group ${groupId} for user ${userId}.`);
    if (!userId || !groupId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} User ID and Group ID are required for deletion.`);
        throw new Error("User ID and Group ID are required for deletion.");
    }
    try {
        const updates: { [key: string]: null } = {};
        const groupPathKey = `aiGroups/${userId}/${groupId}`;
        updates[groupPathKey] = null;
        
        const topicsRef = adminDb.ref(`chatTopics/${userId}`).orderByChild('modelIdOrGroupId').equalTo(groupId);
        const topicsSnapshot = await topicsRef.once('value');
        topicsSnapshot.forEach(topicSnap => {
            if (topicSnap.val().isGroupChat === true) { 
                const topicPath = `chatTopics/${userId}/${topicSnap.key}`;
                updates[topicPath] = null;
                const messagesPath = `chatMessages/${userId}/${topicSnap.key}`;
                updates[messagesPath] = null;
                console.log(`${LOG_PREFIX_RTDB_UTILS} Marked topic ${topicSnap.key} and its messages for deletion (part of group ${groupId}).`);
            }
            return false;
        });

        await adminDb.ref().update(updates);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Group ${groupId} and its chat history for user ${userId} deleted.`);
    } catch (error:any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error deleting group ${groupId} for user ${userId}:`, error);
        throw new Error(`Failed to delete group from RTDB: ${error.message}`);
    }
}


// --- Campaign Functions ---
export async function saveCampaignToRtdb(campaignData: Omit<Campaign, 'id' | 'createdAt'> & { id?: string }): Promise<string> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Saving campaign. Name: ${campaignData.name}`);
    try {
        const campaignsRef = adminDb.ref('campaigns');
        const campaignId = campaignData.id || campaignsRef.push().key!;
        const dataToSave:any = { ...campaignData }; 
        delete dataToSave.id;

        await campaignsRef.child(campaignId).set({
            ...dataToSave,
            createdAt: admin.database.ServerValue.TIMESTAMP,
        });
        console.log(`${LOG_PREFIX_RTDB_UTILS} Campaign ${campaignId} saved.`);
        return campaignId;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error saving campaign:`, error);
        throw new Error(`Failed to save campaign to RTDB: ${error.message}`);
    }
}

export async function getAllCampaignsFromRtdb(): Promise<Campaign[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching all campaigns.`);
    try {
        const campaignsRef = adminDb.ref('campaigns').orderByChild('createdAt');
        const snapshot = await campaignsRef.once('value');
        if (!snapshot.exists()) {
             console.log(`${LOG_PREFIX_RTDB_UTILS} No campaigns found.`);
             return [];
        }
        const campaigns = snapshotToArray<Omit<Campaign, 'id'>>(snapshot).map(c => ({
            ...c,
            createdAt: c.createdAt ? (typeof c.createdAt === 'number' ? new Date(c.createdAt).toISOString() : String(c.createdAt)) : new Date(0).toISOString(),
        }));
        return campaigns.sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching all campaigns:`, error);
        throw new Error(`Failed to fetch all campaigns from RTDB: ${error.message}`);
    }
}

export async function getCampaignsForUserFromRtdb(userId: string): Promise<Campaign[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching campaigns for user ${userId}.`);
    if (!userId) return [];
    try {
        const campaignsRef = adminDb.ref('campaigns').orderByChild('userId').equalTo(userId);
        const snapshot = await campaignsRef.once('value');
        if (!snapshot.exists()) {
             console.log(`${LOG_PREFIX_RTDB_UTILS} No campaigns found for user ${userId}.`);
             return [];
        }
        const campaigns = snapshotToArray<Omit<Campaign, 'id'>>(snapshot).map(c => ({
            ...c,
            createdAt: c.createdAt ? (typeof c.createdAt === 'number' ? new Date(c.createdAt).toISOString() : String(c.createdAt)) : new Date(0).toISOString(),
        }));
        return campaigns.sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching campaigns for user ${userId}:`, error);
        throw new Error(`Failed to fetch campaigns for user from RTDB: ${error.message}`);
    }
}

export async function updateCampaignStatusInRtdb(campaignId: string, status: Campaign['status']): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Updating campaign ${campaignId} status to ${status}.`);
    try {
        const path = `campaigns/${campaignId}/status`;
        await adminDb.ref(path).set(status);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Campaign ${campaignId} status updated to ${status}.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error updating campaign ${campaignId} status to ${status}:`, error);
        throw new Error(`Failed to update campaign status in RTDB: ${error.message}`);
    }
}

export async function deleteCampaignFromRtdb(campaignId: string): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Deleting campaign ${campaignId}.`);
    try {
        const path = `campaigns/${campaignId}`;
        await adminDb.ref(path).remove();
        console.log(`${LOG_PREFIX_RTDB_UTILS} Campaign ${campaignId} deleted.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error deleting campaign ${campaignId}:`, error);
        throw new Error(`Failed to delete campaign from RTDB: ${error.message}`);
    }
}

// --- Promo Functions ---
export async function savePromoToRtdb(promoData: Omit<Promo, 'createdAt'>): Promise<void> { 
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Saving promo ${promoData.promoCode}.`);
    try {
        const path = `promos/${promoData.promoCode}`;
        await adminDb.ref(path).set({
            ...promoData,
            createdAt: admin.database.ServerValue.TIMESTAMP,
        });
        console.log(`${LOG_PREFIX_RTDB_UTILS} Promo ${promoData.promoCode} saved.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error saving promo ${promoData.promoCode}:`, error);
        throw new Error(`Failed to save promo to RTDB: ${error.message}`);
    }
}

export async function getAllPromosFromRtdb(): Promise<Promo[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching all promos.`);
    try {
        const promosRef = adminDb.ref('promos').orderByChild('createdAt');
        const snapshot = await promosRef.once('value');
        if (!snapshot.exists()) {
             console.log(`${LOG_PREFIX_RTDB_UTILS} No promos found.`);
            return [];
        }
        const promos: Promo[] = [];
        snapshot.forEach(childSnapshot => {
            promos.push({
                promoCode: childSnapshot.key!,
                ...childSnapshot.val(),
                createdAt: childSnapshot.val().createdAt ? (typeof childSnapshot.val().createdAt === 'number' ? new Date(childSnapshot.val().createdAt).toISOString() : String(childSnapshot.val().createdAt)) : new Date(0).toISOString(),
            } as Promo);
            return false;
        });
        return promos.sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching all promos:`, error);
        throw new Error(`Failed to fetch all promos from RTDB: ${error.message}`);
    }
}

export async function updatePromoStatusInRtdb(promoCode: string, isActive: boolean): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Updating promo ${promoCode} status to ${isActive}.`);
    try {
        const path = `promos/${promoCode}/isActive`;
        await adminDb.ref(path).set(isActive);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Promo ${promoCode} status set to ${isActive}.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error updating promo ${promoCode} status:`, error);
        throw new Error(`Failed to update promo status in RTDB: ${error.message}`);
    }
}

export async function incrementPromoUsageInRtdb(promoCode: string): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Incrementing usage for promo ${promoCode}.`);
    try {
        const path = `promos/${promoCode}/usageCount`;
        const promoRef = adminDb.ref(path);
        await promoRef.transaction((currentUsage) => {
            return (currentUsage || 0) + 1;
        });
        console.log(`${LOG_PREFIX_RTDB_UTILS} Incremented usage for promo ${promoCode}.`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error incrementing usage for promo ${promoCode}:`, error);
        throw new Error(`Failed to increment promo usage in RTDB: ${error.message}`);
    }
}

// --- Chat Topic and Message Functions ---
export async function saveChatTopicMeta(userId: string, topicMetaData: Omit<ChatTopicMeta, 'id' | 'userId' | 'createdAt' | 'lastUpdated'>): Promise<string> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Saving chat topic meta for user ${userId}. Title hint: ${topicMetaData.title}`);
    if (!userId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Attempted to save chat topic meta with no userId.`);
        throw new Error("User ID is required to save chat topic metadata.");
    }
    try {
        const userTopicsRef = adminDb.ref(`chatTopics/${userId}`);
        const newTopicRef = userTopicsRef.push();
        const newTopicId = newTopicRef.key!;

        const dataToSave: Partial<ChatTopicMeta> = {
            ...topicMetaData,
            createdAt: admin.database.ServerValue.TIMESTAMP as any,
            lastUpdated: admin.database.ServerValue.TIMESTAMP as any,
            messageCount: 0, 
        };
        await newTopicRef.set(dataToSave);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Saved chat topic meta ${newTopicId} for user ${userId}`);
        return newTopicId;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error saving chat topic meta for user ${userId}:`, error);
        throw new Error(`Failed to save chat topic metadata: ${error.message}`);
    }
}

export async function addMessageToTopic(userId: string, topicId: string, messageData: Omit<ChatMessageRTDB, 'id' | 'timestamp'>): Promise<string> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Adding message to topic ${topicId} for user ${userId}. Sender: ${messageData.sender}`);
    if (!userId || !topicId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} User ID and Topic ID are required to add message.`);
        throw new Error("User ID and Topic ID are required to add message.");
    }
    try {
        const topicMessagesRef = adminDb.ref(`chatMessages/${userId}/${topicId}`);
        const newMessageRef = topicMessagesRef.push();
        const newMessageId = newMessageRef.key!;

        const finalMessageData: any = {
            ...messageData,
            timestamp: admin.database.ServerValue.TIMESTAMP,
        };
        // Remove undefined properties to prevent RTDB errors
        Object.keys(finalMessageData).forEach(key => {
            if (finalMessageData[key] === undefined) {
                delete finalMessageData[key];
            }
        });

        await newMessageRef.set(finalMessageData);

        const topicMetaRef = adminDb.ref(`chatTopics/${userId}/${topicId}`);
        await topicMetaRef.update({
            lastUpdated: admin.database.ServerValue.TIMESTAMP,
            messageCount: admin.database.ServerValue.increment(1),
            previewText: messageData.text ? (messageData.text.substring(0, 50) + (messageData.text.length > 50 ? "..." : "")) : (messageData.mediaUrl ? "[Media Content]" : "[Empty Message]")
        });
        console.log(`${LOG_PREFIX_RTDB_UTILS} Message ${newMessageId} added to topic ${topicId} for user ${userId}`);
        return newMessageId;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error adding message to topic ${topicId} for user ${userId}:`, error);
        throw new Error(`Failed to add message to topic: ${error.message}`);
    }
}

export async function getChatTopicsMetaForUser(userId: string, filter?: { modelIdOrGroupId?: string; isGroupChat?: boolean }): Promise<ChatTopicMeta[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching chat topics for user ${userId}. Filter:`, filter);
    if (!userId) return [];
    try {
        let query = adminDb.ref(`chatTopics/${userId}`).orderByChild('lastUpdated');

        const snapshot = await query.once('value');
        if (!snapshot.exists()) {
            console.log(`${LOG_PREFIX_RTDB_UTILS} No chat topics found for user ${userId}.`);
            return [];
        }

        let topics = snapshotToArray<Omit<ChatTopicMeta,'id' | 'userId'>>(snapshot).map(t => ({
            ...t,
            id: t.id, 
            userId: userId,
            createdAt: t.createdAt ? (typeof t.createdAt === 'number' ? new Date(t.createdAt).toISOString() : String(t.createdAt)) : new Date(0).toISOString(),
            lastUpdated: t.lastUpdated ? (typeof t.lastUpdated === 'number' ? new Date(t.lastUpdated).toISOString() : String(t.lastUpdated)) : new Date(0).toISOString(),
        }));

        if (filter) {
            topics = topics.filter(topic => {
                let match = true;
                if (filter.modelIdOrGroupId !== undefined) {
                    match = match && topic.modelIdOrGroupId === filter.modelIdOrGroupId;
                }
                if (filter.isGroupChat !== undefined) {
                    match = match && topic.isGroupChat === filter.isGroupChat;
                }
                return match;
            });
        }
        console.log(`${LOG_PREFIX_RTDB_UTILS} Found ${topics.length} topics for user ${userId} after filter.`);
        return topics.sort((a, b) => new Date(b.lastUpdated as string).getTime() - new Date(a.lastUpdated as string).getTime());
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching chat topics for user ${userId}:`, error);
        throw new Error(`Failed to fetch chat topics: ${error.message}`);
    }
}

export async function getMessagesForTopic(userId: string, topicId: string): Promise<ChatMessageRTDB[]> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Fetching messages for topic ${topicId}, user ${userId}.`);
    if (!userId || !topicId) return [];
    try {
        const messagesRef = adminDb.ref(`chatMessages/${userId}/${topicId}`).orderByChild('timestamp');
        const snapshot = await messagesRef.once('value');
        if (!snapshot.exists()) {
            console.log(`${LOG_PREFIX_RTDB_UTILS} No messages found for topic ${topicId}, user ${userId}.`);
            return [];
        }

        const messages = snapshotToArray<Omit<ChatMessageRTDB,'id'>>(snapshot).map(m => ({
            ...m,
            id: m.id, 
            timestamp: m.timestamp ? (typeof m.timestamp === 'number' ? new Date(m.timestamp).toISOString() : String(m.timestamp)) : new Date(0).toISOString(),
        }));
        console.log(`${LOG_PREFIX_RTDB_UTILS} Found ${messages.length} messages for topic ${topicId}.`);
        return messages;
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error fetching messages for topic ${topicId} user ${userId}:`, error);
        throw new Error(`Failed to fetch messages for topic: ${error.message}`);
    }
}

export async function deleteChatTopic(userId: string, topicId: string): Promise<void> {
    ensureAdminDbInitialized();
    console.log(`${LOG_PREFIX_RTDB_UTILS} Deleting chat topic ${topicId} for user ${userId}.`);
    if (!userId || !topicId) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} User ID and Topic ID are required for deletion.`);
        throw new Error("User ID and Topic ID are required for deletion.");
    }
    try {
        const updates: { [key: string]: null } = {};
        const topicPath = `chatTopics/${userId}/${topicId}`;
        updates[topicPath] = null;
        const messagesPath = `chatMessages/${userId}/${topicId}`;
        updates[messagesPath] = null;
        await adminDb.ref().update(updates);
        console.log(`${LOG_PREFIX_RTDB_UTILS} Deleted chat topic ${topicId} and its messages for user ${userId}`);
    } catch (error: any) {
        console.error(`${LOG_PREFIX_RTDB_UTILS} Error deleting chat topic ${topicId} for user ${userId}:`, error);
        throw new Error(`Failed to delete chat topic: ${error.message}`);
    }
}

// --- Legacy Chat History Functions (can be marked for deprecation or adapted) ---
export async function saveChatMessageToModelHistoryRtdb(userId: string, modelId: string, messageData: Omit<ChatMessageRTDB, 'id' | 'timestamp'>): Promise<string> {
    console.warn(`${LOG_PREFIX_RTDB_UTILS} LEGACY FUNCTION CALL: saveChatMessageToModelHistoryRtdb. Consider migrating to topic-based chat.`);
    ensureAdminDbInitialized();
    const path = `chatHistory/models/${userId}/${modelId}`; // Legacy path
    const historyRef = adminDb.ref(path);
    const newMessageRef = historyRef.push();
    await newMessageRef.set({ ...messageData, timestamp: admin.database.ServerValue.TIMESTAMP });
    return newMessageRef.key!;
}

export async function getChatHistoryForModelRtdb(userId: string, modelId: string): Promise<ChatMessageRTDB[]> {
    console.warn(`${LOG_PREFIX_RTDB_UTILS} LEGACY FUNCTION CALL: getChatHistoryForModelRtdb. Consider migrating to topic-based chat.`);
    ensureAdminDbInitialized();
    const path = `chatHistory/models/${userId}/${modelId}`; // Legacy path
    const historyRef = adminDb.ref(path).orderByChild('timestamp');
    const snapshot = await historyRef.once('value');
    if (!snapshot.exists()) return [];
    return snapshotToArray<Omit<ChatMessageRTDB,'id'>>(snapshot).map(m => ({...m, id: m.id!}));
}

export async function saveChatMessageToGroupHistoryRtdb(userId: string, groupId: string, messageData: Omit<ChatMessageRTDB, 'id' | 'timestamp'> ): Promise<string> {
    console.warn(`${LOG_PREFIX_RTDB_UTILS} LEGACY FUNCTION CALL: saveChatMessageToGroupHistoryRtdb. Consider migrating to topic-based chat.`);
    ensureAdminDbInitialized();
    const path = `chatHistory/groups/${userId}/${groupId}`; // Legacy path
    const historyRef = adminDb.ref(path);
    const newMessageRef = historyRef.push();
    await newMessageRef.set({ ...messageData, timestamp: admin.database.ServerValue.TIMESTAMP });
    return newMessageRef.key!;
}

export async function getChatHistoryForGroupRtdb(userId: string, groupId: string): Promise<ChatMessageRTDB[]> {
    console.warn(`${LOG_PREFIX_RTDB_UTILS} LEGACY FUNCTION CALL: getChatHistoryForGroupRtdb. Consider migrating to topic-based chat.`);
    ensureAdminDbInitialized();
    const path = `chatHistory/groups/${userId}/${groupId}`; // Legacy path
    const historyRef = adminDb.ref(path).orderByChild('timestamp');
    const snapshot = await historyRef.once('value');
    if (!snapshot.exists()) return [];
    return snapshotToArray<Omit<ChatMessageRTDB,'id'>>(snapshot).map(m => ({...m, id: m.id!}));
}

    
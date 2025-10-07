
// src/types/rtdb.ts

export interface User {
    id: string; // Firebase Auth UID
    username: string;
    email: string;
    birthdate: string; // Store as YYYY-MM-DD string or ISO string
    countryCode: string;
    isAdmin: boolean;
    isActive: boolean;
    createdAt: string | number; // ISO string or Firebase ServerValue.TIMESTAMP
    provider?: 'email' | 'google' | 'unknown'; // Added unknown
    // Billing details for advertisers, optional
    fullName?: string;
    organization?: string;
    address?: string;
}

export interface AiModel {
    id: string;
    userId: string;
    name: string;
    avatarUrl: string; // Data URI or Firebase Storage URL
    userName: string; // What the AI should call the user
    personality: string;
    description: string;
    createdAt: string | number; // ISO string or Firebase ServerValue.TIMESTAMP
}

export interface AiGroup {
    id: string;
    userId: string;
    name: string;
    memberModelIds: string[];
    createdAt: string | number; // ISO string or Firebase ServerValue.TIMESTAMP
}

export interface Promo {
    promoCode: string; // Use as ID in RTDB
    discountPercent: number;
    isActive: boolean;
    createdAt: string | number; // ISO string or Firebase ServerValue.TIMESTAMP
    usageCount?: number;
}

// Structure for chat messages stored in RTDB under a specific topic
export interface ChatMessageRTDB {
    id?: string; // Auto-generated key by RTDB on push
    sender: 'user' | string; // 'user' or the specific AI Model ID (for group chat) or 'ai' (for single AI chat)
    senderName?: string; // Name of the sender (User's name or AI model name)
    senderAvatarUrl?: string; // Avatar of the AI model sender (if applicable)
    text: string;
    mediaUrl?: string; // Data URI of uploaded media
    mediaType?: string; // e.g., 'image/png', 'application/pdf', 'audio/webm'
    timestamp: object | number | string; // Firebase ServerValue.TIMESTAMP or ISO string/number for fetched data
}

// Metadata for a chat topic/session
export interface ChatTopicMeta {
    id: string; // Unique ID for the topic
    userId: string; // User who owns this topic
    title: string; // Generated or user-defined title
    modelIdOrGroupId: string; // ID of the AiModel or AiGroup this topic is with
    isGroupChat: boolean;
    lastUpdated: object | number | string; // Firebase ServerValue.TIMESTAMP or ISO string/number
    createdAt: object | number | string; // Firebase ServerValue.TIMESTAMP or ISO string/number
    messageCount?: number; // Optional: for quick display
    previewText?: string; // Optional: first few words of the last message
}

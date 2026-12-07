export type ChatCategory = 'nutrition' | 'fitness' | 'wellness' | 'sleep' | 'general';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  category?: ChatCategory;
  suggestedActions?: string[];
  disclaimer?: string;
  isStreaming?: boolean;
}

export interface QuickPrompt {
  id: string;
  title: string;
  subtitle: string;
  promptText: string;
  icon: string;
  category: ChatCategory;
}

export type RemoteChatRole = 'user' | 'assistant';

export type RemoteChatMessageStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'retryable_failed'
  | 'failed';

export type ChatBackendErrorCode =
  | 'UNAUTHORIZED'
  | 'VALIDATION_ERROR'
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_TIMEZONE'
  | 'INVALID_DATE'
  | 'AI_CONSENT_REQUIRED'
  | 'HEALTH_DATA_CONSENT_REQUIRED'
  | 'CONSENT_REQUIRED'
  | 'CONVERSATION_NOT_FOUND'
  | 'CONVERSATION_BUSY'
  | 'IDEMPOTENCY_CONFLICT'
  | 'MESSAGE_FAILED'
  | 'AI_PROVIDER_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'AI_UPSTREAM_ERROR'
  | 'CHAT_STORAGE_UNAVAILABLE'
  | 'CHAT_INTERNAL_ERROR';

export interface ChatConsentRecord {
  aiProcessingConsent: boolean;
  healthDataConsent: boolean;
  policyVersion: string;
  revision: string | null;
}

export interface UpdateChatConsentInput {
  aiProcessingConsent?: boolean;
  healthDataConsent?: boolean;
}

export interface RemoteChatConversation {
  id: string;
  title: string;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface RemoteChatMessage {
  id: string;
  role: RemoteChatRole;
  content: string;
  clientRequestId?: string;
  replyToMessageId?: string;
  status: RemoteChatMessageStatus;
  createdAt: string;
}

export interface ChatConversationPage {
  conversations: RemoteChatConversation[];
  nextCursor: string | null;
}

export interface ChatMessagePage {
  messages: RemoteChatMessage[];
  nextCursor: string | null;
}

export interface CreateChatConversationInput {
  clientRequestId: string;
  title?: string;
}

export interface SendChatMessageInput {
  clientRequestId: string;
  content: string;
  timeZone: string;
}

export interface SendChatMessageResult {
  userMessage: RemoteChatMessage;
  assistantMessage: RemoteChatMessage | null;
  status: 'completed' | 'processing';
}

export interface DeleteChatConversationResult {
  id: string;
}

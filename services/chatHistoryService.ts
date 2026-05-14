// Chat History Service - File-based storage via backend API

const API_URL = import.meta.env.VITE_CREDENTIALS_API_URL || 'http://localhost:3001';

export interface ChatHistory {
  chatId: string;
  userId: string;
  role: string;
  subject: string;
  messages: any[];
  chatName?: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface ChatListItem {
  chatId: string;
  chatName?: string | null;
  preview: string;
  updatedAt: string;
  createdAt: string;
  messageCount: number;
}

// Get auth token from localStorage
function getAuthToken(): string | null {
  return localStorage.getItem('auth_token');
}

// Get headers with auth token
function getHeaders(): HeadersInit {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
}

/**
 * Save chat history to server
 */
export const saveChatHistory = async (
  chatId: string,
  messages: any[],
  subject: string,
  createdAt?: string,
  chatName?: string | null
): Promise<void> => {
  try {
    const response = await fetch(`${API_URL}/api/chat-history/save`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ chatId, messages, subject, createdAt, chatName }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to save chat history');
    }
  } catch (error: any) {
    console.error('Error saving chat history:', error);
    throw error;
  }
};

/**
 * Update chat name
 */
export const updateChatName = async (
  subject: string,
  chatId: string,
  chatName: string
): Promise<void> => {
  try {
    const response = await fetch(`${API_URL}/api/chat-history/${subject}/${chatId}/name`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ chatName }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to update chat name');
    }
  } catch (error: any) {
    console.error('Error updating chat name:', error);
    throw error;
  }
};

/**
 * Load a specific chat history
 */
export const loadChatHistory = async (
  subject: string,
  chatId: string
): Promise<ChatHistory | null> => {
  try {
    const response = await fetch(`${API_URL}/api/chat-history/${subject}/${chatId}`, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      const error = await response.json();
      throw new Error(error.error || 'Failed to load chat history');
    }

    const result = await response.json();
    return result.chat;
  } catch (error: any) {
    console.error('Error loading chat history:', error);
    return null;
  }
};

/**
 * List all chat histories for a user and subject
 */
export const listChatHistories = async (subject: string): Promise<ChatListItem[]> => {
  try {
    const response = await fetch(`${API_URL}/api/chat-history/${subject}`, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to list chat histories');
    }

    const result = await response.json();
    return result.chats || [];
  } catch (error: any) {
    console.error('Error listing chat histories:', error);
    return [];
  }
};

/**
 * Delete a chat history
 */
export const deleteChatHistory = async (
  subject: string,
  chatId: string
): Promise<void> => {
  try {
    const response = await fetch(`${API_URL}/api/chat-history/${subject}/${chatId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete chat history');
    }
  } catch (error: any) {
    console.error('Error deleting chat history:', error);
    throw error;
  }
};

/**
 * Generate a new chat ID
 */
export const generateChatId = (): string => {
  return `chat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};


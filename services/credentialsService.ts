/**
 * Service to save user credentials to a text file in the project directory
 */

export interface CredentialEntry {
  timestamp: string;
  action: 'LOGIN' | 'SIGNUP';
  name: string;
  email: string;
  password: string;
  phoneNumber?: string;
  role: string;
  assignedSubject?: string;
}

// Backend API URL - defaults to localhost:3001
const API_URL = import.meta.env.VITE_CREDENTIALS_API_URL || 'http://localhost:3001';

/**
 * Save credentials to the project credentials.txt file via backend API
 */
export const saveCredentialsToFile = async (entry: CredentialEntry): Promise<void> => {
  try {
    const response = await fetch(`${API_URL}/api/credentials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(entry),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to save credentials');
    }

    const result = await response.json();
    console.log('Credentials saved to project file:', result.message);
  } catch (error: any) {
    console.error('Error saving credentials to project file:', error);
    // Fallback: Store in localStorage and show warning
    const existingContent = localStorage.getItem('credentials_file_content') || '';
    const entryText = formatCredentialEntry(entry, entry.timestamp);
    const newContent = existingContent + (existingContent ? '\n\n' : '') + entryText;
    localStorage.setItem('credentials_file_content', newContent);
    console.warn('Backend server not available. Credentials saved to localStorage. Please start the server with: npm run server');
  }
};

/**
 * Format a credential entry as text
 */
const formatCredentialEntry = (entry: CredentialEntry, timestamp: string): string => {
  return `========================================
${entry.action === 'LOGIN' ? 'LOGIN' : 'SIGNUP'} - ${timestamp}
========================================
Name: ${entry.name}
Email: ${entry.email}
Password: ${entry.password}
${entry.phoneNumber ? `Phone Number: ${entry.phoneNumber}\n` : ''}Role: ${entry.role}
${entry.assignedSubject ? `Assigned Subject: ${entry.assignedSubject}\n` : ''}Timestamp: ${timestamp}
========================================`;
};

/**
 * View all saved credentials from the project file
 */
export const viewAllCredentials = async (): Promise<string> => {
  try {
    const response = await fetch(`${API_URL}/api/credentials`);
    if (response.ok) {
      const result = await response.json();
      return result.content || 'No credentials found.';
    }
  } catch (error) {
    console.error('Error fetching credentials:', error);
  }
  
  // Fallback to localStorage if server unavailable
  return localStorage.getItem('credentials_file_content') || 'No credentials saved yet. Server may not be running.';
};


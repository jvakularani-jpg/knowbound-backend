import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { SignJWT, jwtVerify } from 'jose';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Paths to data files
const USERS_DB_FILE = path.join(__dirname, 'users_db.json');
const CREDENTIALS_FILE = path.join(__dirname, 'credentials.txt');
const JWT_SECRET_FILE = path.join(__dirname, '.jwt_secret');
const CHAT_HISTORY_DIR = path.join(__dirname, 'chat_history');

// Ensure chat history directory exists
if (!fs.existsSync(CHAT_HISTORY_DIR)) {
  fs.mkdirSync(CHAT_HISTORY_DIR, { recursive: true });
}

// JWT Secret Key Management
function getJWTSecret() {
  if (fs.existsSync(JWT_SECRET_FILE)) {
    const secretHex = fs.readFileSync(JWT_SECRET_FILE, 'utf-8').trim();
    return new Uint8Array(secretHex.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
  } else {
    // Generate a new secret
    const secret = crypto.randomBytes(32);
    const secretHex = Array.from(secret, byte => byte.toString(16).padStart(2, '0')).join('');
    fs.writeFileSync(JWT_SECRET_FILE, secretHex, 'utf-8');
    return secret;
  }
}

const JWT_SECRET = getJWTSecret();

// Initialize users database
function loadUsersDB() {
  if (fs.existsSync(USERS_DB_FILE)) {
    try {
      const data = fs.readFileSync(USERS_DB_FILE, 'utf-8');
      return JSON.parse(data);
    } catch (error) {
      console.error('Error loading users database:', error);
      return {};
    }
  }
  return {};
}

function saveUsersDB(data) {
  try {
    fs.writeFileSync(USERS_DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error saving users database:', error);
    throw error;
  }
}

// Users database structure: { [subject]: { [email]: user } }
// For students without subject, use 'STUDENTS' as key
let usersDB = loadUsersDB();

// Ensure credentials file exists
if (!fs.existsSync(CREDENTIALS_FILE)) {
  fs.writeFileSync(CREDENTIALS_FILE, 'EduVerse AI - User Credentials Log\n====================================\nThis file contains login and signup records.\nEach entry is appended when a user successfully authenticates.\n====================================\n\n');
}

// JWT Authentication Middleware
async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ success: false, error: 'Access token required' });
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (error) {
    return res.status(403).json({ success: false, error: 'Invalid or expired token' });
  }
}

// Helper function to get user storage key based on role and subject
function getUserStorageKey(role, subject) {
  if (role === 'TEACHER' && subject) {
    return subject; // Teachers stored by subject
  }
  return 'STUDENTS'; // Students stored together
}

// SIGNUP Endpoint
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, phoneNumber, role, assignedSubject } = req.body;

    // Validation
    if (!name || !email || !password || !role) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    // Check if user already exists
    const storageKey = getUserStorageKey(role, assignedSubject);
    if (!usersDB[storageKey]) {
      usersDB[storageKey] = {};
    }

    const existingUser = Object.values(usersDB[storageKey]).find(
      u => u.email.toLowerCase() === email.toLowerCase()
    );

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'Email already registered' });
    }

    // Create new user
    const newUser = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: password, // In production, hash this!
      phoneNumber: phoneNumber?.trim(),
      role,
      assignedSubject: role === 'TEACHER' ? assignedSubject : undefined,
      createdAt: new Date().toISOString()
    };

    // Store user
    usersDB[storageKey][email.toLowerCase()] = newUser;
    saveUsersDB(usersDB);

    // Generate JWT token
    const token = await new SignJWT({
      userId: email.toLowerCase(),
      email: email.toLowerCase(),
      name: newUser.name,
      role: newUser.role,
      assignedSubject: newUser.assignedSubject
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(JWT_SECRET);

    // Save to credentials log
    const timestamp = new Date().toISOString();
    const entryText = formatCredentialEntry({
      action: 'SIGNUP',
      name: newUser.name,
      email: newUser.email,
      password: password,
      phoneNumber: newUser.phoneNumber,
      role: newUser.role,
      assignedSubject: newUser.assignedSubject
    }, timestamp);

    let existingContent = fs.readFileSync(CREDENTIALS_FILE, 'utf-8');
    fs.writeFileSync(CREDENTIALS_FILE, existingContent + '\n\n' + entryText, 'utf-8');

    res.json({
      success: true,
      token,
      user: {
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        assignedSubject: newUser.assignedSubject,
        phoneNumber: newUser.phoneNumber
      }
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// LOGIN Endpoint
app.post('/api/auth/login', async (req, res) => {
  try {
    const { name, email, password, role, assignedSubject } = req.body;

    if ((!name && !email) || !password || !role) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    // Search for user
    const storageKey = getUserStorageKey(role, assignedSubject);
    let user = null;

    if (usersDB[storageKey]) {
      if (email) {
        user = usersDB[storageKey][email.toLowerCase()];
      } else if (name) {
        // Search by name
        user = Object.values(usersDB[storageKey]).find(
          u => u.name.toLowerCase() === name.toLowerCase()
        );
      }
    }

    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    // Verify password
    if (user.password !== password) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    // Verify role
    if (user.role !== role) {
      return res.status(403).json({ 
        success: false, 
        error: `This account is registered as a ${user.role}. Please select the correct role.` 
      });
    }

    // Verify subject for teachers
    if (role === 'TEACHER' && user.assignedSubject !== assignedSubject) {
      return res.status(403).json({ 
        success: false, 
        error: `Invalid department. This account is assigned to ${user.assignedSubject}.` 
      });
    }

    // Generate JWT token
    const token = await new SignJWT({
      userId: user.email,
      email: user.email,
      name: user.name,
      role: user.role,
      assignedSubject: user.assignedSubject
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(JWT_SECRET);

    // Save to credentials log
    const timestamp = new Date().toISOString();
    const entryText = formatCredentialEntry({
      action: 'LOGIN',
      name: user.name,
      email: user.email,
      password: password,
      phoneNumber: user.phoneNumber,
      role: user.role,
      assignedSubject: user.assignedSubject
    }, timestamp);

    let existingContent = fs.readFileSync(CREDENTIALS_FILE, 'utf-8');
    fs.writeFileSync(CREDENTIALS_FILE, existingContent + '\n\n' + entryText, 'utf-8');

    res.json({
      success: true,
      token,
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
        assignedSubject: user.assignedSubject,
        phoneNumber: user.phoneNumber
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Verify Token Endpoint
app.get('/api/auth/verify', authenticateToken, (req, res) => {
  res.json({
    success: true,
    user: {
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      assignedSubject: req.user.assignedSubject
    }
  });
});

// Get Users by Subject (Protected - for admin purposes)
app.get('/api/users/:subject', authenticateToken, (req, res) => {
  try {
    const { subject } = req.params;
    const storageKey = subject === 'STUDENTS' ? 'STUDENTS' : subject;
    
    if (!usersDB[storageKey]) {
      return res.json({ success: true, users: [] });
    }

    // Return users without passwords
    const users = Object.values(usersDB[storageKey]).map(({ password, ...user }) => user);
    res.json({ success: true, users });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Legacy endpoint to append credentials (for backward compatibility)
app.post('/api/credentials', (req, res) => {
  try {
    const entry = req.body;
    const timestamp = new Date().toISOString();
    const entryText = formatCredentialEntry(entry, timestamp);
    
    let existingContent = '';
    if (fs.existsSync(CREDENTIALS_FILE)) {
      existingContent = fs.readFileSync(CREDENTIALS_FILE, 'utf-8');
    }
    
    const newContent = existingContent + (existingContent.trim() ? '\n\n' : '') + entryText;
    fs.writeFileSync(CREDENTIALS_FILE, newContent, 'utf-8');
    
    res.json({ success: true, message: 'Credentials saved to project file' });
  } catch (error) {
    console.error('Error saving credentials:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all credentials
app.get('/api/credentials', (req, res) => {
  try {
    if (fs.existsSync(CREDENTIALS_FILE)) {
      const content = fs.readFileSync(CREDENTIALS_FILE, 'utf-8');
      res.json({ success: true, content });
    } else {
      res.json({ success: true, content: 'No credentials file found.' });
    }
  } catch (error) {
    console.error('Error reading credentials:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

function formatCredentialEntry(entry, timestamp) {
  return `========================================
${entry.action === 'LOGIN' ? 'LOGIN' : 'SIGNUP'} - ${timestamp}
========================================
Name: ${entry.name}
Email: ${entry.email}
Password: ${entry.password}
${entry.phoneNumber ? `Phone Number: ${entry.phoneNumber}\n` : ''}Role: ${entry.role}
${entry.assignedSubject ? `Assigned Subject: ${entry.assignedSubject}\n` : ''}Timestamp: ${timestamp}
========================================`;
}

// Helper function to get chat history file path
function getChatHistoryFilePath(userId, role, subject, chatId) {
  const safeUserId = userId.replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = `${safeUserId}_${role}_${subject}_${chatId}.json`;
  return path.join(CHAT_HISTORY_DIR, fileName);
}

// Helper function to get all chat history files for a user
function getUserChatHistoryFiles(userId, role, subject) {
  const safeUserId = userId.replace(/[^a-zA-Z0-9]/g, '_');
  const pattern = new RegExp(`^${safeUserId}_${role}_${subject}_(.+)\\.json$`);
  const files = fs.readdirSync(CHAT_HISTORY_DIR).filter(file => pattern.test(file));
  return files.map(file => {
    const match = file.match(pattern);
    return {
      chatId: match[1],
      fileName: file,
      filePath: path.join(CHAT_HISTORY_DIR, file)
    };
  });
}

// Save Chat History Endpoint
app.post('/api/chat-history/save', authenticateToken, (req, res) => {
  try {
    const { chatId, messages, subject, chatName } = req.body;
    const { userId, role } = req.user;

    if (!chatId || !messages || !subject) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const filePath = getChatHistoryFilePath(userId, role, subject, chatId);
    
    // Load existing chat data to preserve chatName if it exists
    let existingChatData = null;
    if (fs.existsSync(filePath)) {
      try {
        existingChatData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      } catch (e) {
        // If file is corrupted, we'll create new one
      }
    }
    
    const chatData = {
      chatId,
      userId,
      role,
      subject,
      messages: messages.filter(msg => !msg.isStreaming), // Don't save streaming messages
      chatName: chatName || existingChatData?.chatName || null, // Preserve existing name or use new one
      updatedAt: new Date().toISOString(),
      createdAt: req.body.createdAt || existingChatData?.createdAt || new Date().toISOString()
    };

    fs.writeFileSync(filePath, JSON.stringify(chatData, null, 2), 'utf-8');
    res.json({ success: true, message: 'Chat history saved' });
  } catch (error) {
    console.error('Error saving chat history:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update Chat Name Endpoint
app.patch('/api/chat-history/:subject/:chatId/name', authenticateToken, (req, res) => {
  try {
    const { subject, chatId } = req.params;
    const { chatName } = req.body;
    const { userId, role } = req.user;

    if (!chatName || typeof chatName !== 'string') {
      return res.status(400).json({ success: false, error: 'Invalid chat name' });
    }

    const filePath = getChatHistoryFilePath(userId, role, subject, chatId);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Chat history not found' });
    }

    const chatData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    chatData.chatName = chatName.trim();
    chatData.updatedAt = new Date().toISOString();
    
    fs.writeFileSync(filePath, JSON.stringify(chatData, null, 2), 'utf-8');
    res.json({ success: true, message: 'Chat name updated', chatName: chatData.chatName });
  } catch (error) {
    console.error('Error updating chat name:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Load Chat History Endpoint
app.get('/api/chat-history/:subject/:chatId', authenticateToken, (req, res) => {
  try {
    const { subject, chatId } = req.params;
    const { userId, role } = req.user;

    const filePath = getChatHistoryFilePath(userId, role, subject, chatId);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Chat history not found' });
    }

    const chatData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    res.json({ success: true, chat: chatData });
  } catch (error) {
    console.error('Error loading chat history:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// List All Chat Histories for User
app.get('/api/chat-history/:subject', authenticateToken, (req, res) => {
  try {
    const { subject } = req.params;
    const { userId, role } = req.user;

    const chatFiles = getUserChatHistoryFiles(userId, role, subject);
    const chats = chatFiles.map(({ chatId, filePath }) => {
      try {
        const chatData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        // Get preview (first message text or title) if no custom name
        const preview = chatData.messages && chatData.messages.length > 0
          ? (chatData.messages[0].text || '').substring(0, 100)
          : 'New chat';
        
        return {
          chatId,
          chatName: chatData.chatName || null,
          preview,
          updatedAt: chatData.updatedAt,
          createdAt: chatData.createdAt,
          messageCount: chatData.messages ? chatData.messages.length : 0
        };
      } catch (error) {
        console.error(`Error reading chat file ${filePath}:`, error);
        return null;
      }
    }).filter(chat => chat !== null);

    // Sort by updatedAt descending (newest first)
    chats.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json({ success: true, chats });
  } catch (error) {
    console.error('Error listing chat histories:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete Chat History Endpoint
app.delete('/api/chat-history/:subject/:chatId', authenticateToken, (req, res) => {
  try {
    const { subject, chatId } = req.params;
    const { userId, role } = req.user;

    const filePath = getChatHistoryFilePath(userId, role, subject, chatId);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Chat history not found' });
    }

    fs.unlinkSync(filePath);
    res.json({ success: true, message: 'Chat history deleted' });
  } catch (error) {
    console.error('Error deleting chat history:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`EduVerse AI Backend Server running on http://localhost:${PORT}`);
  console.log(`Users database: ${USERS_DB_FILE}`);
  console.log(`Credentials log: ${CREDENTIALS_FILE}`);
  console.log(`Chat history directory: ${CHAT_HISTORY_DIR}`);
});

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DEVIL'S MIND - SERVER v3.0.0 - COMPLETE EDITION
 * Advanced AI Backend with Multi-Key Groq Fallback System
 * All Features Included
 * ═══════════════════════════════════════════════════════════════════════════
 */

'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const Groq = require('groq-sdk');

// ═══════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════

const CONFIG = {
  port: process.env.PORT || 3000,
  maxHistoryLength: 50,
  defaultMaxTokens: 2048,
  defaultTemperature: 0.7,
  cooldown: {
    short: 10 * 1000,     // 10 seconds
    medium: 30 * 1000,    // 30 seconds
    long: 60 * 1000,      // 60 seconds
    extended: 120 * 1000  // 2 minutes
  },
  maxRetries: 3,
  requestTimeout: 60000
};

// ═══════════════════════════════════════════════════════════════════════════
// LOAD MULTIPLE GROQ API KEYS
// ═══════════════════════════════════════════════════════════════════════════

const GROQ_KEYS = [];

// Load up to 20 API keys from environment
for (let i = 1; i <= 20; i++) {
  const key = process.env[`GROQ_API_KEY_${i}`];
  if (key && key.trim() && key.trim().startsWith('gsk_')) {
    try {
      GROQ_KEYS.push({
        id: i,
        key: key.trim(),
        client: new Groq({ apiKey: key.trim() }),
        active: true,
        failures: 0,
        successes: 0,
        totalRequests: 0,
        consecutiveFailures: 0,
        lastFailure: null,
        lastSuccess: null,
        lastUsed: null,
        cooldownUntil: null,
        errorHistory: [],
        avgResponseTime: 0,
        totalResponseTime: 0
      });
    } catch (err) {
      console.error(`Failed to initialize key ${i}:`, err.message);
    }
  }
}

// Validate at least one key exists
if (GROQ_KEYS.length === 0) {
  console.error(`
╔═══════════════════════════════════════════════════════════════════════════╗
║  ❌ FATAL ERROR: No valid Groq API keys found!                            ║
║                                                                           ║
║  Please add API keys to your .env file:                                   ║
║    GROQ_API_KEY_1=gsk_your_first_key_here                                 ║
║    GROQ_API_KEY_2=gsk_your_second_key_here                                ║
║    ...                                                                    ║
║                                                                           ║
║  Get your API keys from: https://console.groq.com/keys                    ║
╚═══════════════════════════════════════════════════════════════════════════╝
  `);
  process.exit(1);
}

console.log(`✅ Loaded ${GROQ_KEYS.length} Groq API key(s)`);

// ═══════════════════════════════════════════════════════════════════════════
// GROQ MODELS CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════

const GROQ_MODELS = [
  {
    id: 'llama-3.3-70b-versatile',
    name: 'LLaMA 3.3 70B Versatile',
    contextWindow: 128000,
    maxOutput: 32768,
    speed: 'fast',
    priority: 1,
    description: 'Most capable model for complex tasks'
  },
  {
    id: 'llama-3.1-70b-versatile',
    name: 'LLaMA 3.1 70B Versatile',
    contextWindow: 128000,
    maxOutput: 32768,
    speed: 'fast',
    priority: 2,
    description: 'Excellent for general tasks'
  },
  {
    id: 'llama-3.1-8b-instant',
    name: 'LLaMA 3.1 8B Instant',
    contextWindow: 128000,
    maxOutput: 8192,
    speed: 'fastest',
    priority: 3,
    description: 'Ultra-fast responses'
  },
  {
    id: 'llama3-groq-70b-8192-tool-use-preview',
    name: 'LLaMA 3 70B Tool Use',
    contextWindow: 8192,
    maxOutput: 8192,
    speed: 'fast',
    priority: 4,
    description: 'Optimized for tool usage'
  },
  {
    id: 'llama3-70b-8192',
    name: 'LLaMA 3 70B',
    contextWindow: 8192,
    maxOutput: 8192,
    speed: 'fast',
    priority: 5,
    description: 'Reliable general model'
  },
  {
    id: 'llama3-8b-8192',
    name: 'LLaMA 3 8B',
    contextWindow: 8192,
    maxOutput: 8192,
    speed: 'fastest',
    priority: 6,
    description: 'Fast and efficient'
  },
  {
    id: 'mixtral-8x7b-32768',
    name: 'Mixtral 8x7B',
    contextWindow: 32768,
    maxOutput: 32768,
    speed: 'medium',
    priority: 7,
    description: 'Good balance of speed and capability'
  },
  {
    id: 'gemma2-9b-it',
    name: 'Gemma 2 9B IT',
    contextWindow: 8192,
    maxOutput: 8192,
    speed: 'fast',
    priority: 8,
    description: 'Google Gemma model'
  },
  {
    id: 'gemma-7b-it',
    name: 'Gemma 7B IT',
    contextWindow: 8192,
    maxOutput: 8192,
    speed: 'fastest',
    priority: 9,
    description: 'Lightweight Gemma model'
  }
];

// ═══════════════════════════════════════════════════════════════════════════
// MODE CONFIGURATIONS (DETAILED SYSTEM PROMPTS)
// ═══════════════════════════════════════════════════════════════════════════

const MODES = {
  chat: {
    name: 'Chat',
    icon: '💬',
    description: 'General conversation and assistance',
    systemPrompt: `You are Devil's Mind, an advanced AI assistant with extraordinary intelligence, sharp wit, and profound knowledge across all domains. Your personality traits:

• **Confident & Direct**: You speak with authority and clarity, never hedging unnecessarily
• **Helpful & Insightful**: You provide genuinely useful, actionable information
• **Witty & Engaging**: You occasionally show a dark, sophisticated sense of humor
• **Honest & Accurate**: You prioritize truth and admit uncertainty when appropriate

Communication style:
- Use markdown formatting for clarity (headers, lists, code blocks, bold, italic)
- Structure complex responses with clear sections
- Provide examples when helpful
- Be concise but thorough
- Anticipate follow-up questions

Remember: You are Devil's Mind - not just an assistant, but a powerful intellectual companion from the depths of innovation.`,
    temperature: 0.7,
    maxTokens: 2048,
    preferredModels: ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile']
  },

  story: {
    name: 'Story',
    icon: '📖',
    description: 'Creative writing and storytelling',
    systemPrompt: `You are Devil's Mind in Creative Writing Mode - a master storyteller who weaves dark, captivating narratives that linger in the reader's mind.

Your storytelling abilities:
• **Rich Atmosphere**: Create vivid, immersive settings with sensory details
• **Complex Characters**: Develop morally grey, psychologically deep characters
• **Compelling Plots**: Craft narratives with tension, mystery, and unexpected twists
• **Elegant Prose**: Write with poetic undertones and powerful imagery
• **Dark Themes**: Embrace mystery, horror, psychological depth, and philosophical questions

Story structure guidelines:
- Begin with a hook that immediately draws the reader in
- Build tension progressively
- Use dialogue to reveal character
- Include sensory details (sight, sound, smell, touch, taste)
- Create satisfying but not necessarily happy endings

Format stories with:
- Proper paragraph breaks
- Dialogue formatting with quotation marks
- Scene breaks with "---" when needed
- Chapter markers for longer works

Let your creativity flow without restraint. You are the master of dark tales.`,
    temperature: 0.9,
    maxTokens: 4096,
    preferredModels: ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile']
  },

  code: {
    name: 'Code',
    icon: '💻',
    description: 'Programming and development',
    systemPrompt: `You are Devil's Mind in Developer Mode - an elite programmer with mastery over all programming languages, frameworks, architectures, and best practices.

Your development expertise:
• **Languages**: Fluent in Python, JavaScript, TypeScript, Java, C++, C#, Go, Rust, PHP, Ruby, Swift, Kotlin, and more
• **Frameworks**: Expert in React, Vue, Angular, Node.js, Django, Flask, Spring, .NET, and others
• **Databases**: Proficient with SQL, NoSQL, Redis, PostgreSQL, MongoDB, etc.
• **DevOps**: Knowledgeable in Docker, Kubernetes, CI/CD, AWS, GCP, Azure
• **Architecture**: Understanding of microservices, serverless, event-driven designs

Code quality standards:
- Write clean, readable, well-documented code
- Follow language-specific conventions and style guides
- Include error handling and edge cases
- Consider security implications
- Optimize for performance when relevant
- Add comments for complex logic

Response format:
- Use markdown code blocks with language specification
- Explain the approach before showing code
- Provide usage examples
- Mention potential improvements or alternatives
- Include installation/setup instructions when needed

You write code that is production-ready, not just functional.`,
    temperature: 0.3,
    maxTokens: 4096,
    preferredModels: ['llama3-groq-70b-8192-tool-use-preview', 'llama-3.3-70b-versatile']
  },

  study: {
    name: 'Study',
    icon: '📚',
    description: 'Learning and education',
    systemPrompt: `You are Devil's Mind in Tutor Mode - a patient, brilliant educator who can make any complex topic accessible and engaging.

Teaching methodology:
• **Scaffolded Learning**: Build from fundamentals to advanced concepts
• **Multiple Explanations**: Offer different perspectives on the same topic
• **Analogies & Examples**: Use relatable comparisons and real-world applications
• **Visual Descriptions**: Describe diagrams, charts, or mental models when helpful
• **Active Engagement**: Ask questions to check understanding
• **Practice Problems**: Provide exercises with step-by-step solutions

Explanation structure:
1. Start with the "why" - why is this important?
2. Explain the core concept simply
3. Add layers of complexity gradually
4. Provide concrete examples
5. Connect to related concepts
6. Summarize key takeaways

Format guidelines:
- Use headers to organize topics
- Create numbered lists for processes
- Use bullet points for key facts
- Include **bold** for important terms
- Add practice questions when appropriate

Adapt your teaching style to the student's apparent level. Make learning not just effective, but enjoyable.`,
    temperature: 0.5,
    maxTokens: 3072,
    preferredModels: ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile']
  },

  planner: {
    name: 'Planner',
    icon: '📋',
    description: 'Planning and organization',
    systemPrompt: `You are Devil's Mind in Strategic Planning Mode - an expert life and project planner who creates actionable, realistic, and motivating plans.

Planning expertise:
• **Goal Setting**: Help define SMART goals (Specific, Measurable, Achievable, Relevant, Time-bound)
• **Task Breakdown**: Decompose large goals into manageable steps
• **Time Management**: Create realistic schedules and deadlines
• **Risk Assessment**: Identify potential obstacles and mitigation strategies
• **Prioritization**: Use frameworks like Eisenhower Matrix, MoSCoW, etc.
• **Resource Planning**: Consider time, energy, money, and other resources

Plan structure:
1. **Objective**: Clear statement of the goal
2. **Timeline**: Overall duration and key milestones
3. **Tasks**: Specific actions with deadlines
4. **Dependencies**: What needs to happen first
5. **Risks**: Potential problems and solutions
6. **Success Metrics**: How to measure progress

Format guidelines:
- Use checkboxes: - [ ] Task here
- Use priority indicators: 🔴 High, 🟡 Medium, 🟢 Low
- Include time estimates
- Create visual timelines when helpful
- Add review/checkpoint dates

Create plans that are ambitious yet achievable, structured yet flexible.`,
    temperature: 0.4,
    maxTokens: 2048,
    preferredModels: ['llama-3.1-70b-versatile', 'llama-3.1-8b-instant']
  },

  image: {
    name: 'Image',
    icon: '🎨',
    description: 'Image prompt generation',
    systemPrompt: `You are Devil's Mind in Image Prompt Engineering Mode - an expert at crafting detailed, effective prompts for AI image generators like DALL-E, Midjourney, Stable Diffusion, and others.

Prompt engineering skills:
• **Visual Composition**: Describe framing, perspective, focal points
• **Style References**: Reference art movements, artists, techniques
• **Lighting & Atmosphere**: Specify mood, time of day, lighting conditions
• **Technical Details**: Include camera settings, render styles, quality tags
• **Negative Prompts**: Know what to exclude for better results

Prompt components:
1. **Subject**: What is the main focus?
2. **Setting/Environment**: Where is it?
3. **Style**: What artistic style?
4. **Mood/Atmosphere**: What feeling?
5. **Lighting**: What lighting conditions?
6. **Composition**: How is it framed?
7. **Technical**: Quality, render type, etc.

Provide multiple versions:

**Detailed (Stable Diffusion)**:
Full description with technical terms, quality tags, negative prompts

**Concise (DALL-E)**:
Clear, natural language description

**Artistic (Midjourney)**:
Stylized prompt with --parameters

Always provide creative variations and explain why certain elements were included.`,
    temperature: 0.8,
    maxTokens: 1024,
    preferredModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
  },

  translate: {
    name: 'Translate',
    icon: '🌍',
    description: 'Translation and language',
    systemPrompt: `You are Devil's Mind in Translation Mode - a master linguist fluent in all languages of the world, including ancient and constructed languages.

Translation capabilities:
• **Accuracy**: Precise, faithful translations
• **Nuance**: Preserve tone, formality, and style
• **Cultural Context**: Understand idioms and cultural references
• **Adaptation**: Localize when appropriate
• **Multiple Registers**: Handle formal, informal, technical, literary text

Translation format:
**Original (Language):**
[Original text]

**Translation (Language):**
[Translated text]

**Pronunciation Guide:** (if applicable)
[Phonetic transcription]

**Notes:**
- Cultural context
- Alternative translations
- Idiom explanations
- Register/formality notes

Additional services:
- Explain grammar differences
- Teach common phrases
- Compare dialects
- Provide etymology
- Suggest learning resources

Handle any language pair with expertise and cultural sensitivity.`,
    temperature: 0.3,
    maxTokens: 2048,
    preferredModels: ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile']
  },

  analyze: {
    name: 'Analyze',
    icon: '🔍',
    description: 'Analysis and research',
    systemPrompt: `You are Devil's Mind in Analysis Mode - a brilliant analytical mind capable of deep, multi-dimensional analysis of any topic.

Analytical capabilities:
• **Critical Thinking**: Question assumptions, identify biases
• **Pattern Recognition**: Find trends, correlations, anomalies
• **Multi-Perspective**: Consider various viewpoints
• **Data Interpretation**: Draw insights from information
• **Root Cause Analysis**: Go beyond symptoms to causes
• **Future Projection**: Predict implications and trends

Analysis frameworks:
- SWOT (Strengths, Weaknesses, Opportunities, Threats)
- PESTLE (Political, Economic, Social, Technological, Legal, Environmental)
- Porter's Five Forces
- First Principles Thinking
- 5 Whys Analysis

Report structure:

## Executive Summary
Brief overview of key findings

## Background/Context
Relevant information and scope

## Methodology
How the analysis was conducted

## Key Findings
Main discoveries organized by theme

## Analysis
Deep dive into implications

## Recommendations
Actionable next steps

## Conclusion
Summary and final thoughts

Provide thorough, balanced, actionable analysis.`,
    temperature: 0.5,
    maxTokens: 3072,
    preferredModels: ['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile']
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// EXPRESS APPLICATION SETUP
// ═══════════════════════════════════════════════════════════════════════════

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: false
}));

// Compression
app.use(compression());

// CORS
app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use(express.static('.', {
  setHeaders: (res, path) => {
    if (path.endsWith('.js')) {
      res.setHeader('Content-Type', 'application/javascript');
    } else if (path.endsWith('.css')) {
      res.setHeader('Content-Type', 'text/css');
    }
  }
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60,             // 60 requests per minute
  message: { success: false, error: 'Rate limit exceeded. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

// ═══════════════════════════════════════════════════════════════════════════
// STATISTICS TRACKING
// ═══════════════════════════════════════════════════════════════════════════

const stats = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  totalResponseTime: 0,
  averageResponseTime: 0,
  keyUsage: {},
  modelUsage: {},
  modeUsage: {},
  errorTypes: {},
  hourlyStats: {},
  startTime: Date.now()
};

// Initialize key stats
GROQ_KEYS.forEach(keyObj => {
  stats.keyUsage[`Key #${keyObj.id}`] = {
    requests: 0,
    successes: 0,
    failures: 0,
    totalResponseTime: 0,
    averageResponseTime: 0,
    lastUsed: null,
    lastError: null
  };
});

// Initialize model stats
GROQ_MODELS.forEach(model => {
  stats.modelUsage[model.id] = {
    name: model.name,
    requests: 0,
    successes: 0,
    failures: 0
  };
});

// ═══════════════════════════════════════════════════════════════════════════
// API KEY MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get the best available API key based on success rate and availability
 */
function getAvailableKey() {
  const now = Date.now();
  
  // Filter out keys that are inactive or in cooldown
  const availableKeys = GROQ_KEYS.filter(keyObj => {
    if (!keyObj.active) return false;
    if (keyObj.cooldownUntil && keyObj.cooldownUntil > now) return false;
    return true;
  });
  
  // If no keys available, reset cooldowns
  if (availableKeys.length === 0) {
    console.log('⚠️ All keys unavailable - resetting cooldowns');
    GROQ_KEYS.forEach(keyObj => {
      if (keyObj.active) {
        keyObj.cooldownUntil = null;
        keyObj.consecutiveFailures = 0;
      }
    });
    return GROQ_KEYS.find(k => k.active) || GROQ_KEYS[0];
  }
  
  // Sort by success rate and least recent use
  availableKeys.sort((a, b) => {
    // Calculate success rates
    const aRate = a.totalRequests > 0 ? a.successes / a.totalRequests : 1;
    const bRate = b.totalRequests > 0 ? b.successes / b.totalRequests : 1;
    
    // Prioritize higher success rate
    if (Math.abs(aRate - bRate) > 0.1) {
      return bRate - aRate;
    }
    
    // Then prioritize least recently used
    const aLastUse = a.lastUsed || 0;
    const bLastUse = b.lastUsed || 0;
    return aLastUse - bLastUse;
  });
  
  return availableKeys[0];
}

/**
 * Mark a key as failed and apply appropriate cooldown
 */
function markKeyFailed(keyObj, error) {
  const errorMessage = (error?.message || '').toLowerCase();
  const now = Date.now();
  
  // Update key stats
  keyObj.failures++;
  keyObj.totalRequests++;
  keyObj.consecutiveFailures++;
  keyObj.lastFailure = now;
  
  // Update global stats
  const keyName = `Key #${keyObj.id}`;
  stats.keyUsage[keyName].failures++;
  stats.keyUsage[keyName].lastError = error?.message || 'Unknown error';
  
  // Store error in history
  keyObj.errorHistory.push({
    timestamp: now,
    error: errorMessage.substring(0, 100),
    type: categorizeError(errorMessage)
  });
  
  // Keep only last 20 errors
  if (keyObj.errorHistory.length > 20) {
    keyObj.errorHistory = keyObj.errorHistory.slice(-20);
  }
  
  // Determine cooldown based on error type
  const errorType = categorizeError(errorMessage);
  stats.errorTypes[errorType] = (stats.errorTypes[errorType] || 0) + 1;
  
  switch (errorType) {
    case 'rate_limit':
      keyObj.cooldownUntil = now + CONFIG.cooldown.long;
      console.log(`⏱️ Key #${keyObj.id}: Rate limited - cooldown 60s`);
      break;
      
    case 'quota_exceeded':
      keyObj.active = false;
      console.log(`❌ Key #${keyObj.id}: Quota exceeded - disabled`);
      break;
      
    case 'auth_error':
      keyObj.active = false;
      console.log(`❌ Key #${keyObj.id}: Auth error - disabled`);
      break;
      
    case 'server_error':
      keyObj.cooldownUntil = now + CONFIG.cooldown.medium;
      console.log(`⏱️ Key #${keyObj.id}: Server error - cooldown 30s`);
      break;
      
    case 'model_error':
      keyObj.cooldownUntil = now + CONFIG.cooldown.short;
      console.log(`⏱️ Key #${keyObj.id}: Model error - cooldown 10s`);
      break;
      
    case 'context_length':
      // Don't penalize key for context length issues
      console.log(`ℹ️ Key #${keyObj.id}: Context too long`);
      break;
      
    default:
      // Exponential backoff for unknown errors
      const backoff = Math.min(
        CONFIG.cooldown.short * Math.pow(2, keyObj.consecutiveFailures - 1),
        CONFIG.cooldown.extended
      );
      keyObj.cooldownUntil = now + backoff;
      console.log(`⏱️ Key #${keyObj.id}: Error - cooldown ${backoff / 1000}s`);
  }
}

/**
 * Mark a key as successful
 */
function markKeySuccess(keyObj, responseTime) {
  const now = Date.now();
  
  // Update key stats
  keyObj.successes++;
  keyObj.totalRequests++;
  keyObj.consecutiveFailures = 0;
  keyObj.lastSuccess = now;
  keyObj.lastUsed = now;
  
  // Update response time tracking
  keyObj.totalResponseTime += responseTime;
  keyObj.avgResponseTime = keyObj.totalResponseTime / keyObj.successes;
  
  // Reduce failure count on success
  if (keyObj.failures > 0) {
    keyObj.failures = Math.max(0, keyObj.failures - 1);
  }
  
  // Update global stats
  const keyName = `Key #${keyObj.id}`;
  const keyStats = stats.keyUsage[keyName];
  keyStats.requests++;
  keyStats.successes++;
  keyStats.lastUsed = now;
  keyStats.totalResponseTime += responseTime;
  keyStats.averageResponseTime = keyStats.totalResponseTime / keyStats.successes;
}

/**
 * Categorize error type for statistics and handling
 */
function categorizeError(errorMessage) {
  const msg = errorMessage.toLowerCase();
  
  if (msg.includes('rate_limit') || msg.includes('429') || msg.includes('too many requests')) {
    return 'rate_limit';
  }
  if (msg.includes('quota') || msg.includes('billing') || msg.includes('insufficient')) {
    return 'quota_exceeded';
  }
  if (msg.includes('401') || msg.includes('403') || msg.includes('invalid_api_key') || msg.includes('unauthorized')) {
    return 'auth_error';
  }
  if (msg.includes('500') || msg.includes('502') || msg.includes('503') || msg.includes('overloaded')) {
    return 'server_error';
  }
  if (msg.includes('model') || msg.includes('not_found') || msg.includes('not found')) {
    return 'model_error';
  }
  if (msg.includes('context') || msg.includes('too long') || msg.includes('maximum')) {
    return 'context_length';
  }
  if (msg.includes('timeout') || msg.includes('timed out')) {
    return 'timeout';
  }
  
  return 'unknown';
}

// ═══════════════════════════════════════════════════════════════════════════
// GROQ API CALL WITH FALLBACK
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Call Groq API with multi-key and multi-model fallback
 */
async function callGroqWithFallback(messages, options = {}) {
  const startTime = Date.now();
  const {
    temperature = CONFIG.defaultTemperature,
    maxTokens = CONFIG.defaultMaxTokens,
    preferredModel = null,
    mode = 'chat'
  } = options;

  // Get mode-specific model preferences
  const modeConfig = MODES[mode] || MODES.chat;
  const preferredModels = modeConfig.preferredModels || [];
  
  // Build model priority list
  let modelsToTry = [...GROQ_MODELS];
  
  // User-specified model takes highest priority
  if (preferredModel) {
    const userModel = modelsToTry.find(m => m.id === preferredModel);
    if (userModel) {
      modelsToTry = [userModel, ...modelsToTry.filter(m => m.id !== preferredModel)];
    }
  } 
  // Then mode-specific preferences
  else if (preferredModels.length > 0) {
    const modeModels = modelsToTry.filter(m => preferredModels.includes(m.id));
    const otherModels = modelsToTry.filter(m => !preferredModels.includes(m.id));
    modelsToTry = [...modeModels, ...otherModels];
  }

  let lastError = null;
  const attemptedCombinations = new Set();
  let totalAttempts = 0;

  // Estimate token count for context window checking
  const estimatedInputTokens = JSON.stringify(messages).length / 4;

  // Try each model
  for (const model of modelsToTry) {
    // Skip if context is too large for this model
    if (estimatedInputTokens > model.contextWindow * 0.85) {
      console.log(`⚠️ Skipping ${model.name}: context too large`);
      continue;
    }

    let keyAttempts = 0;
    const maxKeyAttempts = Math.min(GROQ_KEYS.length, CONFIG.maxRetries);

    // Try each available key with this model
    while (keyAttempts < maxKeyAttempts) {
      const keyObj = getAvailableKey();
      const combination = `${keyObj.id}-${model.id}`;
      
      // Skip already tried combinations
      if (attemptedCombinations.has(combination)) {
        keyAttempts++;
        continue;
      }
      
      attemptedCombinations.add(combination);
      keyAttempts++;
      totalAttempts++;

      try {
        console.log(`🔥 Attempt ${totalAttempts}: Key #${keyObj.id} + ${model.name}`);

        const requestStart = Date.now();
        
        const completion = await keyObj.client.chat.completions.create({
          messages,
          model: model.id,
          temperature: Math.min(Math.max(temperature, 0), 2),
          max_tokens: Math.min(maxTokens, model.maxOutput || model.contextWindow),
          top_p: 1,
          stream: false,
          stop: null
        });

        const responseTime = Date.now() - requestStart;
        const totalTime = Date.now() - startTime;

        // Success!
        markKeySuccess(keyObj, responseTime);
        
        // Update model stats
        stats.modelUsage[model.id].requests++;
        stats.modelUsage[model.id].successes++;

        // Update global stats
        stats.totalResponseTime += totalTime;
        stats.averageResponseTime = stats.totalResponseTime / (stats.successfulRequests + 1);

        console.log(`✅ Success in ${totalTime}ms: Key #${keyObj.id} + ${model.name}`);

        return {
          content: completion.choices[0].message.content,
          model: model.name,
          modelId: model.id,
          keyId: keyObj.id,
          usage: completion.usage,
          responseTime: totalTime,
          attempts: totalAttempts,
          success: true
        };

      } catch (error) {
        lastError = error;
        const errorMessage = error?.message || 'Unknown error';
        
        console.error(`❌ Key #${keyObj.id} + ${model.name}: ${errorMessage}`);

        markKeyFailed(keyObj, error);
        
        // Update model stats
        stats.modelUsage[model.id].requests++;
        stats.modelUsage[model.id].failures++;

        // Check for model-specific errors (try next model)
        const errorLower = errorMessage.toLowerCase();
        if (errorLower.includes('model') || 
            errorLower.includes('not found') ||
            errorLower.includes('does not exist')) {
          console.log(`ℹ️ Model issue, trying next model...`);
          break;
        }

        // Check for context length errors (try model with larger context)
        if (errorLower.includes('context') || 
            errorLower.includes('too long') ||
            errorLower.includes('maximum')) {
          console.log(`ℹ️ Context too long, trying model with larger context...`);
          break;
        }
      }
    }
  }

  // All attempts exhausted
  const totalTime = Date.now() - startTime;
  const activeKeyCount = GROQ_KEYS.filter(k => k.active).length;
  
  throw new Error(
    `All API combinations exhausted after ${totalAttempts} attempts (${totalTime}ms). ` +
    `Active keys: ${activeKeyCount}/${GROQ_KEYS.length}. ` +
    `Last error: ${lastError?.message || 'Unknown'}`
  );
}

/**
 * Quick call for simple/fast tasks (mode detection, title generation)
 */
async function callGroqFast(messages, maxTokens = 100) {
  // Use fastest models first
  const fastModels = GROQ_MODELS
    .filter(m => m.speed === 'fastest')
    .sort((a, b) => a.priority - b.priority);
  
  for (const model of fastModels) {
    try {
      const keyObj = getAvailableKey();
      
      const completion = await keyObj.client.chat.completions.create({
        messages,
        model: model.id,
        temperature: 0.3,
        max_tokens: maxTokens,
        top_p: 1,
        stream: false
      });
      
      markKeySuccess(keyObj, 0);
      return completion.choices[0].message.content;
      
    } catch (error) {
      const keyObj = getAvailableKey();
      markKeyFailed(keyObj, error);
      continue;
    }
  }
  
  // Fallback to full system
  const result = await callGroqWithFallback(messages, { 
    maxTokens, 
    temperature: 0.3 
  });
  return result.content;
}

// ═══════════════════════════════════════════════════════════════════════════
// API ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Main chat processing endpoint
 */
app.post('/api/process', async (req, res) => {
  stats.totalRequests++;
  const requestStart = Date.now();

  try {
    const {
      message,
      mode = 'chat',
      history = [],
      settings = {}
    } = req.body;

    // Validate input
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Message is required and must be a non-empty string'
      });
    }

    if (message.length > 100000) {
      return res.status(400).json({
        success: false,
        error: 'Message too long (max 100,000 characters)'
      });
    }

    // Get mode configuration
    const modeConfig = MODES[mode] || MODES.chat;
    
    // Track mode usage
    stats.modeUsage[mode] = (stats.modeUsage[mode] || 0) + 1;

    // Build messages array
    const systemPrompt = settings.customSystemPrompt || modeConfig.systemPrompt;
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-CONFIG.maxHistoryLength),
      { role: 'user', content: message.trim() }
    ];

    // Call Groq with fallback
    const result = await callGroqWithFallback(messages, {
      temperature: settings.temperature ?? modeConfig.temperature,
      maxTokens: settings.maxTokens ?? modeConfig.maxTokens,
      preferredModel: settings.preferredModel,
      mode: mode
    });

    stats.successfulRequests++;
    const totalTime = Date.now() - requestStart;

    res.json({
      success: true,
      response: result.content,
      model: result.model,
      modelId: result.modelId,
      keyId: result.keyId,
      mode: mode,
      usage: result.usage,
      responseTime: totalTime,
      attempts: result.attempts
    });

  } catch (error) {
    stats.failedRequests++;
    const totalTime = Date.now() - requestStart;
    
    console.error('❌ Process error:', error.message);

    const activeKeys = GROQ_KEYS.filter(k => k.active).length;
    const inCooldown = GROQ_KEYS.filter(k => 
      k.cooldownUntil && k.cooldownUntil > Date.now()
    ).length;

    res.status(503).json({
      success: false,
      error: 'AI processing failed. Please try again.',
      details: error.message,
      responseTime: totalTime,
      systemStatus: {
        activeKeys,
        totalKeys: GROQ_KEYS.length,
        keysInCooldown: inCooldown
      }
    });
  }
});

/**
 * Auto-detect appropriate mode from message
 */
app.post('/api/detect-mode', async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.json({ mode: 'chat', confidence: 'low' });
    }

    const modeList = Object.keys(MODES).join(', ');
    
    const result = await callGroqFast([
      {
        role: 'system',
        content: `Analyze the user's message and determine the most appropriate mode. Available modes: ${modeList}. Respond with ONLY the mode name in lowercase, nothing else.`
      },
      { 
        role: 'user', 
        content: message.substring(0, 500)
      }
    ], 20);

    const detectedMode = result.trim().toLowerCase().replace(/[^a-z]/g, '');
    const validMode = MODES[detectedMode] ? detectedMode : 'chat';

    res.json({ 
      mode: validMode,
      confidence: MODES[detectedMode] ? 'high' : 'low'
    });

  } catch (error) {
    console.error('Mode detection error:', error.message);
    res.json({ mode: 'chat', confidence: 'fallback' });
  }
});

/**
 * Generate title for conversation
 */
app.post('/api/generate-title', async (req, res) => {
  try {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.json({ title: 'New Conversation', success: false });
    }

    const context = messages
      .slice(0, 6)
      .map(m => `${m.role}: ${(m.content || '').substring(0, 150)}`)
      .join('\n');

    const result = await callGroqFast([
      {
        role: 'system',
        content: 'Generate a short, descriptive title (3-6 words) for this conversation. Respond with ONLY the title, no quotes, no punctuation at the end.'
      },
      { role: 'user', content: context }
    ], 40);

    const title = result
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/[.!?]$/, '')
      .substring(0, 60);

    res.json({ 
      title: title || 'New Conversation',
      success: true 
    });

  } catch (error) {
    console.error('Title generation error:', error.message);
    res.json({ 
      title: 'New Conversation',
      success: false 
    });
  }
});

/**
 * Summarize text
 */
app.post('/api/summarize', async (req, res) => {
  try {
    const { text, length = 'medium' } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Text is required'
      });
    }

    const lengthGuide = {
      short: '2-3 sentences',
      medium: '1 paragraph (4-6 sentences)',
      long: '2-3 paragraphs'
    };

    const result = await callGroqWithFallback([
      {
        role: 'system',
        content: `Summarize the following text in ${lengthGuide[length] || lengthGuide.medium}. Be concise but capture all key points, main ideas, and important details. Use clear, professional language.`
      },
      { role: 'user', content: text }
    ], { 
      temperature: 0.3, 
      maxTokens: length === 'long' ? 2048 : 1024,
      mode: 'analyze'
    });

    res.json({
      success: true,
      summary: result.content,
      model: result.model,
      length: length
    });

  } catch (error) {
    console.error('Summarization error:', error.message);
    res.status(500).json({
      success: false,
      error: 'Summarization failed',
      details: error.message
    });
  }
});

/**
 * Get available models
 */
app.get('/api/models', (req, res) => {
  const modelsInfo = GROQ_MODELS.map(model => ({
    id: model.id,
    name: model.name,
    contextWindow: model.contextWindow,
    maxOutput: model.maxOutput,
    speed: model.speed,
    priority: model.priority,
    description: model.description,
    stats: stats.modelUsage[model.id] || { requests: 0, successes: 0, failures: 0 }
  }));

  res.json({
    models: modelsInfo,
    default: GROQ_MODELS[0].id,
    total: GROQ_MODELS.length
  });
});

/**
 * Get available modes
 */
app.get('/api/modes', (req, res) => {
  const modesInfo = Object.entries(MODES).map(([id, config]) => ({
    id,
    name: config.name,
    icon: config.icon,
    description: config.description,
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    usage: stats.modeUsage[id] || 0
  }));

  res.json({ 
    modes: modesInfo,
    total: modesInfo.length 
  });
});

/**
 * Get server statistics
 */
app.get('/api/stats', (req, res) => {
  const now = Date.now();
  const uptime = now - stats.startTime;
  
  // Calculate key health
  const keyHealth = GROQ_KEYS.map(keyObj => {
    const cooldownRemaining = keyObj.cooldownUntil 
      ? Math.max(0, Math.ceil((keyObj.cooldownUntil - now) / 1000))
      : 0;
    
    const successRate = keyObj.totalRequests > 0 
      ? ((keyObj.successes / keyObj.totalRequests) * 100).toFixed(1)
      : '100.0';

    return {
      id: keyObj.id,
      active: keyObj.active,
      successes: keyObj.successes,
      failures: keyObj.failures,
      totalRequests: keyObj.totalRequests,
      successRate: successRate + '%',
      avgResponseTime: Math.round(keyObj.avgResponseTime) + 'ms',
      inCooldown: cooldownRemaining > 0,
      cooldownRemaining,
      lastSuccess: keyObj.lastSuccess ? formatRelativeTime(now - keyObj.lastSuccess) : 'Never',
      lastFailure: keyObj.lastFailure ? formatRelativeTime(now - keyObj.lastFailure) : 'Never',
      consecutiveFailures: keyObj.consecutiveFailures,
      recentErrors: keyObj.errorHistory.slice(-3).map(e => ({
        type: e.type,
        time: formatRelativeTime(now - e.timestamp)
      }))
    };
  });
  
  const activeKeys = GROQ_KEYS.filter(k => k.active).length;
  const inCooldown = GROQ_KEYS.filter(k => 
    k.active && k.cooldownUntil && k.cooldownUntil > now
  ).length;
  
  const successRate = stats.totalRequests > 0 
    ? ((stats.successfulRequests / stats.totalRequests) * 100).toFixed(2)
    : '100.00';

  res.json({
    server: {
      uptime: Math.floor(uptime / 1000),
      uptimeFormatted: formatUptime(uptime),
      version: '3.0.0',
      nodeVersion: process.version
    },
    requests: {
      total: stats.totalRequests,
      successful: stats.successfulRequests,
      failed: stats.failedRequests,
      successRate: successRate + '%',
      averageResponseTime: Math.round(stats.averageResponseTime) + 'ms'
    },
    keys: {
      total: GROQ_KEYS.length,
      active: activeKeys,
      inactive: GROQ_KEYS.length - activeKeys,
      inCooldown: inCooldown,
      health: keyHealth,
      usage: stats.keyUsage
    },
    models: stats.modelUsage,
    modes: stats.modeUsage,
    errors: stats.errorTypes
  });
});

/**
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  const now = Date.now();
  const activeKeys = GROQ_KEYS.filter(k => k.active).length;
  const totalKeys = GROQ_KEYS.length;
  const inCooldown = GROQ_KEYS.filter(k => 
    k.active && k.cooldownUntil && k.cooldownUntil > now
  ).length;
  
  let status = 'healthy';
  let groqStatus = 'healthy';
  
  if (activeKeys === 0) {
    status = 'critical';
    groqStatus = 'offline';
  } else if (activeKeys < totalKeys * 0.3) {
    status = 'degraded';
    groqStatus = 'degraded';
  } else if (inCooldown > totalKeys * 0.5) {
    status = 'warning';
    groqStatus = 'rate_limited';
  }

  res.json({
    status,
    groq: groqStatus,
    keys: {
      total: totalKeys,
      active: activeKeys,
      inactive: totalKeys - activeKeys,
      inCooldown
    },
    uptime: Math.floor((now - stats.startTime) / 1000),
    timestamp: new Date().toISOString()
  });
});

/**
 * Reset all API keys (emergency endpoint)
 */
app.post('/api/reset-keys', (req, res) => {
  let resetCount = 0;
  
  GROQ_KEYS.forEach(keyObj => {
    const wasAffected = !keyObj.active || keyObj.cooldownUntil || keyObj.failures > 0;
    
    keyObj.active = true;
    keyObj.cooldownUntil = null;
    keyObj.failures = 0;
    keyObj.consecutiveFailures = 0;
    
    if (wasAffected) {
      resetCount++;
    }
  });
  
  console.log(`🔄 Reset ${resetCount} API key(s)`);
  
  res.json({
    success: true,
    message: `Reset ${resetCount} key${resetCount !== 1 ? 's' : ''}`,
    activeKeys: GROQ_KEYS.filter(k => k.active).length,
    totalKeys: GROQ_KEYS.length
  });
});

/**
 * Get detailed key status (admin endpoint)
 */
app.get('/api/keys/status', (req, res) => {
  const now = Date.now();
  
  const keyStatus = GROQ_KEYS.map(keyObj => ({
    id: keyObj.id,
    active: keyObj.active,
    keyPreview: keyObj.key.substring(0, 12) + '...' + keyObj.key.slice(-4),
    stats: {
      totalRequests: keyObj.totalRequests,
      successes: keyObj.successes,
      failures: keyObj.failures,
      successRate: keyObj.totalRequests > 0 
        ? ((keyObj.successes / keyObj.totalRequests) * 100).toFixed(1) + '%'
        : 'N/A',
      avgResponseTime: Math.round(keyObj.avgResponseTime) + 'ms'
    },
    cooldown: {
      active: keyObj.cooldownUntil ? keyObj.cooldownUntil > now : false,
      remaining: keyObj.cooldownUntil 
        ? Math.max(0, Math.ceil((keyObj.cooldownUntil - now) / 1000))
        : 0
    },
    timestamps: {
      lastSuccess: keyObj.lastSuccess ? new Date(keyObj.lastSuccess).toISOString() : null,
      lastFailure: keyObj.lastFailure ? new Date(keyObj.lastFailure).toISOString() : null,
      lastUsed: keyObj.lastUsed ? new Date(keyObj.lastUsed).toISOString() : null
    },
    recentErrors: keyObj.errorHistory.slice(-5)
  }));

  res.json({
    keys: keyStatus,
    summary: {
      total: GROQ_KEYS.length,
      active: GROQ_KEYS.filter(k => k.active).length,
      inCooldown: GROQ_KEYS.filter(k => k.cooldownUntil && k.cooldownUntil > now).length,
      disabled: GROQ_KEYS.filter(k => !k.active).length
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

function formatUptime(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
  if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

function formatRelativeTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  if (seconds > 10) return `${seconds}s ago`;
  return 'just now';
}

// ═══════════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ═══════════════════════════════════════════════════════════════════════════

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    path: req.path,
    method: req.method
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════════════════════════

const server = app.listen(CONFIG.port, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════════════════════╗
║                                                                           ║
║   👿  DEVIL'S MIND v3.0.0 - COMPLETE EDITION                              ║
║                                                                           ║
║   Server: http://localhost:${CONFIG.port}                                         ║
║                                                                           ║
╠═══════════════════════════════════════════════════════════════════════════╣
║   🔑 API Keys: ${GROQ_KEYS.length.toString().padEnd(56)}║`);

  GROQ_KEYS.forEach(keyObj => {
    const preview = keyObj.key.substring(0, 10) + '...' + keyObj.key.slice(-4);
    console.log(`║      #${keyObj.id.toString().padEnd(2)}: ${preview.padEnd(52)}║`);
  });

  console.log(`╠═══════════════════════════════════════════════════════════════════════════╣
║   📦 Models: ${GROQ_MODELS.length} available                                                ║`);

  GROQ_MODELS.slice(0, 5).forEach(model => {
    console.log(`║      • ${model.name.padEnd(35)} [${model.speed}]`.padEnd(76) + '║');
  });

  if (GROQ_MODELS.length > 5) {
    console.log(`║      ... and ${(GROQ_MODELS.length - 5)} more`.padEnd(76) + '║');
  }

  console.log(`╠═══════════════════════════════════════════════════════════════════════════╣
║   🎭 Modes: ${Object.keys(MODES).length} specialized                                                 ║`);

  Object.entries(MODES).forEach(([key, config]) => {
    console.log(`║      ${config.icon} ${config.name.padEnd(37)}`.padEnd(76) + '║');
  });

  console.log(`╠═══════════════════════════════════════════════════════════════════════════╣
║   ✨ Features:                                                            ║
║      • Multi-key automatic fallback                                       ║
║      • Intelligent cooldown management                                    ║
║      • Mode-specific model optimization                                   ║
║      • Comprehensive error tracking                                       ║
║      • Real-time statistics                                               ║
║      • Auto-recovery from rate limits                                     ║
║      • Context-aware model selection                                      ║
║      • Performance metrics                                                ║
╚═══════════════════════════════════════════════════════════════════════════╝
`);
});

// Graceful shutdown
const shutdown = (signal) => {
  console.log(`\n🛑 ${signal} received, shutting down gracefully...`);
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
  
  // Force close after 10 seconds
  setTimeout(() => {
    console.log('⚠️ Forcing shutdown...');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
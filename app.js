/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DEVIL'S MIND - APP v3.0.0 - COMPLETE EDITION
 * Full Featured Frontend Application
 * ═══════════════════════════════════════════════════════════════════════════
 */

(function() {
  'use strict';

  // Prevent multiple initializations
  if (window.DevilsMindInitialized) {
    console.warn('⚠️ Devil\'s Mind already initialized');
    return;
  }
  window.DevilsMindInitialized = true;

  // ═══════════════════════════════════════════════════════════════════════════
  // CONFIGURATION
  // ═══════════════════════════════════════════════════════════════════════════

  const CONFIG = {
    apiUrl: window.location.origin,
    storageKey: 'devils-mind-v3',
    maxHistory: 50,
    healthCheckInterval: 15000,
    toastDuration: 4000,
    sendDebounceMs: 300,
    particleCount: 35,
    version: '3.0.0'
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // STATE
  // ═══════════════════════════════════════════════════════════════════════════

  const state = {
    mode: 'chat',
    chatId: null,
    chats: {},
    history: [],
    processing: false,
    autoDetect: false,
    theme: 'inferno',
    health: {
      status: 'checking',
      activeKeys: 0,
      totalKeys: 0,
      inCooldown: 0
    },
    settings: {
      preferredModel: '',
      temperature: 0.7,
      maxTokens: 2048,
      autoScroll: true,
      sound: false
    }
  };

  // Send control
  let isSending = false;
  let sendLockTimer = null;
  let lastSendTime = 0;

  // DOM elements cache
  let elements = {};

  // Voice recognition
  let recognition = null;
  let isRecording = false;

  // ═══════════════════════════════════════════════════════════════════════════
  // INITIALIZATION
  // ═══════════════════════════════════════════════════════════════════════════

  function init() {
    console.log(`🔥 Devil's Mind v${CONFIG.version} initializing...`);
    
    loadState();
    cacheElements();
    cleanupListeners();
    setupEventListeners();
    setupParticles();
    applyTheme(state.theme);
    initializeSettings();
    loadModels();
    renderChatHistory();
    
    // Start health monitoring
    checkHealth();
    setInterval(checkHealth, CONFIG.healthCheckInterval);
    
    // Load last chat
    if (state.chatId && state.chats[state.chatId]) {
      loadChat(state.chatId);
    }
    
    console.log(`✅ Devil's Mind v${CONFIG.version} ready!`);
  }

  function cacheElements() {
    elements = {
      // Main containers
      sidebar: document.getElementById('sidebar'),
      chatArea: document.getElementById('chatArea'),
      messages: document.getElementById('messages'),
      welcome: document.getElementById('welcomeScreen'),
      
      // Input
      userInput: document.getElementById('userInput'),
      sendBtn: document.getElementById('sendBtn'),
      voiceBtn: document.getElementById('voiceBtn'),
      charCount: document.getElementById('charCount'),
      
      // Status
      statusDot: document.getElementById('statusDot'),
      statusText: document.getElementById('statusText'),
      resetBtn: document.getElementById('resetKeysBtn'),
      modelIndicator: document.getElementById('modelIndicator'),
      modeIndicator: document.getElementById('modeIndicator'),
      
      // History
      chatHistory: document.getElementById('chatHistory'),
      
      // Containers
      toastContainer: document.getElementById('toastContainer'),
      particles: document.getElementById('particles'),
      statsContent: document.getElementById('statsContent')
    };
  }

  function cleanupListeners() {
    // Clone and replace input to remove old listeners
    if (elements.userInput) {
      const newInput = elements.userInput.cloneNode(true);
      elements.userInput.parentNode.replaceChild(newInput, elements.userInput);
      elements.userInput = document.getElementById('userInput');
    }
    
    // Clone and replace send button
    if (elements.sendBtn) {
      const newBtn = elements.sendBtn.cloneNode(true);
      elements.sendBtn.parentNode.replaceChild(newBtn, elements.sendBtn);
      elements.sendBtn = document.getElementById('sendBtn');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PARTICLES EFFECT
  // ═══════════════════════════════════════════════════════════════════════════

  function setupParticles() {
    if (!elements.particles) return;
    
    elements.particles.innerHTML = '';
    
    for (let i = 0; i < CONFIG.particleCount; i++) {
      const particle = document.createElement('div');
      particle.className = 'particle';
      particle.style.cssText = `
        left: ${Math.random() * 100}%;
        animation-delay: ${Math.random() * 10}s;
        animation-duration: ${8 + Math.random() * 8}s;
        opacity: ${0.3 + Math.random() * 0.5};
      `;
      elements.particles.appendChild(particle);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EVENT LISTENERS
  // ═══════════════════════════════════════════════════════════════════════════

  function setupEventListeners() {
    // === INPUT HANDLING ===
    if (elements.userInput) {
      elements.userInput.addEventListener('keydown', handleKeydown, { capture: true });
      elements.userInput.addEventListener('input', handleInputChange);
      elements.userInput.addEventListener('paste', (e) => e.stopPropagation());
    }
    
    // === SEND BUTTON ===
    if (elements.sendBtn) {
      elements.sendBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        attemptSend();
      });
    }
    
    // === SIDEBAR ===
    document.getElementById('menuBtn')?.addEventListener('click', () => {
      elements.sidebar?.classList.add('open');
    });
    
    document.getElementById('closeSidebarBtn')?.addEventListener('click', () => {
      elements.sidebar?.classList.remove('open');
    });
    
    // === NEW CHAT ===
    document.getElementById('newChatBtn')?.addEventListener('click', newChat);
    
    // === MODE BUTTONS ===
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => setMode(btn.dataset.mode, true));
    });
    
    // === AUTO DETECT ===
    const autoDetect = document.getElementById('autoDetect');
    if (autoDetect) {
      autoDetect.checked = state.autoDetect;
      autoDetect.addEventListener('change', (e) => {
        state.autoDetect = e.target.checked;
        saveState();
        showToast('info', 'Auto-Detect', state.autoDetect ? 'Enabled' : 'Disabled');
      });
    }
    
    // === QUICK ACTIONS ===
    document.querySelectorAll('.quick-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (elements.userInput && !isSending && !state.processing) {
          elements.userInput.value = btn.dataset.prompt;
          handleInputChange();
          attemptSend();
        }
      });
    });
    
    // === RESET KEYS ===
    if (elements.resetBtn) {
      elements.resetBtn.addEventListener('click', resetKeys);
    }
    
    // === VOICE INPUT ===
    if (elements.voiceBtn) {
      elements.voiceBtn.addEventListener('click', toggleVoice);
    }
    
    // === THEME ===
    document.getElementById('themeBtn')?.addEventListener('click', () => {
      openModal('themeModal');
    });
    
    document.querySelectorAll('.theme-option').forEach(btn => {
      btn.addEventListener('click', () => {
        applyTheme(btn.dataset.theme);
        closeModal('themeModal');
        showToast('success', 'Theme Changed', `Applied ${btn.dataset.theme} theme`);
      });
    });
    
    // === SETTINGS ===
    document.getElementById('settingsBtn')?.addEventListener('click', () => {
      openModal('settingsModal');
    });
    
    const preferredModel = document.getElementById('preferredModel');
    if (preferredModel) {
      preferredModel.addEventListener('change', (e) => {
        state.settings.preferredModel = e.target.value;
        saveState();
      });
    }
    
    const temperature = document.getElementById('temperature');
    const tempValue = document.getElementById('tempValue');
    if (temperature && tempValue) {
      temperature.addEventListener('input', (e) => {
        state.settings.temperature = parseFloat(e.target.value);
        tempValue.textContent = state.settings.temperature.toFixed(1);
        saveState();
      });
    }
    
    const maxTokens = document.getElementById('maxTokens');
    const tokensValue = document.getElementById('tokensValue');
    if (maxTokens && tokensValue) {
      maxTokens.addEventListener('input', (e) => {
        state.settings.maxTokens = parseInt(e.target.value);
        tokensValue.textContent = state.settings.maxTokens;
        saveState();
      });
    }
    
    const autoScroll = document.getElementById('autoScroll');
    if (autoScroll) {
      autoScroll.addEventListener('change', (e) => {
        state.settings.autoScroll = e.target.checked;
        saveState();
      });
    }
    
    const soundEnabled = document.getElementById('soundEnabled');
    if (soundEnabled) {
      soundEnabled.addEventListener('change', (e) => {
        state.settings.sound = e.target.checked;
        saveState();
        if (e.target.checked) playSound();
      });
    }
    
    document.getElementById('clearAllData')?.addEventListener('click', clearAllData);
    
    // === STATS ===
    document.getElementById('statsBtn')?.addEventListener('click', () => {
      loadStats();
      openModal('statsModal');
    });
    
    // === MODAL CLOSE ===
    document.querySelectorAll('.modal-close, .modal-backdrop').forEach(el => {
      el.addEventListener('click', (e) => {
        const modal = e.target.closest('.modal');
        if (modal) closeModal(modal.id);
      });
    });
    
    // === SIDEBAR OUTSIDE CLICK (MOBILE) ===
    document.addEventListener('click', (e) => {
      if (window.innerWidth <= 768 &&
          elements.sidebar?.classList.contains('open') &&
          !elements.sidebar.contains(e.target) &&
          !document.getElementById('menuBtn')?.contains(e.target)) {
        elements.sidebar.classList.remove('open');
      }
    });
    
    // === KEYBOARD SHORTCUTS ===
    document.addEventListener('keydown', (e) => {
      // Escape to close modals
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal.open').forEach(m => closeModal(m.id));
      }
      
      // Ctrl/Cmd + N for new chat
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        newChat();
      }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // INPUT HANDLING
  // ═══════════════════════════════════════════════════════════════════════════

  function handleKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      attemptSend();
      return false;
    }
  }

  function handleInputChange() {
    if (!elements.userInput) return;
    
    const length = elements.userInput.value.length;
    if (elements.charCount) {
      elements.charCount.textContent = length.toLocaleString();
    }
    
    // Auto-resize
    elements.userInput.style.height = 'auto';
    elements.userInput.style.height = Math.min(elements.userInput.scrollHeight, 200) + 'px';
  }

  function canSend() {
    if (isSending) {
      console.log('⚠️ Blocked: isSending');
      return false;
    }
    if (state.processing) {
      console.log('⚠️ Blocked: processing');
      return false;
    }
    if (Date.now() - lastSendTime < CONFIG.sendDebounceMs) {
      console.log('⚠️ Blocked: debounce');
      return false;
    }
    if (!elements.userInput?.value.trim()) {
      return false;
    }
    return true;
  }

  function lockSending() {
    isSending = true;
    lastSendTime = Date.now();
    
    if (sendLockTimer) clearTimeout(sendLockTimer);
    
    // Safety unlock after 60 seconds
    sendLockTimer = setTimeout(unlockSending, 60000);
  }

  function unlockSending() {
    isSending = false;
    state.processing = false;
    if (elements.sendBtn) elements.sendBtn.disabled = false;
    if (sendLockTimer) {
      clearTimeout(sendLockTimer);
      sendLockTimer = null;
    }
  }

  function attemptSend() {
    if (!canSend()) return;
    lockSending();
    sendMessage();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SEND MESSAGE
  // ═══════════════════════════════════════════════════════════════════════════

  async function sendMessage() {
    const message = elements.userInput.value.trim();
    
    if (!message) {
      unlockSending();
      return;
    }
    
    state.processing = true;
    if (elements.sendBtn) elements.sendBtn.disabled = true;
    
    // Check API health
    if (state.health.status === 'critical' || state.health.status === 'offline') {
      showToast('error', 'Cannot Send', 'All API keys exhausted. Please reset keys.');
      unlockSending();
      return;
    }
    
    // Hide welcome
    if (elements.welcome) {
      elements.welcome.classList.add('hidden');
    }
    
    // Add user message
    addMessage('user', message);
    
    // Clear input
    elements.userInput.value = '';
    elements.userInput.style.height = 'auto';
    handleInputChange();
    
    // Show typing
    const typingId = showTyping();
    
    try {
      // Auto-detect mode
      let mode = state.mode;
      if (state.autoDetect) {
        const detected = await detectMode(message);
        if (detected && detected !== mode) {
          setMode(detected, false);
          mode = detected;
        }
      }
      
      // Prepare history
      const history = state.history.slice(-CONFIG.maxHistory).map(m => ({
        role: m.role,
        content: m.content
      }));
      
      // Send request
      const response = await fetch(CONFIG.apiUrl + '/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          mode,
          history,
          settings: {
            preferredModel: state.settings.preferredModel,
            temperature: state.settings.temperature,
            maxTokens: state.settings.maxTokens
          }
        })
      });
      
      const data = await response.json();
      
      removeTyping(typingId);
      
      if (data.success) {
        addMessage('assistant', data.response, data.model, data.keyId);
        
        state.history.push(
          { role: 'user', content: message },
          { role: 'assistant', content: data.response }
        );
        
        if (elements.modelIndicator) {
          elements.modelIndicator.textContent = 'Model: ' + data.model;
        }
        
        if (state.settings.sound) playSound();
        
        saveCurrentChat();
        checkHealth();
        
      } else {
        addMessage('error', data.error || 'An error occurred');
        
        if (data.systemStatus) {
          showToast('warning', 'API Issue', 
            `Active: ${data.systemStatus.activeKeys}/${data.systemStatus.totalKeys}`);
        }
        
        checkHealth();
      }
      
    } catch (error) {
      console.error('Send error:', error);
      removeTyping(typingId);
      addMessage('error', 'Connection failed. Please try again.');
      showToast('error', 'Connection Error', 'Could not reach server');
      
      state.health.status = 'offline';
      updateHealthUI();
    }
    
    unlockSending();
    elements.userInput?.focus();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MESSAGES
  // ═══════════════════════════════════════════════════════════════════════════

  function addMessage(role, content, model = null, keyId = null) {
    if (!elements.messages) return;
    
    const div = document.createElement('div');
    div.className = 'message ' + role;
    
    const avatar = role === 'user' ? '👤' : (role === 'error' ? '⚠️' : '👿');
    const formattedContent = formatMarkdown(content);
    
    let badge = '';
    if (model && role === 'assistant') {
      const keyInfo = keyId ? ` • Key #${keyId}` : '';
      badge = `<span class="model-badge">⚡ ${escapeHtml(model)}${keyInfo}</span>`;
    }
    
    div.innerHTML = `
      <div class="message-avatar">${avatar}</div>
      <div class="message-content">
        <div class="message-bubble">${formattedContent}</div>
        <div class="message-meta">
          ${badge}
          <span>${formatTime(new Date())}</span>
          <div class="message-actions">
            <button class="copy-btn" title="Copy">
              <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            ${role === 'assistant' ? `
              <button class="regen-btn" title="Regenerate">
                <svg viewBox="0 0 24 24"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
    
    // Add button listeners
    const copyBtn = div.querySelector('.copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => copyMessage(div));
    }
    
    const regenBtn = div.querySelector('.regen-btn');
    if (regenBtn) {
      regenBtn.addEventListener('click', () => regenerateMessage(div));
    }
    
    elements.messages.appendChild(div);
    
    if (state.settings.autoScroll) {
      scrollToBottom();
    }
  }

  function showTyping() {
    if (!elements.messages) return null;
    
    const div = document.createElement('div');
    div.className = 'message assistant';
    div.id = 'typing-' + Date.now();
    
    div.innerHTML = `
      <div class="message-avatar">👿</div>
      <div class="message-content">
        <div class="message-bubble">
          <div class="typing-indicator">
            <span></span><span></span><span></span>
          </div>
        </div>
      </div>
    `;
    
    elements.messages.appendChild(div);
    scrollToBottom();
    
    return div.id;
  }

  function removeTyping(id) {
    if (id) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
  }

  function copyMessage(msgDiv) {
    const bubble = msgDiv.querySelector('.message-bubble');
    if (!bubble) return;
    
    const text = bubble.innerText;
    
    navigator.clipboard.writeText(text).then(() => {
      showToast('success', 'Copied!', 'Message copied to clipboard');
    }).catch(err => {
      console.error('Copy failed:', err);
      showToast('error', 'Copy Failed', 'Could not copy to clipboard');
    });
  }

  function regenerateMessage(msgDiv) {
    if (!canSend()) return;
    
    const prevMsg = msgDiv.previousElementSibling;
    if (prevMsg && prevMsg.classList.contains('user')) {
      const userBubble = prevMsg.querySelector('.message-bubble');
      if (!userBubble) return;
      
      const userText = userBubble.innerText;
      
      // Remove assistant message
      msgDiv.remove();
      
      // Remove from history
      if (state.history.length > 0) {
        state.history.pop();
      }
      
      // Resend
      elements.userInput.value = userText;
      handleInputChange();
      attemptSend();
    }
  }

  function scrollToBottom() {
    if (elements.chatArea) {
      elements.chatArea.scrollTo({
        top: elements.chatArea.scrollHeight,
        behavior: 'smooth'
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FORMATTING
  // ═══════════════════════════════════════════════════════════════════════════

  function formatMarkdown(text) {
    if (!text) return '';
    
    return text
      // Code blocks
      .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code class="language-$1">$2</code></pre>')
      // Inline code
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      // Bold
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      // Italic
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      // Headers
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      // Unordered lists
      .replace(/^\- (.+)$/gm, '<li>$1</li>')
      // Ordered lists
      .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
      // Links
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      // Line breaks
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>');
  }

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODE HANDLING
  // ═══════════════════════════════════════════════════════════════════════════

  function setMode(mode, notify = true) {
    state.mode = mode;
    
    // Update buttons
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    
    // Update indicator
    if (elements.modeIndicator) {
      elements.modeIndicator.textContent = 'Mode: ' + mode.charAt(0).toUpperCase() + mode.slice(1);
    }
    
    if (notify) {
      const icons = {
        chat: '💬', story: '📖', code: '💻', study: '📚',
        planner: '📋', image: '🎨', translate: '🌍', analyze: '🔍'
      };
      showToast('info', 'Mode Changed', `${icons[mode] || ''} ${mode.charAt(0).toUpperCase() + mode.slice(1)} mode`);
    }
    
    saveState();
  }

  async function detectMode(message) {
    try {
      const response = await fetch(CONFIG.apiUrl + '/api/detect-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.substring(0, 500) })
      });
      
      const data = await response.json();
      return data.mode || 'chat';
      
    } catch (error) {
      console.error('Mode detection error:', error);
      return 'chat';
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CHAT MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════

  function newChat() {
    const chatId = Date.now().toString();
    
    state.chats[chatId] = {
      id: chatId,
      title: 'New Chat',
      messages: [],
      mode: state.mode,
      created: Date.now(),
      updated: Date.now()
    };
    
    state.chatId = chatId;
    state.history = [];
    
    if (elements.messages) elements.messages.innerHTML = '';
    if (elements.welcome) elements.welcome.classList.remove('hidden');
    
    elements.sidebar?.classList.remove('open');
    
    saveState();
    renderChatHistory();
    
    elements.userInput?.focus();
    
    showToast('info', 'New Chat', 'Started a new conversation');
  }

  function loadChat(chatId) {
    const chat = state.chats[chatId];
    if (!chat) return;
    
    state.chatId = chatId;
    state.history = chat.messages ? chat.messages.slice() : [];
    
    if (elements.messages) elements.messages.innerHTML = '';
    
    if (elements.welcome) {
      elements.welcome.classList.toggle('hidden', state.history.length > 0);
    }
    
    state.history.forEach(msg => {
      addMessage(msg.role, msg.content, msg.model);
    });
    
    setMode(chat.mode || 'chat', false);
    
    elements.sidebar?.classList.remove('open');
    
    saveState();
    renderChatHistory();
  }

  function saveCurrentChat() {
    if (!state.chatId) {
      newChat();
      return;
    }
    
    const chat = state.chats[state.chatId];
    if (!chat) return;
    
    chat.messages = state.history.map(m => ({
      role: m.role,
      content: m.content,
      model: m.model
    }));
    chat.mode = state.mode;
    chat.updated = Date.now();
    
    // Generate title
    if (chat.messages.length === 2 && chat.title === 'New Chat') {
      generateTitle(chat.id);
    }
    
    saveState();
    renderChatHistory();
  }

  function deleteChat(chatId, event) {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }
    
    const chat = state.chats[chatId];
    const title = chat?.title || 'Chat';
    
    delete state.chats[chatId];
    
    if (state.chatId === chatId) {
      state.chatId = null;
      state.history = [];
      if (elements.messages) elements.messages.innerHTML = '';
      if (elements.welcome) elements.welcome.classList.remove('hidden');
    }
    
    saveState();
    renderChatHistory();
    
    showToast('info', 'Deleted', `"${title}" removed`);
  }

  async function generateTitle(chatId) {
    try {
      const chat = state.chats[chatId];
      if (!chat || !chat.messages || chat.messages.length < 2) return;
      
      const response = await fetch(CONFIG.apiUrl + '/api/generate-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: chat.messages.slice(0, 6) })
      });
      
      const data = await response.json();
      
      if (data.title && data.title !== 'New Conversation') {
        chat.title = data.title;
        saveState();
        renderChatHistory();
      }
    } catch (error) {
      console.error('Title generation error:', error);
    }
  }

  function renderChatHistory() {
    if (!elements.chatHistory) return;
    
    const sortedChats = Object.values(state.chats)
      .sort((a, b) => b.updated - a.updated);
    
    if (sortedChats.length === 0) {
      elements.chatHistory.innerHTML = `
        <div style="text-align: center; padding: 20px; color: var(--text-muted); font-size: 0.875rem;">
          No conversations yet
        </div>
      `;
      return;
    }
    
    elements.chatHistory.innerHTML = sortedChats.map(chat => `
      <div class="chat-item ${chat.id === state.chatId ? 'active' : ''}" data-id="${chat.id}">
        <span class="title">${escapeHtml(chat.title)}</span>
        <button class="delete-btn" data-id="${chat.id}" title="Delete">
          <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2">
            <path d="M18 6L6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>
    `).join('');
    
    // Add click listeners
    elements.chatHistory.querySelectorAll('.chat-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (!e.target.closest('.delete-btn')) {
          loadChat(item.dataset.id);
        }
      });
    });
    
    elements.chatHistory.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        deleteChat(btn.dataset.id, e);
      });
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // API HEALTH MONITORING
  // ═══════════════════════════════════════════════════════════════════════════

  async function checkHealth() {
    try {
      const response = await fetch(CONFIG.apiUrl + '/api/health');
      const data = await response.json();
      
      state.health = {
        status: data.status || 'unknown',
        groq: data.groq,
        activeKeys: data.keys?.active || 0,
        totalKeys: data.keys?.total || 0,
        inCooldown: data.keys?.inCooldown || 0
      };
      
      updateHealthUI();
      
    } catch (error) {
      console.error('Health check error:', error);
      state.health.status = 'offline';
      updateHealthUI();
    }
  }

  function updateHealthUI() {
    const { status, activeKeys, totalKeys, inCooldown } = state.health;
    
    // Update dot
    if (elements.statusDot) {
      elements.statusDot.className = 'status-dot ' + status;
    }
    
    // Update text
    let statusText = 'Checking...';
    
    switch (status) {
      case 'healthy':
        statusText = `${activeKeys}/${totalKeys} Keys`;
        break;
      case 'warning':
        statusText = `${inCooldown} Limited`;
        break;
      case 'degraded':
        statusText = `${activeKeys}/${totalKeys} Active`;
        break;
      case 'critical':
        statusText = 'Keys Exhausted';
        break;
      case 'offline':
        statusText = 'Offline';
        break;
    }
    
    if (elements.statusText) {
      elements.statusText.textContent = statusText;
    }
  }

  async function resetKeys() {
    const btn = elements.resetBtn;
    
    if (btn && btn.classList.contains('loading')) return;
    
    if (btn) btn.classList.add('loading');
    
    try {
      const response = await fetch(CONFIG.apiUrl + '/api/reset-keys', {
        method: 'POST'
      });
      
      const data = await response.json();
      
      if (data.success) {
        showToast('success', 'Keys Reset', `${data.message}. Active: ${data.activeKeys}/${data.totalKeys}`);
        await checkHealth();
      } else {
        throw new Error(data.error || 'Reset failed');
      }
      
    } catch (error) {
      console.error('Reset error:', error);
      showToast('error', 'Reset Failed', error.message || 'Could not reset keys');
    }
    
    if (btn) btn.classList.remove('loading');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // THEME
  // ═══════════════════════════════════════════════════════════════════════════

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    
    // Update theme buttons
    document.querySelectorAll('.theme-option').forEach(opt => {
      opt.classList.toggle('active', opt.dataset.theme === theme);
    });
    
    // Refresh particles for new theme colors
    setupParticles();
    
    saveState();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODALS
  // ═══════════════════════════════════════════════════════════════════════════

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('open');
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('open');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TOAST NOTIFICATIONS
  // ═══════════════════════════════════════════════════════════════════════════

  function showToast(type, title, message) {
    if (!elements.toastContainer) {
      console.log(`Toast [${type}]: ${title} - ${message}`);
      return;
    }
    
    const icons = {
      success: '✅',
      error: '❌',
      warning: '⚠️',
      info: '💡'
    };
    
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    
    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || '💡'}</span>
      <div class="toast-content">
        <div class="toast-title">${escapeHtml(title)}</div>
        ${message ? `<div class="toast-message">${escapeHtml(message)}</div>` : ''}
      </div>
      <button class="toast-close">
        <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2">
          <path d="M18 6L6 18M6 6l12 12"/>
        </svg>
      </button>
    `;
    
    toast.querySelector('.toast-close').addEventListener('click', () => removeToast(toast));
    
    elements.toastContainer.appendChild(toast);
    
    setTimeout(() => removeToast(toast), CONFIG.toastDuration);
    
    return toast;
  }

  function removeToast(toast) {
    if (!toast || !toast.parentNode) return;
    
    toast.classList.add('out');
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VOICE INPUT
  // ═══════════════════════════════════════════════════════════════════════════

  function toggleVoice() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      showToast('error', 'Not Supported', 'Voice input is not available in this browser');
      return;
    }
    
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  function startRecording() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    
    recognition.onstart = () => {
      isRecording = true;
      elements.voiceBtn?.classList.add('recording');
      showToast('info', 'Listening...', 'Speak now');
    };
    
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      
      if (elements.userInput) {
        elements.userInput.value = transcript;
        handleInputChange();
      }
    };
    
    recognition.onend = () => {
      stopRecording();
    };
    
    recognition.onerror = (event) => {
      console.error('Speech error:', event.error);
      stopRecording();
      showToast('error', 'Voice Error', `Recognition failed: ${event.error}`);
    };
    
    recognition.start();
  }

  function stopRecording() {
    isRecording = false;
    elements.voiceBtn?.classList.remove('recording');
    
    if (recognition) {
      recognition.stop();
      recognition = null;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SOUND
  // ═══════════════════════════════════════════════════════════════════════════

  function playSound() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      
      const ctx = new AudioContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      oscillator.frequency.value = 880;
      oscillator.type = 'sine';
      gainNode.gain.value = 0.1;
      
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.15);
    } catch (e) {
      // Sound not available
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SETTINGS
  // ═══════════════════════════════════════════════════════════════════════════

  function initializeSettings() {
    const autoDetect = document.getElementById('autoDetect');
    if (autoDetect) autoDetect.checked = state.autoDetect;
    
    const preferredModel = document.getElementById('preferredModel');
    if (preferredModel) preferredModel.value = state.settings.preferredModel;
    
    const temperature = document.getElementById('temperature');
    const tempValue = document.getElementById('tempValue');
    if (temperature && tempValue) {
      temperature.value = state.settings.temperature;
      tempValue.textContent = state.settings.temperature.toFixed(1);
    }
    
    const maxTokens = document.getElementById('maxTokens');
    const tokensValue = document.getElementById('tokensValue');
    if (maxTokens && tokensValue) {
      maxTokens.value = state.settings.maxTokens;
      tokensValue.textContent = state.settings.maxTokens;
    }
    
    const autoScroll = document.getElementById('autoScroll');
    if (autoScroll) autoScroll.checked = state.settings.autoScroll;
    
    const soundEnabled = document.getElementById('soundEnabled');
    if (soundEnabled) soundEnabled.checked = state.settings.sound;
  }

  async function loadModels() {
    try {
      const response = await fetch(CONFIG.apiUrl + '/api/models');
      const data = await response.json();
      
      const select = document.getElementById('preferredModel');
      if (!select || !data.models) return;
      
      // Clear existing options except first
      while (select.options.length > 1) {
        select.remove(1);
      }
      
      data.models.forEach(model => {
        const option = document.createElement('option');
        option.value = model.id;
        option.textContent = `${model.name} (${model.speed})`;
        select.appendChild(option);
      });
      
      select.value = state.settings.preferredModel;
      
    } catch (error) {
      console.error('Failed to load models:', error);
    }
  }

  async function loadStats() {
    if (!elements.statsContent) return;
    
    elements.statsContent.innerHTML = '<p style="text-align:center;">Loading...</p>';
    
    try {
      const response = await fetch(CONFIG.apiUrl + '/api/stats');
      const stats = await response.json();
      
      // Build keys HTML
      let keysHtml = '<div class="key-health-list">';
      
      if (stats.keys && stats.keys.health) {
        stats.keys.health.forEach(key => {
          let statusClass = 'active';
          let statusText = 'Active';
          
          if (!key.active) {
            statusClass = 'inactive';
            statusText = 'Inactive';
          } else if (key.inCooldown) {
            statusClass = 'cooldown';
            statusText = `Cooldown (${key.cooldownRemaining}s)`;
          }
          
          keysHtml += `
            <div class="key-item ${statusClass}">
              <div class="key-info">
                <span class="key-name">Key #${key.id}</span>
                <span class="key-stats">${key.successes}✓ / ${key.failures}✗ (${key.successRate})</span>
              </div>
              <span class="key-status ${statusClass}">${statusText}</span>
            </div>
          `;
        });
      }
      
      keysHtml += '</div>';
      
      // Build model usage HTML
      let modelsHtml = '';
      if (stats.models) {
        Object.entries(stats.models).forEach(([id, data]) => {
          if (data.requests > 0) {
            modelsHtml += `
              <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-color);">
                <span>${data.name || id}</span>
                <span style="color:var(--accent-primary);">${data.successes}/${data.requests}</span>
              </div>
            `;
          }
        });
      }
      
      if (!modelsHtml) {
        modelsHtml = '<p style="color:var(--text-muted);text-align:center;">No usage data yet</p>';
      }
      
      elements.statsContent.innerHTML = `
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-value">${stats.requests?.total || 0}</div>
            <div class="stat-label">Total Requests</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.requests?.successRate || '100%'}</div>
            <div class="stat-label">Success Rate</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.keys?.active || 0}/${stats.keys?.total || 0}</div>
            <div class="stat-label">Active Keys</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.server?.uptimeFormatted || '0s'}</div>
            <div class="stat-label">Uptime</div>
          </div>
        </div>
        
        <h3 style="margin:24px 0 12px;color:var(--text-accent);">🔑 API Keys Health</h3>
        ${keysHtml}
        
        <button class="btn-primary" style="margin-top:20px;width:100%;" id="statsResetBtn">
          🔄 Reset All Keys
        </button>
        
        <h3 style="margin:24px 0 12px;color:var(--text-accent);">📊 Model Usage</h3>
        ${modelsHtml}
      `;
      
      // Add reset button listener
      document.getElementById('statsResetBtn')?.addEventListener('click', async () => {
        await resetKeys();
        setTimeout(loadStats, 500);
      });
      
    } catch (error) {
      console.error('Stats load error:', error);
      elements.statsContent.innerHTML = `
        <div style="text-align:center;color:var(--error);padding:20px;">
          <p>Failed to load stats</p>
          <p style="font-size:0.875rem;color:var(--text-muted);">${error.message}</p>
        </div>
      `;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STATE PERSISTENCE
  // ═══════════════════════════════════════════════════════════════════════════

  function saveState() {
    try {
      const data = {
        mode: state.mode,
        chatId: state.chatId,
        chats: state.chats,
        autoDetect: state.autoDetect,
        theme: state.theme,
        settings: state.settings,
        version: CONFIG.version
      };
      
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(data));
    } catch (error) {
      console.error('Save state error:', error);
    }
  }

  function loadState() {
    try {
      const dataStr = localStorage.getItem(CONFIG.storageKey);
      
      if (dataStr) {
        const data = JSON.parse(dataStr);
        
        state.mode = data.mode || 'chat';
        state.chatId = data.chatId || null;
        state.chats = data.chats || {};
        state.autoDetect = data.autoDetect || false;
        state.theme = data.theme || 'inferno';
        
        if (data.settings) {
          state.settings = { ...state.settings, ...data.settings };
        }
        
        // Load current chat history
        if (state.chatId && state.chats[state.chatId]) {
          state.history = state.chats[state.chatId].messages || [];
        }
      }
    } catch (error) {
      console.error('Load state error:', error);
    }
  }

  function clearAllData() {
    if (confirm('Are you sure you want to clear all data? This cannot be undone.')) {
      localStorage.removeItem(CONFIG.storageKey);
      showToast('info', 'Data Cleared', 'Reloading...');
      setTimeout(() => window.location.reload(), 1000);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GLOBAL FUNCTIONS
  // ═══════════════════════════════════════════════════════════════════════════

  window.loadChat = loadChat;
  window.deleteChat = deleteChat;
  window.resetKeys = resetKeys;

  // ═══════════════════════════════════════════════════════════════════════════
  // START APPLICATION
  // ═══════════════════════════════════════════════════════════════════════════

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
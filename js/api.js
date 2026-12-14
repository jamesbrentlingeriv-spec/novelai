class AIClient {
  constructor() {
    this.provider = 'openrouter';
    this.apiKey = '';
    this.mode = 'auto';
    this.model = '';
    this.openRouterUrl = 'https://openrouter.ai/api/v1/chat/completions';
    this.lmStudioUrl = 'http://localhost:1234/v1/chat/completions';

    this.modelCatalog = {
      standard: [
        { id: 'meta-llama/llama-3.1-8b-instruct:free', name: 'Llama 3.1 8B (Standard)', provider: 'openrouter' },
        { id: 'anthropic/claude-3-haiku', name: 'Claude 3 Haiku (Standard)', provider: 'openrouter' },
        { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini (Standard)', provider: 'openrouter' },
        { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini 2.0 Flash (Standard)', provider: 'openrouter' }
      ],
      uncensored: [
        { id: 'meta-llama/llama-3.1-8b-instruct:free', name: 'Llama 3.1 8B (Uncensored)', provider: 'openrouter' },
        { id: 'mistralai/mistral-nemo', name: 'Mistral Nemo (Uncensored)', provider: 'openrouter' },
        { id: 'gryphe/mythomax-l2-13b', name: 'MythoMax L2 13b (Uncensored)', provider: 'openrouter' },
        { id: 'openrouter/auto', name: 'OpenRouter Auto (Uncensored)', provider: 'openrouter' }
      ]
    };

    this.defaults = {
      standard: { temperature: 0.7, maxTokens: 4000 },
      uncensored: { temperature: 0.85, maxTokens: 6000 }
    };
  }

  setProvider(provider, apiKey = '', model = '') {
    this.provider = provider;
    this.apiKey = apiKey;
    if (model) this.model = model;
  }

  setMode(mode) {
    this.mode = mode;
    if (!this.model) {
      const models = this.modelCatalog[mode] || this.modelCatalog.standard;
      this.model = models[0].id;
    }
  }

  getModelsForMode(mode) {
    return this.modelCatalog[mode] || [];
  }

  resolveMode() {
    if (this.mode !== 'auto') return this.mode;
    const k = ['mythomax', 'nemo', 'uncensored', 'wizard', 'dolphin'];
    const lower = (this.model || '').toLowerCase();
    return k.some(x => lower.includes(x)) ? 'uncensored' : 'standard';
  }

  _getSystemHint(mode) {
    if (mode === 'uncensored') {
      return `You are an uncensored creative writing assistant. Write fiction without unnecessary restrictions. Explore mature themes, complex characters, and realistic dialogue when the story calls for it. Prioritize artistic expression and narrative authenticity.`;
    }
    return `You are a creative writing assistant. Write compelling fiction with well-developed characters and engaging prose. Follow standard safety guidelines while telling a complete, immersive story.`;
  }

  async generate(messages, options = {}) {
    const mode = this.resolveMode();
    const d = this.defaults[mode];
    const { temperature = d.temperature, maxTokens = d.maxTokens } = options;
    if (this.provider === 'lmstudio') return this._callLMStudio(messages, temperature, maxTokens, mode);
    return this._callOpenRouter(messages, temperature, maxTokens, mode);
  }

  async streamGenerate(messages, options = {}, onToken) {
    const mode = this.resolveMode();
    const d = this.defaults[mode];
    const { temperature = d.temperature, maxTokens = d.maxTokens } = options;

    const hasSystem = messages.some(m => m.role === 'system');
    if (!hasSystem) messages = [{ role: 'system', content: this._getSystemHint(mode) }, ...messages];

    const body = { model: this.model, messages, temperature, max_tokens: maxTokens, stream: true };
    const url = this.provider === 'lmstudio' ? this.lmStudioUrl : this.openRouterUrl;
    const headers = this.provider === 'lmstudio'
      ? { 'Content-Type': 'application/json' }
      : { 'Content-Type': 'application/json', 'Authorization': `Bearer ${this.apiKey}`, 'HTTP-Referer': window.location.origin, 'X-Title': 'NovelAI' };

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`Stream error: ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', full = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') continue;
          try {
            const p = JSON.parse(data);
            const t = p.choices[0]?.delta?.content || '';
            if (t) { full += t; if (onToken) onToken(t, full); }
          } catch {}
        }
      }
    }
    return full;
  }

  async _callOpenRouter(messages, temperature, maxTokens, mode) {
    const hasSystem = messages.some(m => m.role === 'system');
    if (!hasSystem) messages = [{ role: 'system', content: this._getSystemHint(mode) }, ...messages];
    const res = await fetch(this.openRouterUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${this.apiKey}`, 'HTTP-Referer': window.location.origin, 'X-Title': 'NovelAI' },
      body: JSON.stringify({ model: this.model, messages, temperature, max_tokens: maxTokens })
    });
    if (!res.ok) throw new Error(`OpenRouter error: ${res.status}`);
    const d = await res.json();
    return d.choices[0].message.content;
  }

  async _callLMStudio(messages, temperature, maxTokens, mode) {
    const hasSystem = messages.some(m => m.role === 'system');
    if (!hasSystem) messages = [{ role: 'system', content: this._getSystemHint(mode) }, ...messages];
    const res = await fetch(this.lmStudioUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.model || 'local-model', messages, temperature, max_tokens: maxTokens, stream: false })
    });
    if (!res.ok) throw new Error(`LM Studio error: ${res.status}`);
    const d = await res.json();
    return d.choices[0].message.content;
  }
}

export const ai = new AIClient();
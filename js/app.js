import { supabaseSync } from './supabase-client.js';
import { ai } from './api.js';
import { writer } from './writer.js';
import { storage } from './storage.js';
import { sync } from './sync.js';
import { epubExporter, pdfExporter } from './export.js';

export class App {
  constructor() {
    this.ai = ai;
    this.writer = writer;
    this.storage = storage;
    this.sync = sync;
    this.currentNovel = null;
    this.coverFile = null;
    this.init();
  }

  async init() {
    await storage.init();

    supabaseSync.onAuthChange((user, event) => {
      if (user) {
        this.showAppView();
        this.loadNovels();
        this.sync.syncAll();
      } else {
        this.showAuthView();
        this.currentNovel = null;
      }
    });

    const session = await supabaseSync.getSession();
    if (session?.user) {
      supabaseSync.user = session.user;
      this.showAppView();
      this.loadNovels();
      this.sync.syncAll();
    } else {
      this.showAuthView();
    }

    this.bindModeSwitch();
    this.bindModelSelect();
    this.bindProviderSwitch();
    this.bindSettings();
    this.bindCreateNovel();
    this.bindGenerateOutline();
    this.bindWriteAll();
    this.bindCoverUpload();
    this.bindExport();
    this.bindAuthForms();
    this.updateModeBadge();
    this.populateModelSelect();
  }

  showAuthView() {
    document.getElementById('auth-view').classList.remove('hidden');
    document.getElementById('app-view').classList.add('hidden');
  }

  showAppView() {
    document.getElementById('auth-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');
  }

  switchTab(tab) {
    document.getElementById('tab-login').classList.toggle('hidden', tab !== 'login');
    document.getElementById('tab-register').classList.toggle('hidden', tab !== 'register');
  }

  showSection(section) {
    document.getElementById('section-home').classList.add('hidden');
    document.getElementById('section-create').classList.add('hidden');
    document.getElementById('section-writer').classList.add('hidden');
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    document.getElementById(`section-${section}`).classList.remove('hidden');
  }

  bindAuthForms() {
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await supabaseSync.signIn(
          document.getElementById('login-email').value,
          document.getElementById('login-password').value
        );
        this.showAppView();
        this.loadNovels();
        this.sync.syncAll();
      } catch (err) { alert(err.message); }
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await supabaseSync.signUp(
          document.getElementById('register-email').value,
          document.getElementById('register-password').value
        );
        alert('Account created. Check your email to confirm, then sign in.');
      } catch (err) { alert(err.message); }
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      await supabaseSync.signOut();
    });
  }

  async loadNovels() {
    const novels = await storage.getNovels();
    const c = document.getElementById('novels-list');
    c.innerHTML = novels.map(n => `
      <div class="novel-item" onclick="app.openNovel(${n.id})">
        <div class="novel-title">${n.title}</div>
        <div class="novel-meta">${n.genre} • ${n.tone} • ${n.mode}</div>
      </div>
    `).join('');
  }

  async openNovel(id) {
    const novel = await storage.getNovel(id);
    this.currentNovel = novel;
    this.currentNovel.chapters = await storage.getChapters(id);
    this.currentNovel.outline = this.currentNovel.chapters;
    this.sync.setCurrentNovelId(id);

    document.getElementById('novel-title').value = novel.title || '';
    document.getElementById('genre').value = novel.genre || '';
    document.getElementById('tone').value = novel.tone || '';
    document.getElementById('premise').value = novel.premise || '';
    document.getElementById('target-words').value = novel.target_words || 80000;
    document.getElementById('words-per-chapter').value = novel.words_per_chapter || 3000;

    if (novel.cover_url) {
      document.getElementById('cover-preview').src = novel.cover_url;
      document.getElementById('cover-preview').style.display = 'block';
    }

    this.showSection('writer');
    document.getElementById('setup-view').classList.remove('hidden');
    document.getElementById('writer-view').classList.add('hidden');
    this.renderSetup();
  }

  bindModeSwitch() {
    const m = document.getElementById('model-mode');
    const sm = document.getElementById('settings-mode');
    m.addEventListener('change', (e) => { this.ai.setMode(e.target.value); this.populateModelSelect(); this.updateModeBadge(); });
    sm.addEventListener('change', (e) => { this.ai.setMode(e.target.value); document.getElementById('model-mode').value = e.target.value; this.populateModelSelect(); this.updateModeBadge(); });
  }

  bindModelSelect() {
    document.getElementById('model-select').addEventListener('change', (e) => { this.ai.model = e.target.value; this.updateModeBadge(); });
  }

  bindProviderSwitch() {
    document.getElementById('provider').addEventListener('change', (e) => {
      this.ai.provider = e.target.value;
      document.getElementById('settings-provider').value = e.target.value;
      this.populateModelSelect();
    });
  }

  bindSettings() {
    document.getElementById('save-settings').addEventListener('click', () => {
      this.ai.setProvider(
        document.getElementById('settings-provider').value,
        document.getElementById('settings-api-key').value,
        document.getElementById('settings-model').value
      );
      this.ai.setMode(document.getElementById('settings-mode').value);
      document.getElementById('provider').value = document.getElementById('settings-provider').value;
      document.getElementById('model-mode').value = document.getElementById('settings-mode').value;
      document.getElementById('model-select').value = document.getElementById('settings-model').value;
      this.populateModelSelect();
      this.updateModeBadge();
      alert('Settings saved');
    });
  }

  populateModelSelect() {
    const sel = document.getElementById('model-select');
    const mode = this.ai.resolveMode();
    const models = this.ai.getModelsForMode(mode);
    sel.innerHTML = models.map(m => `<option value="${m.id}" ${m.id === this.ai.model ? 'selected' : ''}>${m.name}</option>`).join('');
    if (models.length && !this.ai.model) this.ai.model = models[0].id;
  }

  updateModeBadge() {
    const b = document.getElementById('mode-badge');
    const mode = this.ai.resolveMode();
    b.textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
    b.className = `mode-badge ${mode}`;
  }

  bindCoverUpload() {
    document.getElementById('cover-upload').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f || !f.type.startsWith('image/')) return;
      this.coverFile = f;
      const r = new FileReader();
      r.onload = (ev) => {
        const p = document.getElementById('cover-preview');
        p.src = ev.target.result; p.style.display = 'block';
      };
      r.readAsDataURL(f);
    });
  }

  async generateCover() {
    if (!this.currentNovel) return;
    const prompt = window.prompt('Describe your book cover:');
    if (!prompt) return;

    const btn = event.target;
    btn.textContent = 'Generating...';
    btn.disabled = true;

    try {
      const session = await supabaseSync.getSession();
      const res = await fetch('https://amvtcmajzcjdlidcurro.supabase.co/functions/v1/generate-cover', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ prompt, novelId: this.currentNovel.id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cover generation failed');

      this.currentNovel.cover_url = data.coverUrl;
      await storage.saveNovel(this.currentNovel);
      document.getElementById('cover-preview').src = data.coverUrl;
      document.getElementById('cover-preview').style.display = 'block';

      if (supabaseSync.getUser()) {
        await supabaseSync.pushNovel(this.currentNovel);
      }
    } catch (err) {
      alert('Cover generation failed: ' + err.message);
    } finally {
      btn.textContent = 'Generate AI Cover';
      btn.disabled = false;
    }
  }

  bindCreateNovel() {
    document.getElementById('create-novel').addEventListener('click', async () => {
      const novel = {
        title: document.getElementById('novel-title').value || 'Untitled Novel',
        genre: document.getElementById('genre').value,
        tone: document.getElementById('tone').value,
        premise: document.getElementById('premise').value,
        targetWords: parseInt(document.getElementById('target-words').value) || 80000,
        wordsPerChapter: parseInt(document.getElementById('words-per-chapter').value) || 3000,
        mode: this.ai.resolveMode(),
        cover_url: null,
        outline: [],
        chapters: []
      };
      if (!novel.premise.trim()) { alert('Enter a premise.'); return; }

      const saved = await storage.saveNovel(novel);

      if (this.coverFile && supabaseSync.getUser()) {
        try {
          const publicUrl = await supabaseSync.uploadCover(this.coverFile, saved.id);
          saved.cover_url = publicUrl;
          await storage.saveNovel(saved);
          document.getElementById('cover-preview').src = publicUrl;
        } catch (err) { alert('Cover upload failed: ' + err.message); }
      }

      if (supabaseSync.getUser()) {
        try {
          const pushed = await supabaseSync.pushNovel(saved);
          saved.supabase_id = pushed.id;
          saved.supabase_updated_at = pushed.updated_at;
          await storage.saveNovel(saved);
        } catch (err) { console.warn('Cloud push deferred:', err.message); }
      }

      this.currentNovel = saved;
      this.showSection('writer');
      document.getElementById('setup-view').classList.remove('hidden');
      document.getElementById('writer-view').classList.add('hidden');
      this.renderSetup();
    });
  }

  bindGenerateOutline() {
    document.getElementById('gen-outline').addEventListener('click', async () => {
      if (!this.currentNovel) return;
      const btn = document.getElementById('gen-outline');
      btn.textContent = 'Generating...'; btn.disabled = true;
      try {
        const outline = await this.writer.generateOutline(
          this.currentNovel.genre, this.currentNovel.tone, this.currentNovel.premise,
          this.currentNovel.targetWords, this.currentNovel.mode
        );
        const per = Math.floor(this.currentNovel.targetWords / outline.length);
        outline.forEach(c => c.target_word_count = per);
        this.currentNovel.outline = outline;
        this.currentNovel.chapters = outline.map(c => ({ ...c, content: '', wordCount: 0 }));
        await storage.saveNovel(this.currentNovel);
        this.renderOutline(outline);
        this.renderChapters(this.currentNovel.chapters);
        document.getElementById('outline-progress').textContent = `${outline.length} chapters`;
        document.getElementById('outline-mode').textContent = `Mode: ${this.currentNovel.mode}`;
        document.getElementById('setup-view').classList.add('hidden');
        document.getElementById('writer-view').classList.remove('hidden');
        if (supabaseSync.getUser()) this.sync.syncAll();
      } catch (err) { alert('Outline error: ' + err.message); }
      finally { btn.textContent = 'Generate Outline'; btn.disabled = false; }
    });
  }

  bindWriteAll() {
    document.getElementById('write-all').addEventListener('click', async () => {
      if (!this.currentNovel || !this.currentNovel.outline.length) return;
      const btn = document.getElementById('write-all');
      btn.textContent = 'Writing novel...'; btn.disabled = true;
      try {
        const chapters = await this.writer.writeNovel(
          this.currentNovel, this.currentNovel.mode,
          async (written, cur, total) => {
            document.getElementById('write-status').textContent = `Chapter ${cur} of ${total}`;
            this.currentNovel.chapters[cur - 1] = written;
            this.renderChapters(this.currentNovel.chapters);
            await storage.saveChapter(this.currentNovel.id, cur - 1, written);
          }
        );
        this.currentNovel.chapters = chapters;
        this.renderChapters(chapters);
        await storage.saveNovel(this.currentNovel);
        if (supabaseSync.getUser()) this.sync.syncAll();
      } catch (err) { alert('Write error: ' + err.message); }
      finally { btn.textContent = 'Write Full Novel'; btn.disabled = false; document.getElementById('write-status').textContent = ''; }
    });
  }

  bindExport() {
    document.getElementById('export-epub').addEventListener('click', async () => {
      if (!this.currentNovel || !this.currentNovel.chapters.length) return;
      await epubExporter.export(this.currentNovel, this.currentNovel.chapters, this.currentNovel.cover_url);
    });
    document.getElementById('export-pdf').addEventListener('click', async () => {
      if (!this.currentNovel || !this.currentNovel.chapters.length) return;
      await pdfExporter.export(this.currentNovel, this.currentNovel.chapters, this.currentNovel.cover_url);
    });
  }

  renderSetup() {
    const s = document.getElementById('setup-summary');
    s.textContent = `${this.currentNovel.title} — ${this.currentNovel.genre}, ${this.currentNovel.tone}. Target: ${this.currentNovel.targetWords} words. Mode: ${this.currentNovel.mode}.`;
  }

  renderOutline(outline) {
    const c = document.getElementById('outline-list');
    c.innerHTML = outline.map((c, i) => `
      <div class="outline-item">
        <h4>Chapter ${i + 1}: ${c.title}</h4>
        <p>${c.summary}</p>
        <span class="chapter-target">Target: ${c.target_word_count} words</span>
      </div>
    `).join('');
  }

  renderChapters(chapters) {
    const container = document.getElementById('chapters-view');
    const total = chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);
    const target = this.currentNovel?.targetWords || 0;
    const pct = target ? Math.min(100, (total / target) * 100) : 0;

    let html = `
      <div class="novel-progress">
        <div class="progress-label">Novel Progress</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="progress-text">${total.toLocaleString()} / ${target.toLocaleString()} words</div>
      </div>
    `;

    html += chapters.map((c, i) => {
      const cpct = c.target_word_count ? Math.min(100, (c.wordCount / c.target_word_count) * 100) : 0;
      return `
        <div class="chapter-card">
          <div class="chapter-header">
            <div class="chapter-title">Chapter ${i + 1}: ${c.title}</div>
            <div class="chapter-meta">${c.wordCount} words • ${c.mode} mode</div>
          </div>
          <div class="chapter-progress">
            <div class="progress-bar small"><div class="progress-fill" style="width:${cpct}%"></div></div>
            <span class="progress-text">${c.wordCount} / ${c.target_word_count} words</span>
          </div>
          <div class="chapter-content" id="chapter-content-${i}">${c.content || '<em>Not written yet</em>'}</div>
          <div class="chapter-actions">
            <button class="btn btn-secondary btn-sm" onclick="app.editChapter(${i})">Edit</button>
            <button class="btn ${c.content ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="app.streamChapter(${i})">
              ${c.content ? 'Continue Writing' : 'Write Chapter'}
            </button>
          </div>
          <div class="chapter-editor" id="chapter-editor-${i}" style="display:none;">
            <textarea id="edit-textarea-${i}" rows="10">${c.content || ''}</textarea>
            <div style="margin-top:0.5rem;">
              <button class="btn btn-primary btn-sm" onclick="app.saveChapter(${i})">Save</button>
              <button class="btn btn-secondary btn-sm" onclick="app.cancelEdit(${i})">Cancel</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
    container.innerHTML = html;
  }

  editChapter(i) {
    document.getElementById(`chapter-editor-${i}`).style.display = 'block';
    document.getElementById(`chapter-content-${i}`).style.display = 'none';
  }

  cancelEdit(i) {
    document.getElementById(`chapter-editor-${i}`).style.display = 'none';
    document.getElementById(`chapter-content-${i}`).style.display = 'block';
  }

  async saveChapter(i) {
    const t = document.getElementById(`edit-textarea-${i}`);
    const c = this.currentNovel.chapters[i];
    c.content = t.value;
    c.wordCount = this.writer.countWords(c.content);
    c.updatedAt = Date.now();
    await storage.saveChapter(this.currentNovel.id, i, c);
    if (supabaseSync.getUser()) this.sync.syncAll();
    this.renderChapters(this.currentNovel.chapters);
    this.cancelEdit(i);
  }

  async streamChapter(i) {
    const ch = this.currentNovel.outline[i];
    const prev = this.currentNovel.chapters.slice(0, i);
    const div = document.getElementById(`chapter-content-${i}`);
    div.textContent = ''; div.style.display = 'block';
    document.getElementById(`chapter-editor-${i}`).style.display = 'none';

    let full = '';
    const written = await this.writer.generateChapter(
      ch, prev, this.currentNovel.premise, this.currentNovel.mode,
      (token, acc) => { full = acc; div.textContent = acc; div.scrollTop = div.scrollHeight; }
    );
    this.currentNovel.chapters[i] = written;
    await storage.saveChapter(this.currentNovel.id, i, written);
    if (supabaseSync.getUser()) this.sync.syncAll();
    this.renderChapters(this.currentNovel.chapters);
    await storage.saveNovel(this.currentNovel);
  }
}

export const app = new App();
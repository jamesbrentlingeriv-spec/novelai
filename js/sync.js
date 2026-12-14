import { supabaseSync } from './supabase-client.js';
import { storage } from './storage.js';

class SyncManager {
  constructor() {
    this.supabase = supabaseSync;
    this.storage = storage;
    this.online = navigator.onLine;
    window.addEventListener('online', () => { this.online = true; this.syncAll(); });
    window.addEventListener('offline', () => { this.online = false; });
  }

  async syncAll() {
    if (!this.online || !this.supabase.getUser()) return;
    try {
      const remoteNovels = await this.supabase.pullNovels();
      const localNovels = await this.storage.getNovels();

      for (const rn of remoteNovels) {
        const local = localNovels.find(l => l.supabase_id === rn.id);
        if (!local || new Date(rn.updated_at) > new Date(local.updatedAt || 0)) {
          await this.storage.saveNovel({
            ...rn,
            supabase_id: rn.id,
            id: local?.id,
            title: rn.title,
            genre: rn.genre,
            tone: rn.tone,
            premise: rn.premise,
            targetWords: rn.target_words,
            wordsPerChapter: rn.words_per_chapter,
            mode: rn.mode,
            cover_url: rn.cover_url,
            updatedAt: new Date(rn.updated_at).getTime()
          });
        }
      }

      for (const ln of localNovels) {
        if (!ln.supabase_id || new Date(ln.updatedAt || 0) > new Date(ln.supabase_updated_at || 0)) {
          const pushed = await this.supabase.pushNovel(ln);
          ln.supabase_id = pushed.id;
          ln.supabase_updated_at = pushed.updated_at;
          await this.storage.saveNovel(ln);
        }
      }

      if (this.currentNovelId) await this.syncChapters(this.currentNovelId);
    } catch (err) {
      console.warn('Sync error:', err.message);
    }
  }

  async syncChapters(localNovelId) {
    const novel = await this.storage.getNovel(localNovelId);
    if (!novel || !novel.supabase_id) return;

    const remoteChapters = await this.supabase.pullChapters(novel.supabase_id);
    const localChapters = await this.storage.getChapters(localNovelId);

    for (const rc of remoteChapters) {
      const local = localChapters.find(l => l.supabase_id === rc.id);
      if (!local || new Date(rc.updated_at) > new Date(local.updatedAt || 0)) {
        await this.storage.saveChapter(localNovelId, rc.chapter_index, {
          ...rc,
          supabase_id: rc.id,
          novel_supabase_id: rc.novel_id,
          id: local?.id,
          chapterIndex: rc.chapter_index,
          title: rc.title,
          summary: rc.summary,
          target_word_count: rc.target_word_count,
          content: rc.content,
          wordCount: rc.word_count,
          mode: rc.mode,
          updatedAt: new Date(rc.updated_at).getTime()
        });
      }
    }

    for (const lc of localChapters) {
      if (!lc.supabase_id || new Date(lc.updatedAt || 0) > new Date(lc.supabase_updated_at || 0)) {
        const pushed = await this.supabase.pushChapter({ ...lc, novel_supabase_id: novel.supabase_id });
        lc.supabase_id = pushed.id;
        lc.novel_supabase_id = pushed.novel_id;
        lc.supabase_updated_at = pushed.updated_at;
        await this.storage.saveChapter(localNovelId, lc.chapterIndex, lc);
      }
    }
  }

  setCurrentNovelId(id) {
    this.currentNovelId = id;
  }
}

export const sync = new SyncManager();
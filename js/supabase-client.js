import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://amvtcmajzcjdlidcurro.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_iB1SAlU-BO_A8Ppel6ESnw_lDOArBt6';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export class SupabaseSync {
  constructor() {
    this.user = null;
  }

  async signUp(email, password) {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    return data;
  }

  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    this.user = data.user;
    return data;
  }

  async signOut() {
    await supabase.auth.signOut();
    this.user = null;
  }

  onAuthChange(callback) {
    return supabase.auth.onAuthStateChange((event, session) => {
      this.user = session?.user ?? null;
      callback(this.user, event);
    });
  }

  getUser() {
    return this.user;
  }

  async getSession() {
    const { data } = await supabase.auth.getSession();
    return data.session;
  }

  async pushNovel(novel) {
    const payload = {
      id: novel.supabase_id,
      user_id: this.user.id,
      title: novel.title,
      genre: novel.genre,
      tone: novel.tone,
      premise: novel.premise,
      target_words: novel.targetWords,
      words_per_chapter: novel.wordsPerChapter,
      mode: novel.mode,
      cover_url: novel.cover_url,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase.from('novels').upsert(payload, { onConflict: 'id' }).select().single();
    if (error) throw error;
    return data;
  }

  async pullNovels() {
    const { data, error } = await supabase.from('novels').select('*').order('updated_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async deleteNovel(supabaseId) {
    const { error } = await supabase.from('novels').delete().eq('id', supabaseId);
    if (error) throw error;
  }

  async pushChapter(chapter) {
    const payload = {
      id: chapter.supabase_id,
      novel_id: chapter.novel_supabase_id,
      chapter_index: chapter.chapterIndex,
      title: chapter.title,
      summary: chapter.summary,
      target_word_count: chapter.target_word_count,
      content: chapter.content,
      word_count: chapter.wordCount,
      mode: chapter.mode,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase.from('chapters').upsert(payload, { onConflict: 'id' }).select().single();
    if (error) throw error;
    return data;
  }

  async pullChapters(novelSupabaseId) {
    const { data, error } = await supabase.from('chapters').select('*').eq('novel_id', novelSupabaseId).order('chapter_index', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async uploadCover(file, novelId) {
    const fileExt = file.name.split('.').pop();
    const fileName = `covers/${novelId}/${Date.now()}.${fileExt}`;
    const { error } = await supabase.storage.from('novel-covers').upload(fileName, file, { cacheControl: '3600', upsert: false });
    if (error) throw error;
    const { data } = supabase.storage.from('novel-covers').getPublicUrl(fileName);
    return data.publicUrl;
  }
}

export const supabaseSync = new SupabaseSync();

import { ai } from './api.js';
import { storage } from './storage.js';

class NovelWriter {
  constructor(ai, storage) {
    this.ai = ai;
    this.storage = storage;
    this.onProgress = null;
    this.onToken = null;
  }

  countWords(text) {
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  async generateOutline(genre, tone, premise, targetWords, mode) {
    const m = mode || this.ai.resolveMode();
    const hint = m === 'uncensored'
      ? 'You may include mature themes, complex relationships, and realistic adult content appropriate to the genre.'
      : 'Keep content appropriate for a general audience while maintaining emotional depth.';

    const system = `You are an expert novelist. Create a detailed chapter-by-chapter outline.
Genre: ${genre}
Tone: ${tone}
Target total word count: ${targetWords}
${hint}

Return a JSON array of chapters. Each chapter needs: title, summary, target_word_count.`;

    const res = await this.ai.generate([
      { role: 'system', content: system },
      { role: 'user', content: 'Generate the novel outline now.' }
    ]);

    const match = res.match(/\[[\s\S]*\]/);
    return match ? JSON.parse(match[0]) : [];
  }

  async generateChapter(chapter, prevChapters, novelContext, mode, onToken) {
    const m = mode || this.ai.resolveMode();
    const prev = prevChapters.slice(-3).map((c, i) => `Chapter ${i + 1}: ${c.title}\n${c.content.slice(-1500)}`).join('\n\n');

    const instr = m === 'uncensored'
      ? 'Write without unnecessary creative restrictions. Include mature themes, realistic dialogue, and complex adult situations when the story demands them. Prioritize narrative authenticity.'
      : 'Write compelling fiction appropriate for a general audience. Focus on emotional depth, character development, and engaging prose.';

    const system = `You are writing a novel. Continue the story.
Novel context: ${novelContext}
Current chapter: ${chapter.title}
Chapter summary: ${chapter.summary}
Target word count: ${chapter.target_word_count}
Mode: ${m}

${instr}

Previous chapters (context only):
${prev}

Write the full chapter now. Aim for approximately the target word count. Write in a compelling, literary style.`;

    const content = await this.ai.streamGenerate([
      { role: 'system', content: system },
      { role: 'user', content: `Write Chapter: ${chapter.title}` }
    ], { maxTokens: 10000 }, onToken);

    return { ...chapter, content, wordCount: this.countWords(content), mode: m, updatedAt: Date.now() };
  }

  async writeNovel(novel, mode, onChapterComplete) {
    const chapters = [];
    for (let i = 0; i < novel.outline.length; i++) {
      const ch = novel.outline[i];
      const prev = chapters.slice(-3);
      const written = await this.generateChapter(ch, prev, novel.premise, mode);
      chapters.push(written);
      await this.storage.saveChapter(novel.id, i, written);
      if (onChapterComplete) onChapterComplete(written, i + 1, novel.outline.length);
      if (this.onProgress) this.onProgress(written, i + 1, novel.outline.length);
    }
    return chapters;
  }
}

export const writer = new NovelWriter(ai, storage);
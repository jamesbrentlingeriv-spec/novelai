class Storage {
  constructor() { this.db = null; }

  init() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('NovelAI', 2);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('novels')) {
          const s = db.createObjectStore('novels', { keyPath: 'id', autoIncrement: true });
          s.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('chapters')) {
          const s = db.createObjectStore('chapters', { keyPath: 'id', autoIncrement: true });
          s.createIndex('novelId', 'novelId', { unique: false });
        }
      };
      req.onsuccess = () => { this.db = req.result; resolve(); };
      req.onerror = () => reject(req.error);
    });
  }

  async saveNovel(novel) {
    const tx = this.db.transaction('novels', 'readwrite');
    const store = tx.objectStore('novels');
    novel.updatedAt = Date.now();
    if (novel.id === undefined) {
      const id = await store.add(novel);
      novel.id = id;
    } else {
      await store.put(novel);
    }
    await tx.complete;
    return novel;
  }

  async getNovels() {
    const tx = this.db.transaction('novels', 'readonly');
    const all = await tx.objectStore('novels').getAll();
    const arr = Array.isArray(all) ? all : [];
    return arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  async getNovel(id) {
    const tx = this.db.transaction('novels', 'readonly');
    return tx.objectStore('novels').get(id);
  }

  async deleteNovel(id) {
    const tx = this.db.transaction(['novels', 'chapters'], 'readwrite');
    tx.objectStore('novels').delete(id);
    const ch = tx.objectStore('chapters');
    const idx = ch.index('novelId');
    const ids = await idx.getAllKeys(IDBKeyRange.only(id));
    ids.forEach(i => ch.delete(i));
    await tx.complete;
  }

  async saveChapter(novelId, chapterIndex, chapter) {
    const tx = this.db.transaction('chapters', 'readwrite');
    const store = tx.objectStore('chapters');
    chapter.novelId = novelId;
    chapter.chapterIndex = chapterIndex;
    chapter.updatedAt = Date.now();
    await store.put(chapter);
    await tx.complete;
  }

  async getChapters(novelId) {
    const tx = this.db.transaction('chapters', 'readonly');
    const store = tx.objectStore('chapters');
    const idx = store.index('novelId');
    const all = await idx.getAll(IDBKeyRange.only(novelId));
    const arr = Array.isArray(all) ? all : [];
    return arr.sort((a, b) => a.chapterIndex - b.chapterIndex);
  }
}

export const storage = new Storage();
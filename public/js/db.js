/**
 * DailyTrackerOS — Local IndexedDB Storage Layer (zero dependencies)
 * Mirrors & persists all structured stores on-device:
 *   events, objectives, reflections, resources, chat, sessions, kv
 * Automatically migrates legacy localStorage keys once so no user data is lost.
 */
(function () {
  const DB_NAME = 'dailytracker_os_db';
  const DB_VERSION = 1;
  const STORES = ['events', 'objectives', 'reflections', 'resources', 'chat', 'sessions', 'kv'];

  class OSStore {
    constructor() {
      this.db = null;
      this.ready = this._open();
    }

    _open() {
      return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) {
          console.warn('[OSStore] IndexedDB unavailable, falling back to localStorage');
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('events')) {
            const s = db.createObjectStore('events', { keyPath: 'id' });
            s.createIndex('date', 'date', { unique: false });
          }
          if (!db.objectStoreNames.contains('objectives')) {
            const s = db.createObjectStore('objectives', { keyPath: 'id' });
            s.createIndex('date', 'date', { unique: false });
            s.createIndex('horizon', 'horizon', { unique: false });
          }
          if (!db.objectStoreNames.contains('reflections')) {
            db.createObjectStore('reflections', { keyPath: 'date' });
          }
          if (!db.objectStoreNames.contains('resources')) {
            const s = db.createObjectStore('resources', { keyPath: 'id' });
            s.createIndex('goalId', 'goalId', { unique: false });
          }
          if (!db.objectStoreNames.contains('chat')) {
            const s = db.createObjectStore('chat', { keyPath: 'id' });
            s.createIndex('ts', 'ts', { unique: false });
          }
          if (!db.objectStoreNames.contains('sessions')) {
            const s = db.createObjectStore('sessions', { keyPath: 'id' });
            s.createIndex('date', 'date', { unique: false });
          }
          if (!db.objectStoreNames.contains('kv')) {
            db.createObjectStore('kv', { keyPath: 'key' });
          }
        };
        req.onsuccess = (e) => {
          this.db = e.target.result;
          this._migrateLegacy().finally(() => resolve(this.db));
        };
        req.onerror = () => {
          console.error('[OSStore] IndexedDB open failed:', req.error);
          resolve(null);
        };
      });
    }

    async _migrateLegacy() {
      try {
        const migrated = await this.getKV('legacy_migrated_v1');
        if (migrated) return;
        const snapshot = {};
        [
          'daily_tracker_data_v1',
          'daily_tracker_data_v1_tasks',
          'daily_tracker_data_v1_settings',
          'pytron_goals'
        ].forEach((k) => {
          const val = localStorage.getItem(k);
          if (val) snapshot[k] = val;
        });
        if (Object.keys(snapshot).length > 0) {
          await this.setKV('legacy_snapshot', snapshot);
        }
        await this.setKV('legacy_migrated_v1', new Date().toISOString());
      } catch (err) {
        console.warn('[OSStore] Legacy migration skipped:', err);
      }
    }

    _tx(storeName, mode = 'readonly') {
      return this.db.transaction(storeName, mode).objectStore(storeName);
    }

    async getAll(storeName) {
      await this.ready;
      if (!this.db) {
        try {
          return JSON.parse(localStorage.getItem(`os_fb_${storeName}`) || '[]');
        } catch {
          return [];
        }
      }
      return new Promise((resolve) => {
        const req = this._tx(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
    }

    async put(storeName, record) {
      await this.ready;
      if (!this.db) {
        const list = await this.getAll(storeName);
        const key = storeName === 'reflections' ? 'date' : storeName === 'kv' ? 'key' : 'id';
        const idx = list.findIndex((r) => r[key] === record[key]);
        if (idx >= 0) list[idx] = record;
        else list.push(record);
        localStorage.setItem(`os_fb_${storeName}`, JSON.stringify(list));
        return record;
      }
      return new Promise((resolve, reject) => {
        const req = this._tx(storeName, 'readwrite').put(record);
        req.onsuccess = () => resolve(record);
        req.onerror = () => reject(req.error);
      });
    }

    async delete(storeName, key) {
      await this.ready;
      if (!this.db) {
        const list = await this.getAll(storeName);
        const keyField = storeName === 'reflections' ? 'date' : storeName === 'kv' ? 'key' : 'id';
        const next = list.filter((r) => r[keyField] !== key);
        localStorage.setItem(`os_fb_${storeName}`, JSON.stringify(next));
        return true;
      }
      return new Promise((resolve, reject) => {
        const req = this._tx(storeName, 'readwrite').delete(key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    }

    async clear(storeName) {
      await this.ready;
      if (!this.db) {
        localStorage.removeItem(`os_fb_${storeName}`);
        return true;
      }
      return new Promise((resolve, reject) => {
        const req = this._tx(storeName, 'readwrite').clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    }

    async getKV(key, fallback = null) {
      await this.ready;
      if (!this.db) {
        const raw = localStorage.getItem(`os_kv_${key}`);
        return raw ? JSON.parse(raw) : fallback;
      }
      return new Promise((resolve) => {
        const req = this._tx('kv').get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : fallback);
        req.onerror = () => resolve(fallback);
      });
    }

    async setKV(key, value) {
      await this.ready;
      if (!this.db) {
        localStorage.setItem(`os_kv_${key}`, JSON.stringify(value));
        return value;
      }
      return this.put('kv', { key, value });
    }

    async exportAll() {
      await this.ready;
      const out = {
        app: 'DailyTrackerOS',
        version: 2,
        exportedAt: new Date().toISOString(),
        localStorage: {
          data: window.app ? window.app.data : {},
          tasks: window.app ? window.app.tasks : [],
          settings: window.app ? window.app.settings : {},
          goals: window.goalsManager ? window.goalsManager.goals : []
        },
        stores: {}
      };
      for (const s of STORES) {
        if (s === 'kv') continue;
        out.stores[s] = await this.getAll(s);
      }
      return out;
    }

    async importAll(payload) {
      await this.ready;
      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid backup file');
      }
      if (payload.localStorage && window.app) {
        if (payload.localStorage.data) {
          window.app.data = payload.localStorage.data;
          window.app.saveData();
        }
        if (payload.localStorage.tasks) {
          window.app.tasks = payload.localStorage.tasks;
          window.app.saveTasks();
        }
        if (payload.localStorage.settings) {
          window.app.settings = Object.assign({}, window.app.settings, payload.localStorage.settings);
          window.app.saveSettings();
        }
        if (payload.localStorage.goals && window.goalsManager) {
          window.goalsManager.goals = payload.localStorage.goals;
          window.goalsManager.saveGoals();
        }
      }
      if (payload.stores) {
        for (const [storeName, records] of Object.entries(payload.stores)) {
          if (!STORES.includes(storeName) || !Array.isArray(records)) continue;
          for (const rec of records) {
            await this.put(storeName, rec);
          }
        }
      }
      return true;
    }
  }

  window.osStore = new OSStore();
})();

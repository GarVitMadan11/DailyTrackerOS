/**
 * DailyTrackerOS — Goals Hierarchy (Daily Top 3 / Weekly / Monthly),
 * Live "Now Doing" Activity Tracker, and End-of-Day Reflection.
 */
(function () {
  class GoalsOS {
    constructor(app) {
      this.app = app;
      this.activeHorizon = 'daily';
      this.objectives = [];
      this.activeSession = null;
      this.timerInterval = null;
      this.init();
    }

    async init() {
      this.objectives = await window.osStore.getAll('objectives');
      this.activeSession = await window.osStore.getKV('active_session', null);
      if (this.activeSession) {
        this._startTick();
      }
      this.renderNowDoingBar();
      this.renderReflectionCard();
      this.renderGoalsView();
    }

    getTodayKey() {
      return this.app.getDateKey(new Date());
    }

    getWeekKey(dateStr = this.getTodayKey()) {
      const d = new Date(dateStr + 'T12:00:00');
      const day = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - day);
      return this.app.getDateKey(d);
    }

    getMonthKey(dateStr = this.getTodayKey()) {
      return dateStr.slice(0, 7);
    }

    async addObjective({ title, horizon = 'daily', target = 1, unit = 'done', date = null, parentId = null, category = 'deep-work' }) {
      if (!title || !title.trim()) return null;
      const dKey = date || this.getTodayKey();
      const obj = {
        id: 'obj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title: title.trim(),
        horizon, // 'daily' | 'weekly' | 'monthly'
        target: Math.max(1, Number(target) || 1),
        current: 0,
        unit,
        completed: false,
        date: dKey,
        periodKey: horizon === 'daily' ? dKey : horizon === 'weekly' ? this.getWeekKey(dKey) : this.getMonthKey(dKey),
        parentId: parentId || null,
        category,
        createdAt: new Date().toISOString()
      };
      this.objectives.push(obj);
      await window.osStore.put('objectives', obj);
      this.renderGoalsView();
      return obj;
    }

    async toggleObjective(id) {
      const obj = this.objectives.find((o) => o.id === id);
      if (!obj) return;
      obj.completed = !obj.completed;
      obj.current = obj.completed ? obj.target : 0;
      await window.osStore.put('objectives', obj);
      if (obj.parentId) {
        await this._recomputeParent(obj.parentId);
      }
      this.renderGoalsView();
    }

    async incrementObjective(id, delta = 1) {
      const obj = this.objectives.find((o) => o.id === id);
      if (!obj) return;
      obj.current = Math.max(0, Math.min(obj.target, (obj.current || 0) + delta));
      obj.completed = obj.current >= obj.target;
      await window.osStore.put('objectives', obj);
      if (obj.parentId) {
        await this._recomputeParent(obj.parentId);
      }
      this.renderGoalsView();
    }

    async deleteObjective(id) {
      const obj = this.objectives.find((o) => o.id === id);
      this.objectives = this.objectives.filter((o) => o.id !== id);
      await window.osStore.delete('objectives', id);
      if (obj && obj.parentId) {
        await this._recomputeParent(obj.parentId);
      }
      this.renderGoalsView();
    }

    async _recomputeParent(parentId) {
      const parent = this.objectives.find((o) => o.id === parentId);
      if (!parent) return;
      const children = this.objectives.filter((o) => o.parentId === parentId);
      if (children.length === 0) return;
      const doneRatio = children.reduce((acc, c) => acc + Math.min(1, (c.current || (c.completed ? c.target : 0)) / Math.max(1, c.target)), 0);
      parent.current = Math.round((doneRatio / children.length) * parent.target);
      parent.completed = doneRatio >= children.length;
      await window.osStore.put('objectives', parent);
      if (parent.parentId) {
        await this._recomputeParent(parent.parentId);
      }
    }

    getSummary() {
      const today = this.getTodayKey();
      const week = this.getWeekKey(today);
      const month = this.getMonthKey(today);
      return {
        daily: this.objectives.filter((o) => o.horizon === 'daily' && o.periodKey === today),
        weekly: this.objectives.filter((o) => o.horizon === 'weekly' && o.periodKey === week),
        monthly: this.objectives.filter((o) => o.horizon === 'monthly' && o.periodKey === month)
      };
    }

    // --- Live "Now Doing" Tracker ---
    async startActivity(label, category = 'deep-work') {
      const session = {
        id: 'sess_' + Date.now(),
        label: (label || 'Focus Session').trim(),
        category,
        startedAt: Date.now(),
        date: this.getTodayKey()
      };
      this.activeSession = session;
      await window.osStore.setKV('active_session', session);
      this._startTick();
      this.renderNowDoingBar();
      this.app.showToast(`Started: ${session.label}`, 'info');
    }

    async stopActivity() {
      if (!this.activeSession) return null;
      const session = this.activeSession;
      const endedAt = Date.now();
      const durationMin = Math.max(1, Math.round((endedAt - session.startedAt) / 60000));
      const completed = { ...session, endedAt, durationMin };

      await window.osStore.put('sessions', completed);
      await window.osStore.setKV('active_session', null);

      // Write into existing DailyTracker hourly log for the starting hour
      const startHour = new Date(session.startedAt).getHours();
      const dayLog = this.app.data[session.date] || (this.app.data[session.date] = {});
      const prev = dayLog[startHour];
      const snippet = `${session.label} (${durationMin}m)`;
      dayLog[startHour] = {
        category: session.category,
        note: prev && prev.note ? `${prev.note}; ${snippet}` : snippet
      };
      this.app.saveData();
      this.app.renderDailyView();

      clearInterval(this.timerInterval);
      this.timerInterval = null;
      this.activeSession = null;
      this.renderNowDoingBar();
      this.app.showToast(`Saved ${durationMin}m: ${session.label}`, 'success');
      return completed;
    }

    _startTick() {
      clearInterval(this.timerInterval);
      this.timerInterval = setInterval(() => {
        const el = document.getElementById('now-doing-elapsed');
        if (!el || !this.activeSession) return;
        const sec = Math.max(0, Math.floor((Date.now() - this.activeSession.startedAt) / 1000));
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        el.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      }, 1000);
    }

    renderNowDoingBar() {
      const dailyView = document.getElementById('view-daily');
      if (!dailyView) return;
      let host = document.getElementById('now-doing-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'now-doing-host';
        const legend = dailyView.querySelector('.daily-legend');
        if (legend) dailyView.insertBefore(host, legend);
        else dailyView.prepend(host);
      }

      if (this.activeSession) {
        const sec = Math.max(0, Math.floor((Date.now() - this.activeSession.startedAt) / 1000));
        const h = String(Math.floor(sec / 3600)).padStart(2, '0');
        const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
        const s = String(sec % 60).padStart(2, '0');
        host.innerHTML = `
          <div class="os-card now-doing-bar">
            <div>
              <div class="os-pill">● NOW DOING</div>
              <div style="font-weight:700;font-size:1.05rem;margin-top:0.35rem;">${this._esc(this.activeSession.label)}</div>
              <div class="os-item-meta">${this._esc(this.activeSession.category)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:0.75rem;">
              <span class="now-doing-timer" id="now-doing-elapsed">${h}:${m}:${s}</span>
              <button class="os-btn-sm primary" id="now-doing-stop-btn">Stop & Save</button>
            </div>
          </div>`;
        host.querySelector('#now-doing-stop-btn').onclick = () => this.stopActivity();
      } else {
        host.innerHTML = `
          <div class="os-card now-doing-bar">
            <div style="flex:1;min-width:200px;">
              <div style="font-weight:700;margin-bottom:0.4rem;">What are you doing right now?</div>
              <div class="os-form-row" style="margin-bottom:0;">
                <input class="os-input" id="now-doing-input" placeholder="e.g., Studying React Hooks, Fixing API..." />
                <select class="os-select" id="now-doing-cat" style="max-width:160px;">
                  <option value="deep-work">Deep Work</option>
                  <option value="shallow">Shallow Work</option>
                  <option value="exercise">Exercise</option>
                  <option value="rest">Rest</option>
                  <option value="distraction">Distraction</option>
                </select>
                <button class="os-btn-sm primary" id="now-doing-start-btn" style="max-width:120px;">Start</button>
              </div>
            </div>
          </div>`;
        host.querySelector('#now-doing-start-btn').onclick = () => {
          const val = host.querySelector('#now-doing-input').value.trim();
          const cat = host.querySelector('#now-doing-cat').value;
          if (!val) {
            this.app.showToast('Enter what you are starting first', 'warning');
            return;
          }
          this.startActivity(val, cat);
        };
      }
    }

    async renderReflectionCard() {
      const dailyView = document.getElementById('view-daily');
      if (!dailyView) return;
      let host = document.getElementById('reflection-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'reflection-host';
        host.style.marginTop = '1.25rem';
        dailyView.appendChild(host);
      }
      const today = this.getTodayKey();
      const all = await window.osStore.getAll('reflections');
      const cur = all.find((r) => r.date === today) || { date: today, win: '', slipped: '', tomorrow: '' };

      host.innerHTML = `
        <div class="os-card">
          <div class="os-section-header">
            <div class="os-section-title">🌙 End-of-Day Reflection</div>
            <span class="os-pill">${today}</span>
          </div>
          <div class="os-form-row">
            <div>
              <label class="os-item-meta">Biggest Win</label>
              <input class="os-input" id="ref-win" value="${this._esc(cur.win)}" placeholder="What went great today?" />
            </div>
            <div>
              <label class="os-item-meta">What Slipped</label>
              <input class="os-input" id="ref-slipped" value="${this._esc(cur.slipped)}" placeholder="Anything unfinished or distracting?" />
            </div>
            <div>
              <label class="os-item-meta">Tomorrow's #1</label>
              <input class="os-input" id="ref-tomorrow" value="${this._esc(cur.tomorrow)}" placeholder="Single most important outcome" />
            </div>
          </div>
          <button class="os-btn-sm primary" id="ref-save-btn">Save Reflection</button>
        </div>`;

      host.querySelector('#ref-save-btn').onclick = async () => {
        await window.osStore.put('reflections', {
          date: today,
          win: host.querySelector('#ref-win').value.trim(),
          slipped: host.querySelector('#ref-slipped').value.trim(),
          tomorrow: host.querySelector('#ref-tomorrow').value.trim(),
          savedAt: new Date().toISOString()
        });
        this.app.showToast('Reflection saved!', 'success');
      };
    }

    renderGoalsView() {
      const root = document.getElementById('goals-os-root');
      if (!root) return;

      const summary = this.getSummary();
      const dailyDone = summary.daily.filter((o) => o.completed).length;
      const weeklyDone = summary.weekly.filter((o) => o.completed).length;
      const monthlyDone = summary.monthly.filter((o) => o.completed).length;

      const activeList = summary[this.activeHorizon] || [];
      const parentOptions =
        this.activeHorizon === 'daily'
          ? summary.weekly
          : this.activeHorizon === 'weekly'
          ? summary.monthly
          : [];

      const top3Warn =
        this.activeHorizon === 'daily' && summary.daily.length >= 3
          ? `<span class="os-pill warn">Top 3 cap reached — stay focused</span>`
          : '';

      root.innerHTML = `
        <div class="os-grid-3" style="margin-bottom:1.25rem;">
          <div class="os-card">
            <div class="os-item-meta">Today's Objectives</div>
            <div style="font-size:1.6rem;font-weight:800;margin-top:0.2rem;">${dailyDone} / ${summary.daily.length}</div>
            <div class="os-progress-track"><div class="os-progress-fill" style="width:${summary.daily.length ? (dailyDone / summary.daily.length) * 100 : 0}%"></div></div>
          </div>
          <div class="os-card">
            <div class="os-item-meta">Weekly Goals</div>
            <div style="font-size:1.6rem;font-weight:800;margin-top:0.2rem;">${weeklyDone} / ${summary.weekly.length}</div>
            <div class="os-progress-track"><div class="os-progress-fill" style="width:${summary.weekly.length ? (weeklyDone / summary.weekly.length) * 100 : 0}%"></div></div>
          </div>
          <div class="os-card">
            <div class="os-item-meta">Monthly Goals</div>
            <div style="font-size:1.6rem;font-weight:800;margin-top:0.2rem;">${monthlyDone} / ${summary.monthly.length}</div>
            <div class="os-progress-track"><div class="os-progress-fill" style="width:${summary.monthly.length ? (monthlyDone / summary.monthly.length) * 100 : 0}%"></div></div>
          </div>
        </div>

        <div class="os-card">
          <div class="os-tabs">
            <button class="os-tab ${this.activeHorizon === 'daily' ? 'active' : ''}" data-horizon="daily">Daily Top 3</button>
            <button class="os-tab ${this.activeHorizon === 'weekly' ? 'active' : ''}" data-horizon="weekly">Weekly Goals</button>
            <button class="os-tab ${this.activeHorizon === 'monthly' ? 'active' : ''}" data-horizon="monthly">Monthly Goals</button>
            ${top3Warn}
          </div>

          <div class="os-form-row">
            <input class="os-input" id="goal-new-title" placeholder="New ${this.activeHorizon} goal/objective..." />
            <input class="os-input" id="goal-new-target" type="number" min="1" value="${this.activeHorizon === 'daily' ? 1 : 5}" style="max-width:110px;" title="Target count" />
            <select class="os-select" id="goal-new-unit" style="max-width:120px;">
              <option value="done">Done</option>
              <option value="hrs">Hours</option>
              <option value="tasks">Tasks</option>
              <option value="sessions">Sessions</option>
            </select>
            ${
              parentOptions.length
                ? `<select class="os-select" id="goal-new-parent"><option value="">Link parent goal (optional)</option>${parentOptions.map((p) => `<option value="${p.id}">${this._esc(p.title)}</option>`).join('')}</select>`
                : ''
            }
            <button class="os-btn-sm primary" id="goal-add-btn">+ Add</button>
          </div>

          <div>
            ${
              activeList.length === 0
                ? `<p class="os-item-meta" style="padding:0.75rem 0;">No ${this.activeHorizon} goals yet. Add one above or use voice/chat!</p>`
                : activeList
                    .map((g) => {
                      const pct = Math.min(100, Math.round(((g.current || 0) / Math.max(1, g.target)) * 100));
                      const parent = g.parentId ? this.objectives.find((o) => o.id === g.parentId) : null;
                      return `
                        <div class="os-item ${g.completed ? 'done' : ''}">
                          <div class="os-item-main">
                            <div class="os-item-title">${this._esc(g.title)}</div>
                            <div class="os-item-meta">${g.current || 0} / ${g.target} ${this._esc(g.unit)} (${pct}%)${parent ? ` • Linked to: ${this._esc(parent.title)}` : ''}</div>
                            <div class="os-progress-track"><div class="os-progress-fill" style="width:${pct}%"></div></div>
                          </div>
                          <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                            ${g.target > 1 ? `<button class="os-btn-sm" data-inc="${g.id}">+1</button>` : ''}
                            <button class="os-btn-sm ${g.completed ? '' : 'primary'}" data-toggle="${g.id}">${g.completed ? 'Undo' : 'Done'}</button>
                            <button class="os-btn-sm danger" data-del="${g.id}">✕</button>
                          </div>
                        </div>`;
                    })
                    .join('')
            }
          </div>
        </div>
      `;

      root.querySelectorAll('[data-horizon]').forEach((btn) => {
        btn.onclick = () => {
          this.activeHorizon = btn.dataset.horizon;
          this.renderGoalsView();
        };
      });
      root.querySelector('#goal-add-btn').onclick = async () => {
        const title = root.querySelector('#goal-new-title').value;
        const target = root.querySelector('#goal-new-target').value;
        const unit = root.querySelector('#goal-new-unit').value;
        const parentEl = root.querySelector('#goal-new-parent');
        if (!title.trim()) return;
        await this.addObjective({
          title,
          horizon: this.activeHorizon,
          target,
          unit,
          parentId: parentEl ? parentEl.value : null
        });
      };
      root.querySelectorAll('[data-toggle]').forEach((btn) => {
        btn.onclick = () => this.toggleObjective(btn.dataset.toggle);
      });
      root.querySelectorAll('[data-inc]').forEach((btn) => {
        btn.onclick = () => this.incrementObjective(btn.dataset.inc, 1);
      });
      root.querySelectorAll('[data-del]').forEach((btn) => {
        btn.onclick = () => this.deleteObjective(btn.dataset.del);
      });
    }

    _esc(str) {
      return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
  }

  window.GoalsOS = GoalsOS;
})();

/**
 * DailyTrackerOS — Schedule, Meetings, .ics Importer & Feasibility Engine
 * Runs 100% locally against IndexedDB events + daily capacity settings.
 */
(function () {
  class PlannerOS {
    constructor(app) {
      this.app = app;
      this.events = [];
      this.selectedDate = this.app.getDateKey(new Date());
      this.init();
    }

    async init() {
      this.events = await window.osStore.getAll('events');
      this.renderScheduleView();
    }

    toMin(hhmm) {
      const [h, m] = String(hhmm || '09:00').split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    }

    fromMin(total) {
      const clamped = Math.max(0, Math.min(1439, total));
      return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
    }

    getEventsForDate(dateStr) {
      return this.events
        .filter((e) => e.date === dateStr)
        .sort((a, b) => this.toMin(a.startTime) - this.toMin(b.startTime));
    }

    async addEvent({ title, date, startTime, endTime, type = 'meeting', notes = '', source = 'manual' }) {
      const ev = {
        id: 'ev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title: (title || 'Untitled Event').trim(),
        date: date || this.selectedDate,
        startTime: startTime || '10:00',
        endTime: endTime || this.fromMin(this.toMin(startTime || '10:00') + 60),
        type,
        notes,
        source,
        createdAt: new Date().toISOString()
      };
      this.events.push(ev);
      await window.osStore.put('events', ev);
      this.renderScheduleView();
      return ev;
    }

    async deleteEvent(id) {
      this.events = this.events.filter((e) => e.id !== id);
      await window.osStore.delete('events', id);
      this.renderScheduleView();
    }

    /**
     * Deterministic Feasibility Checker
     * Returns { feasible, severity: 'ok'|'warn'|'danger', conflicts, freeSlots, summary, totalBookedHours, remainingHours }
     */
    checkFeasibility({ date, startTime = null, durationMin = 60, dayStart = '07:00', dayEnd = '22:00' }) {
      const targetDate = date || this.app.getDateKey(new Date());
      const events = this.getEventsForDate(targetDate);
      const windowStart = this.toMin(dayStart);
      const windowEnd = this.toMin(dayEnd);

      const busy = events.map((e) => ({
        ...e,
        s: this.toMin(e.startTime),
        e: Math.max(this.toMin(e.startTime) + 15, this.toMin(e.endTime))
      })).sort((a, b) => a.s - b.s);

      // Compute free slots inside [dayStart, dayEnd]
      const freeSlots = [];
      let cursor = windowStart;
      let totalBusyMin = 0;
      for (const b of busy) {
        totalBusyMin += Math.max(0, Math.min(windowEnd, b.e) - Math.max(windowStart, b.s));
        if (b.s > cursor) {
          const gap = Math.min(b.s, windowEnd) - cursor;
          if (gap >= durationMin) {
            freeSlots.push({ start: this.fromMin(cursor), end: this.fromMin(Math.min(b.s, windowEnd)), minutes: gap });
          }
        }
        cursor = Math.max(cursor, b.e);
      }
      if (windowEnd - cursor >= durationMin) {
        freeSlots.push({ start: this.fromMin(cursor), end: this.fromMin(windowEnd), minutes: windowEnd - cursor });
      }

      const totalBookedHours = +(totalBusyMin / 60).toFixed(1);
      const remainingHours = +Math.max(0, (windowEnd - windowStart - totalBusyMin) / 60).toFixed(1);

      // Specific time requested -> check overlap & 15m buffer
      if (startTime) {
        const reqS = this.toMin(startTime);
        const reqE = reqS + durationMin;
        const conflicts = busy.filter((b) => reqS < b.e && reqE > b.s);
        const tightBuffers = busy.filter(
          (b) => !conflicts.includes(b) && (Math.abs(reqS - b.e) < 15 || Math.abs(b.s - reqE) < 15)
        );

        if (conflicts.length > 0) {
          return {
            feasible: false,
            severity: 'danger',
            date: targetDate,
            conflicts,
            freeSlots: freeSlots.slice(0, 3),
            totalBookedHours,
            remainingHours,
            summary: `Conflict on ${targetDate}: overlaps with ${conflicts.map((c) => `"${c.title}" (${c.startTime}–${c.endTime})`).join(', ')}.`
          };
        }
        if (tightBuffers.length > 0) {
          return {
            feasible: true,
            severity: 'warn',
            date: targetDate,
            conflicts: [],
            freeSlots: freeSlots.slice(0, 3),
            totalBookedHours,
            remainingHours,
            summary: `Fits on ${targetDate} at ${startTime}–${this.fromMin(reqE)}, but back-to-back (<15m gap) with "${tightBuffers[0].title}".`
          };
        }
        return {
          feasible: true,
          severity: 'ok',
          date: targetDate,
          conflicts: [],
          freeSlots: freeSlots.slice(0, 3),
          totalBookedHours,
          remainingHours,
          summary: `Clear! ${targetDate} ${startTime}–${this.fromMin(reqE)} is completely open (${remainingHours}h free that day).`
        };
      }

      // No specific time -> check overall day capacity
      if (freeSlots.length === 0) {
        return {
          feasible: false,
          severity: 'danger',
          date: targetDate,
          conflicts: busy,
          freeSlots: [],
          totalBookedHours,
          remainingHours,
          summary: `Tight day on ${targetDate}: no continuous ${durationMin}m slot free (${totalBookedHours}h booked).`
        };
      }
      if (remainingHours < 2) {
        return {
          feasible: true,
          severity: 'warn',
          date: targetDate,
          conflicts: [],
          freeSlots: freeSlots.slice(0, 3),
          totalBookedHours,
          remainingHours,
          summary: `Feasible but busy on ${targetDate} (${remainingHours}h free). Best slot: ${freeSlots[0].start}–${freeSlots[0].end}.`
        };
      }
      return {
        feasible: true,
        severity: 'ok',
        date: targetDate,
        conflicts: [],
        freeSlots: freeSlots.slice(0, 3),
        totalBookedHours,
        remainingHours,
        summary: `Yes! ${targetDate} has ${remainingHours}h free. Best slots: ${freeSlots.slice(0, 3).map((s) => `${s.start}–${s.end}`).join(', ')}.`
      };
    }

    // Pure-JS .ics parser (supports VEVENT + basic DAILY/WEEKLY RRULE)
    async importICS(text) {
      const unfolded = text.replace(/\r?\n[ \t]/g, '');
      const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
      let imported = 0;

      for (const raw of blocks) {
        const body = raw.split('END:VEVENT')[0];
        const getField = (name) => {
          const m = body.match(new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, 'm'));
          return m ? m[1].trim() : '';
        };
        const summary = getField('SUMMARY') || 'Imported Meeting';
        const dtStart = getField('DTSTART');
        const dtEnd = getField('DTEND');
        const rrule = getField('RRULE');
        const start = this._parseICSDate(dtStart);
        if (!start) continue;
        const end = this._parseICSDate(dtEnd) || new Date(start.getTime() + 60 * 60000);
        const durMin = Math.max(15, Math.round((end - start) / 60000));

        const occurrences = [start];
        if (rrule) {
          const freqMatch = rrule.match(/FREQ=(DAILY|WEEKLY)/i);
          if (freqMatch) {
            const stepDays = freqMatch[1].toUpperCase() === 'DAILY' ? 1 : 7;
            const limitDate = new Date(Date.now() + 90 * 86400000);
            let next = new Date(start.getTime() + stepDays * 86400000);
            let guard = 0;
            while (next <= limitDate && guard < 30) {
              occurrences.push(new Date(next));
              next = new Date(next.getTime() + stepDays * 86400000);
              guard++;
            }
          }
        }

        for (const occ of occurrences) {
          const dateStr = this.app.getDateKey(occ);
          const sTime = `${String(occ.getHours()).padStart(2, '0')}:${String(occ.getMinutes()).padStart(2, '0')}`;
          const eTime = this.fromMin(this.toMin(sTime) + durMin);
          const dup = this.events.some((e) => e.title === summary && e.date === dateStr && e.startTime === sTime);
          if (!dup) {
            await this.addEvent({ title: summary, date: dateStr, startTime: sTime, endTime: eTime, type: 'meeting', source: 'ics' });
            imported++;
          }
        }
      }
      this.app.showToast(`Imported ${imported} calendar event(s)!`, 'success');
      return imported;
    }

    _parseICSDate(raw) {
      if (!raw) return null;
      const m = raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
      if (!m) return null;
      const [, y, mo, d, h = '09', mi = '00', s = '00', z] = m;
      if (z) return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
      return new Date(+y, +mo - 1, +d, +h, +mi, +s);
    }

    renderScheduleView() {
      const root = document.getElementById('schedule-os-root');
      if (!root) return;
      const dayEvents = this.getEventsForDate(this.selectedDate);
      const dayCheck = this.checkFeasibility({ date: this.selectedDate, durationMin: 60 });

      root.innerHTML = `
        <div class="os-grid-2" style="margin-bottom:1.25rem;">
          <div class="os-card">
            <div class="os-section-header">
              <div class="os-section-title">📅 Add Meeting / Time Block</div>
              <label class="os-btn-sm" style="cursor:pointer;">
                Import .ics
                <input type="file" id="ics-file-input" accept=".ics,text/calendar" style="display:none;" />
              </label>
            </div>
            <div class="os-form-row">
              <input class="os-input" id="ev-title" placeholder="Meeting / task title..." />
              <input class="os-input" id="ev-date" type="date" value="${this.selectedDate}" />
            </div>
            <div class="os-form-row">
              <input class="os-input" id="ev-start" type="time" value="10:00" />
              <input class="os-input" id="ev-end" type="time" value="11:00" />
              <select class="os-select" id="ev-type">
                <option value="meeting">Meeting</option>
                <option value="focus">Focus Block</option>
                <option value="personal">Personal</option>
              </select>
            </div>
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
              <button class="os-btn-sm primary" id="ev-add-btn">Save Event</button>
              <button class="os-btn-sm" id="ev-check-btn">Check Feasibility</button>
            </div>
            <div id="ev-feasibility-box"></div>
          </div>

          <div class="os-card">
            <div class="os-section-header">
              <div class="os-section-title">Day Overview</div>
              <input class="os-input" id="schedule-date-picker" type="date" value="${this.selectedDate}" style="max-width:165px;" />
            </div>
            <div class="feasibility-result ${dayCheck.severity}" style="margin-top:0;margin-bottom:0.9rem;">
              <strong>${dayCheck.totalBookedHours}h booked • ${dayCheck.remainingHours}h free</strong><br/>
              ${this._esc(dayCheck.summary)}
            </div>
            <div>
              ${
                dayEvents.length === 0
                  ? `<p class="os-item-meta">No meetings scheduled on ${this.selectedDate}. Wide open day!</p>`
                  : dayEvents
                      .map(
                        (e) => `
                          <div class="os-item">
                            <div class="os-item-main">
                              <div class="os-item-title">${this._esc(e.title)}</div>
                              <div class="os-item-meta">${e.startTime} – ${e.endTime} • ${this._esc(e.type)}${e.source === 'ics' ? ' (.ics)' : ''}</div>
                            </div>
                            <button class="os-btn-sm danger" data-del-ev="${e.id}">✕</button>
                          </div>`
                      )
                      .join('')
              }
            </div>
          </div>
        </div>
      `;

      root.querySelector('#schedule-date-picker').onchange = (e) => {
        this.selectedDate = e.target.value;
        this.renderScheduleView();
      };

      root.querySelector('#ics-file-input').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const text = await file.text();
        await this.importICS(text);
      };

      root.querySelector('#ev-check-btn').onclick = () => {
        const date = root.querySelector('#ev-date').value;
        const start = root.querySelector('#ev-start').value;
        const end = root.querySelector('#ev-end').value;
        const dur = Math.max(15, this.toMin(end) - this.toMin(start));
        const res = this.checkFeasibility({ date, startTime: start, durationMin: dur });
        const box = root.querySelector('#ev-feasibility-box');
        box.innerHTML = `<div class="feasibility-result ${res.severity}">${this._esc(res.summary)}${res.freeSlots.length ? `<br/><span class="os-item-meta">Open slots: ${res.freeSlots.map((s) => `${s.start}–${s.end}`).join(', ')}</span>` : ''}</div>`;
      };

      root.querySelector('#ev-add-btn').onclick = async () => {
        const title = root.querySelector('#ev-title').value.trim();
        const date = root.querySelector('#ev-date').value;
        const startTime = root.querySelector('#ev-start').value;
        const endTime = root.querySelector('#ev-end').value;
        const type = root.querySelector('#ev-type').value;
        if (!title) {
          this.app.showToast('Please enter an event title', 'warning');
          return;
        }
        const dur = Math.max(15, this.toMin(endTime) - this.toMin(startTime));
        const res = this.checkFeasibility({ date, startTime, durationMin: dur });
        if (!res.feasible) {
          this.app.showToast(res.summary, 'error');
        }
        this.selectedDate = date;
        await this.addEvent({ title, date, startTime, endTime, type });
        this.app.showToast(`Scheduled: ${title}`, 'success');
      };

      root.querySelectorAll('[data-del-ev]').forEach((btn) => {
        btn.onclick = () => this.deleteEvent(btn.dataset.delEv);
      });
    }

    _esc(str) {
      return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
  }

  window.PlannerOS = PlannerOS;
})();

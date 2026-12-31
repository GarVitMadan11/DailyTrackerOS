/**
 * DailyTrackerOS — Hybrid Assistant Chatbot
 * 1) Always works locally for schedule/feasibility/goals/objectives/activity logging.
 * 2) Always builds smart direct resource links (YouTube, Udemy, Coursera, freeCodeCamp, Docs).
 * 3) Optionally uses user-supplied YouTube Data API v3 key & Gemini API key (stored locally in Settings).
 */
(function () {
  class AssistantOS {
    constructor(app) {
      this.app = app;
      this.messages = [];
      this.init();
    }

    async init() {
      const welcomeMsg = {
        id: 'welcome',
        role: 'bot',
        ts: Date.now(),
        text:
          "Hi! I'm your DailyTracker Assistant.\n" +
          "Try asking:\n" +
          '• "Can I do 2 hours of DSA tomorrow?"\n' +
          '• "Am I free Friday at 4pm?"\n' +
          '• "Find best YouTube & Udemy resources for React hooks"\n' +
          '• "How are my weekly goals?"\n' +
          '• "Add objective: finish slides"'
      };
      // Render immediately so chat is never blank while IndexedDB loads
      this.messages = [welcomeMsg];
      this.renderAssistantView();

      const saved = await window.osStore.getAll('chat');
      if (saved && saved.length > 0) {
        this.messages = saved.sort((a, b) => a.ts - b.ts).slice(-60);
        this.renderAssistantView();
      }
    }

    getKeys() {
      return {
        geminiKey: (localStorage.getItem('os_gemini_api_key') || '').trim(),
        youtubeKey: (localStorage.getItem('os_youtube_api_key') || '').trim()
      };
    }

    parseDateFromText(text) {
      const t = text.toLowerCase();
      const now = new Date();
      const addDays = (n) => {
        const d = new Date(now);
        d.setDate(d.getDate() + n);
        return this.app.getDateKey(d);
      };
      if (/\btoday\b/.test(t)) return addDays(0);
      if (/\btomorrow\b/.test(t)) return addDays(1);
      if (/\bday after tomorrow\b/.test(t)) return addDays(2);
      const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      if (iso) return iso[1];

      const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      for (let i = 0; i < days.length; i++) {
        if (t.includes(days[i])) {
          let diff = (i - now.getDay() + 7) % 7;
          if (diff === 0) diff = 7;
          return addDays(diff);
        }
      }
      return addDays(0);
    }

    parseTimeFromText(text) {
      const m = text.toLowerCase().match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
      if (!m) return null;
      let h = parseInt(m[1], 10);
      const min = m[2] ? parseInt(m[2], 10) : 0;
      const ap = m[3];
      if (!ap && !text.toLowerCase().includes('at ') && !m[2]) return null;
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      if (h > 23 || min > 59) return null;
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }

    parseDurationMin(text) {
      const t = text.toLowerCase();
      const hm = t.match(/(\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs|h)\b/);
      if (hm) return Math.round(parseFloat(hm[1]) * 60);
      const mm = t.match(/(\d+)\s*(?:minute|minutes|min|mins)\b/);
      if (mm) return parseInt(mm[1], 10);
      return 60;
    }

    buildResourceLinks(topic) {
      const q = encodeURIComponent(topic.trim());
      return [
        { title: `YouTube: ${topic}`, sub: 'Top tutorials & crash courses', url: `https://www.youtube.com/results?search_query=${q}+full+course+tutorial` },
        { title: `Udemy: ${topic}`, sub: 'Structured paid courses (sort by rating)', url: `https://www.udemy.com/courses/search/?q=${q}&sort=highest-rated` },
        { title: `Coursera: ${topic}`, sub: 'Guided specializations & certs', url: `https://www.coursera.org/search?query=${q}` },
        { title: `freeCodeCamp: ${topic}`, sub: 'Free hands-on articles & projects', url: `https://www.freecodecamp.org/news/search/?query=${q}` },
        { title: `Web / Official Docs`, sub: `${topic} documentation & guides`, url: `https://www.google.com/search?q=${q}+official+documentation+best+guide` }
      ];
    }

    async fetchYouTubeLive(topic, apiKey) {
      try {
        const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=4&q=${encodeURIComponent(topic)}&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url);
        if (!res.ok) return [];
        const data = await res.json();
        return (data.items || []).map((item) => ({
          title: item.snippet.title,
          sub: `YouTube • ${item.snippet.channelTitle}`,
          url: `https://www.youtube.com/watch?v=${item.id.videoId}`
        }));
      } catch {
        return [];
      }
    }

    async callGemini(userText, apiKey) {
      const today = this.app.getDateKey(new Date());
      const events = window.plannerOS ? window.plannerOS.getEventsForDate(today) : [];
      const goals = window.goalsOS ? window.goalsOS.getSummary() : { daily: [], weekly: [], monthly: [] };

      const sysContext =
        `You are DailyTrackerOS Assistant, a concise, candid productivity coach inside the user's phone app.\n` +
        `Today: ${today}\n` +
        `Today's meetings: ${events.length ? events.map((e) => `${e.startTime}-${e.endTime} ${e.title}`).join('; ') : 'none'}\n` +
        `Daily objectives: ${goals.daily.map((g) => `${g.title} (${g.completed ? 'done' : 'open'})`).join('; ') || 'none'}\n` +
        `Weekly goals: ${goals.weekly.map((g) => `${g.title} ${g.current}/${g.target}`).join('; ') || 'none'}\n` +
        `Monthly goals: ${goals.monthly.map((g) => `${g.title} ${g.current}/${g.target}`).join('; ') || 'none'}\n` +
        `Answer clearly in plain text under 160 words.`;

      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: `${sysContext}\n\nUser: ${userText}` }] }]
            })
          }
        );
        if (!res.ok) return null;
        const data = await res.json();
        return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
      } catch {
        return null;
      }
    }

    async pushMessage(role, text, resources = []) {
      const msg = {
        id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        role,
        text,
        resources,
        ts: Date.now()
      };
      this.messages.push(msg);
      await window.osStore.put('chat', msg);
      this.renderAssistantView();
      return msg;
    }

    async handleUserMessage(rawText) {
      const text = (rawText || '').trim();
      if (!text) return;
      await this.pushMessage('user', text);
      const lower = text.toLowerCase();
      const { geminiKey, youtubeKey } = this.getKeys();

      // 1) Add daily/weekly/monthly objective
      const objMatch = text.match(/^(?:add|create|set)\s+(daily|weekly|monthly)?\s*(?:objective|goal|task)\s*:?\s*(.+)$/i);
      if (objMatch && window.goalsOS) {
        const horizon = (objMatch[1] || 'daily').toLowerCase();
        const title = objMatch[2].trim();
        await window.goalsOS.addObjective({ title, horizon });
        await this.pushMessage('bot', `Added ${horizon} objective: "${title}".`);
        return;
      }

      // 2) Goals summary
      if (/\b(my goals|goals summary|how are my|weekly goals|monthly goals|daily objectives)\b/.test(lower) && window.goalsOS) {
        const s = window.goalsOS.getSummary();
        const fmt = (arr) => (arr.length ? arr.map((g) => `• ${g.title} (${g.current || 0}/${g.target} ${g.unit}${g.completed ? ' ✓' : ''})`).join('\n') : '• None yet');
        await this.pushMessage(
          'bot',
          `Daily Top 3:\n${fmt(s.daily)}\n\nWeekly Goals:\n${fmt(s.weekly)}\n\nMonthly Goals:\n${fmt(s.monthly)}`
        );
        return;
      }

      // 3) Feasibility / Meeting check
      if (/\b(free|feasible|meeting|meetings|conflict|schedule on|can i do|plan.*tomorrow|busy on|available)\b/.test(lower) && window.plannerOS) {
        const date = this.parseDateFromText(text);
        const startTime = this.parseTimeFromText(text);
        const durationMin = this.parseDurationMin(text);
        const check = window.plannerOS.checkFeasibility({ date, startTime, durationMin });
        const events = window.plannerOS.getEventsForDate(date);
        const evList = events.length
          ? `\n\nScheduled on ${date}:\n` + events.map((e) => `• ${e.startTime}–${e.endTime} ${e.title}`).join('\n')
          : `\n\nNo meetings on ${date}.`;
        await this.pushMessage('bot', `${check.summary}${evList}`);
        return;
      }

      // 4) Resource search (YouTube, Udemy, courses, tutorials, learn)
      if (/\b(youtube|udemy|coursera|course|courses|tutorial|tutorials|learn|resource|resources|video|videos|best way to)\b/.test(lower)) {
        const cleaned = text
          .replace(/\b(find|search|best|youtube|udemy|coursera|course|courses|tutorial|tutorials|resources|resource|videos|video|for|about|on|to|learn|me|the|please|and)\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim() || text;
        let resources = this.buildResourceLinks(cleaned);
        if (youtubeKey) {
          const liveYT = await this.fetchYouTubeLive(cleaned, youtubeKey);
          if (liveYT.length) resources = [...liveYT, ...resources.slice(1)];
        }
        await this.pushMessage(
          'bot',
          youtubeKey
            ? `Here are live YouTube matches and top course links for "${cleaned}":`
            : `Here are the best direct search links for "${cleaned}" (add a YouTube API key in Settings for inline live videos):`,
          resources
        );
        return;
      }

      // 5) Open-ended Gemini reply if configured
      if (geminiKey) {
        const reply = await this.callGemini(text, geminiKey);
        if (reply) {
          await this.pushMessage('bot', reply);
          return;
        }
      }

      // 6) Friendly local fallback
      await this.pushMessage(
        'bot',
        'I can check your schedule/meetings, summarize or add goals, and find YouTube/Udemy learning links right now.\n' +
        'For free-form AI coaching, add your Gemini API key under Settings → AI & Voice Keys (stored only on your phone).'
      );
    }

    async clearHistory() {
      this.messages = [];
      await window.osStore.clear('chat');
      this.init();
    }

    renderAssistantView() {
      const root = document.getElementById('assistant-os-root');
      if (!root) return;
      const { geminiKey, youtubeKey } = this.getKeys();
      const modePill = geminiKey
        ? `<span class="os-pill ok">Gemini Connected</span>`
        : `<span class="os-pill">Local + Search Mode</span>`;

      root.innerHTML = `
        <div class="os-card chat-shell">
          <div class="os-section-header" style="margin-bottom:0.5rem;">
            <div class="os-section-title">🤖 Assistant & Resource Finder ${modePill}${youtubeKey ? ' <span class="os-pill ok">YouTube Live</span>' : ''}</div>
            <button class="os-btn-sm" id="chat-clear-btn">Clear</button>
          </div>

          <div class="chat-chips">
            <button class="chat-chip" data-q="Am I free tomorrow for 2 hours?">Free tomorrow?</button>
            <button class="chat-chip" data-q="How are my goals?">My goals</button>
            <button class="chat-chip" data-q="Find best YouTube and Udemy course for System Design">System Design resources</button>
            <button class="chat-chip" data-q="Add daily objective: finish top priority task">Add objective</button>
          </div>

          <div class="chat-messages" id="chat-messages-box">
            ${this.messages
              .map(
                (m) => `
                  <div class="chat-bubble ${m.role}">
                    ${this._esc(m.text)}
                    ${
                      m.resources && m.resources.length
                        ? `<div class="chat-resource-grid">
                            ${m.resources
                              .map(
                                (r) => `
                                  <a class="chat-resource-card" href="${this._esc(r.url)}" target="_blank" rel="noopener noreferrer">
                                    <strong>${this._esc(r.title)}</strong>
                                    <span class="os-item-meta">${this._esc(r.sub)}</span>
                                  </a>`
                              )
                              .join('')}
                          </div>`
                        : ''
                    }
                  </div>`
              )
              .join('')}
          </div>

          <div class="chat-input-bar">
            <input class="os-input" id="chat-text-input" placeholder="Ask about your day, goals, or YouTube/Udemy courses..." />
            <button class="os-btn-sm" id="chat-mic-btn" title="Voice input">🎤</button>
            <button class="os-btn-sm primary" id="chat-send-btn">Send</button>
          </div>
        </div>
      `;

      const box = root.querySelector('#chat-messages-box');
      if (box) box.scrollTop = box.scrollHeight;

      const send = () => {
        const inp = root.querySelector('#chat-text-input');
        const val = inp.value;
        inp.value = '';
        this.handleUserMessage(val);
      };

      root.querySelector('#chat-send-btn').onclick = send;
      root.querySelector('#chat-text-input').onkeydown = (e) => {
        if (e.key === 'Enter') send();
      };
      root.querySelector('#chat-clear-btn').onclick = () => this.clearHistory();
      root.querySelector('#chat-mic-btn').onclick = () => window.voiceOS && window.voiceOS.toggleListening('chat');
      root.querySelectorAll('[data-q]').forEach((chip) => {
        chip.onclick = () => this.handleUserMessage(chip.dataset.q);
      });
    }

    _esc(str) {
      return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
  }

  window.AssistantOS = AssistantOS;
})();

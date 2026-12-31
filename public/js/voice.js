/**
 * DailyTrackerOS — Audio-First Voice Command Engine (v2)
 * Features:
 *  - Real-time microphone waveform visualizer (Web Audio API AnalyserNode)
 *  - Live streaming interim transcript (SpeechRecognition interimResults = true)
 *  - Synthesized Web Audio chimes (start, save, warning/error) — zero audio files
 *  - Global Talk-Back mute toggle + optional Conversation Loop mode
 *  - Dashboard Daily Audio Briefing player
 *  - Inline mic dictation attached to key inputs across the app
 *  - Retroactive logging, scheduling + conflict check, goals, and queries with 5s Undo
 */
(function () {
  class VoiceOS {
    constructor(app) {
      this.app = app;
      this.recognition = null;
      this.isListening = false;
      this.sheetOpen = false;
      this.targetInput = null;
      this.mode = "command"; // 'command' | 'chat' | 'dictate'
      this.talkBack = localStorage.getItem("os_voice_talkback") !== "false";
      this.loopMode = localStorage.getItem("os_voice_loop") === "true";
      this.audioCtx = null;
      this.micStream = null;
      this.analyser = null;
      this.rafId = null;
      this.undoTimer = null;
      this.lastUndoFn = null;
      this.finalTranscript = "";

      this._injectUI();
      this._attachInlineMics();
      this._injectDashboardBriefing();
      this._checkShortcut();
    }

    // --- Synthesized Web Audio Chimes (zero downloads) ---
    _getAudioCtx() {
      if (!this.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.audioCtx = new AC();
      }
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    }

    playChime(type = "start") {
      try {
        const ctx = this._getAudioCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const playTone = (freq, start, dur, gainPeak = 0.08, wave = "sine") => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, now + start);
          gain.gain.setValueAtTime(0.0001, now + start);
          gain.gain.exponentialRampToValueAtTime(gainPeak, now + start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + start);
          osc.stop(now + start + dur + 0.02);
        };
        if (type === "start") {
          playTone(520, 0, 0.14, 0.07);
          playTone(720, 0.09, 0.16, 0.06);
        } else if (type === "save") {
          playTone(660, 0, 0.12, 0.07);
          playTone(880, 0.08, 0.22, 0.08);
        } else if (type === "warn") {
          playTone(300, 0, 0.18, 0.08, "triangle");
          playTone(230, 0.15, 0.22, 0.08, "triangle");
        }
      } catch {}
    }

    speak(text, onEnd = null) {
      if (!this.talkBack || !("speechSynthesis" in window)) {
        if (onEnd) onEnd();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 1.04;
        u.onend = () => onEnd && onEnd();
        u.onerror = () => onEnd && onEnd();
        window.speechSynthesis.speak(u);
      } catch {
        if (onEnd) onEnd();
      }
    }

    // --- Real-time Microphone Waveform Visualizer ---
    async _startVisualizer() {
      const bars = document.querySelectorAll("#voice-waveform .vw-bar");
      if (!bars.length) return;
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const ctx = this._getAudioCtx();
        if (!ctx) return;
        const src = ctx.createMediaStreamSource(this.micStream);
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 64;
        src.connect(this.analyser);
        const data = new Uint8Array(this.analyser.frequencyBinCount);

        const draw = () => {
          if (!this.isListening || !this.analyser) return;
          this.analyser.getByteFrequencyData(data);
          bars.forEach((bar, i) => {
            const val = data[i % data.length] || 0;
            const pct = Math.max(14, Math.min(100, Math.round((val / 255) * 100)));
            bar.style.height = pct + "%";
          });
          this.rafId = requestAnimationFrame(draw);
        };
        draw();
      } catch {
        // Permission denied or unavailable — CSS fallback wave still pulses
      }
    }

    _stopVisualizer() {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      if (this.micStream) {
        this.micStream.getTracks().forEach((t) => t.stop());
        this.micStream = null;
      }
      this.analyser = null;
      document.querySelectorAll("#voice-waveform .vw-bar").forEach((b) => (b.style.height = "18%"));
    }

    // --- UI Injection ---
    _injectUI() {
      // Remove legacy simple FAB if present
      const oldFab = document.getElementById("voice-fab-btn");
      if (oldFab) oldFab.remove();

      // 1) Center "Speak" Orb inside Mobile Bottom Nav
      const bottomNav = document.getElementById("mobile-bottom-nav");
      if (bottomNav && !document.getElementById("mobile-voice-orb")) {
        const orbWrap = document.createElement("button");
        orbWrap.id = "mobile-voice-orb";
        orbWrap.type = "button";
        orbWrap.className = "mobile-voice-orb";
        orbWrap.setAttribute("aria-label", "Speak command");
        orbWrap.innerHTML = `<i data-lucide="mic"></i>`;
        orbWrap.onclick = () => this.openSheet(true);
        const children = bottomNav.children;
        const insertBefore = children[Math.floor(children.length / 2)] || null;
        bottomNav.insertBefore(orbWrap, insertBefore);
      }

      // 2) Persistent Desktop Voice Command Dock (bottom center-right)
      if (!document.getElementById("voice-desktop-dock")) {
        const dock = document.createElement("div");
        dock.id = "voice-desktop-dock";
        dock.className = "voice-desktop-dock";
        dock.innerHTML = `
          <button type="button" class="voice-dock-orb" id="voice-dock-orb-btn" title="Start Voice Command">
            <i data-lucide="mic"></i>
          </button>
          <button type="button" class="voice-dock-prompt" id="voice-dock-open-btn">
            <span>Speak to log, schedule, or ask…</span>
          </button>
          <button type="button" class="voice-dock-icon" id="voice-dock-mute-btn" title="Toggle Talk-Back Audio">
            <i data-lucide="${this.talkBack ? "volume-2" : "volume-x"}"></i>
          </button>
        `;
        document.body.appendChild(dock);
        dock.querySelector("#voice-dock-orb-btn").onclick = () => this.openSheet(true);
        dock.querySelector("#voice-dock-open-btn").onclick = () => this.openSheet(true);
        dock.querySelector("#voice-dock-mute-btn").onclick = () => this.toggleTalkBack();
      }

      // 3) Voice Command Glass Sheet Overlay
      if (!document.getElementById("voice-sheet-overlay")) {
        const overlay = document.createElement("div");
        overlay.id = "voice-sheet-overlay";
        overlay.className = "voice-sheet-overlay";
        overlay.innerHTML = `
          <div class="voice-sheet-backdrop" id="voice-sheet-backdrop"></div>
          <div class="voice-sheet-panel" role="dialog" aria-label="Voice Command Center">
            <div class="voice-sheet-handle"></div>
            <div class="voice-sheet-header">
              <div class="voice-sheet-title">
                <span class="voice-live-dot" id="voice-live-dot"></span>
                <span id="voice-state-label">Ready to listen</span>
              </div>
              <div class="voice-sheet-controls">
                <button type="button" class="voice-ctrl-pill ${this.talkBack ? "active" : ""}" id="voice-talkback-toggle">
                  <i data-lucide="${this.talkBack ? "volume-2" : "volume-x"}"></i>
                  <span>Talk Back</span>
                </button>
                <button type="button" class="voice-ctrl-pill ${this.loopMode ? "active" : ""}" id="voice-loop-toggle">
                  <i data-lucide="repeat"></i>
                  <span>Loop</span>
                </button>
                <button type="button" class="voice-sheet-close" id="voice-sheet-close" aria-label="Close">
                  <i data-lucide="x"></i>
                </button>
              </div>
            </div>

            <div class="voice-visualizer-stage">
              <div class="voice-waveform" id="voice-waveform">
                ${Array.from({ length: 18 }, () => `<span class="vw-bar"></span>`).join("")}
              </div>
              <button type="button" class="voice-sheet-mic-btn" id="voice-sheet-mic-btn" aria-label="Toggle microphone">
                <i data-lucide="mic"></i>
              </button>
            </div>

            <div class="voice-transcript-box" id="voice-transcript-box">
              Tap the mic and speak naturally…
            </div>

            <div class="voice-type-fallback">
              <input type="text" class="os-input" id="voice-type-input" placeholder="Or type a command here…" />
              <button type="button" class="os-btn-sm primary" id="voice-type-send">Run</button>
            </div>

            <div class="voice-result-card hidden" id="voice-result-card">
              <div id="voice-result-text"></div>
              <div class="voice-result-actions" id="voice-result-actions"></div>
            </div>

            <div class="voice-prompt-chips">
              <button type="button" class="voice-chip" data-cmd="In the last 2 hours I worked on coding">"Last 2h I coded…"</button>
              <button type="button" class="voice-chip" data-cmd="Am I free tomorrow for 2 hours?">"Am I free tomorrow?"</button>
              <button type="button" class="voice-chip" data-cmd="Schedule gym tomorrow at 6pm for 1 hour">"Gym tomorrow 6pm"</button>
              <button type="button" class="voice-chip" data-cmd="How are my weekly goals?">"My weekly goals"</button>
              <button type="button" class="voice-chip" data-cmd="Find best YouTube and Udemy course for System Design">"Find System Design"</button>
            </div>
          </div>
        `;
        document.body.appendChild(overlay);

        overlay.querySelector("#voice-sheet-backdrop").onclick = () => this.closeSheet();
        overlay.querySelector("#voice-sheet-close").onclick = () => this.closeSheet();
        overlay.querySelector("#voice-sheet-mic-btn").onclick = () => this.toggleListening("command");
        overlay.querySelector("#voice-talkback-toggle").onclick = () => this.toggleTalkBack();
        overlay.querySelector("#voice-loop-toggle").onclick = () => this.toggleLoopMode();
        const runTyped = () => {
          const inp = overlay.querySelector("#voice-type-input");
          const val = (inp?.value || "").trim();
          if (!val) return;
          inp.value = "";
          this._setTranscript(val, true);
          this.processTranscript(val);
        };
        overlay.querySelector("#voice-type-send").onclick = runTyped;
        overlay.querySelector("#voice-type-input").onkeydown = (e) => {
          if (e.key === "Enter") runTyped();
        };
        overlay.querySelectorAll(".voice-chip").forEach((chip) => {
          chip.onclick = () => {
            const cmd = chip.dataset.cmd;
            this._setTranscript(cmd, true);
            this.processTranscript(cmd);
          };
        });
      }

      if (window.lucide) window.lucide.createIcons();
    }

    _injectDashboardBriefing() {
      const dash = document.getElementById("view-dashboard");
      if (!dash || document.getElementById("audio-briefing-card")) return;
      const quickStats = dash.querySelector("#quick-stats");
      const card = document.createElement("div");
      card.id = "audio-briefing-card";
      card.className = "audio-briefing-card";
      card.innerHTML = `
        <button type="button" class="briefing-play-btn" id="briefing-play-btn" aria-label="Play daily audio briefing">
          <i data-lucide="play"></i>
        </button>
        <div class="briefing-body">
          <div class="briefing-kicker">Daily Audio Briefing</div>
          <div class="briefing-title">Hear today's schedule, meetings & Top 3 goals</div>
        </div>
        <button type="button" class="briefing-speak-btn" id="briefing-cmd-btn" aria-label="Speak voice command">
          <i data-lucide="mic"></i>
          <span>Speak</span>
        </button>
      `;
      if (quickStats && quickStats.parentElement) {
        quickStats.parentElement.insertAdjacentElement("afterend", card);
      } else {
        dash.prepend(card);
      }
      card.querySelector("#briefing-play-btn").onclick = () => this.playDailyBriefing();
      card.querySelector("#briefing-cmd-btn").onclick = () => this.openSheet(true);
      if (window.lucide) window.lucide.createIcons();
    }

    playDailyBriefing() {
      const today = this.app.getDateKey(new Date());
      const events = window.plannerOS ? window.plannerOS.getEventsForDate(today) : [];
      const check = window.plannerOS
        ? window.plannerOS.checkFeasibility({ date: today, durationMin: 60 })
        : { remainingHours: 8, totalBookedHours: 0 };
      const goals = window.goalsOS ? window.goalsOS.getSummary() : { daily: [], weekly: [] };
      const doneDaily = goals.daily.filter((g) => g.completed).length;

      const text =
        `Here is your briefing for today. ` +
        `You have ${events.length} scheduled ${events.length === 1 ? "meeting" : "meetings"}, totaling ${check.totalBookedHours} hours, with about ${check.remainingHours} hours free. ` +
        (events.length ? `Next up: ${events[0].title} at ${events[0].startTime}. ` : "") +
        `On your daily Top 3, ${doneDaily} of ${goals.daily.length} are completed. ` +
        `You also have ${goals.weekly.length} weekly goals active. Tap the microphone whenever you want to log or plan.`;

      const prevTalk = this.talkBack;
      this.talkBack = true;
      this.openSheet(false);
      this._setState("speaking", "Playing daily briefing…");
      this._setTranscript(text, true);
      this.speak(text, () => {
        this.talkBack = prevTalk;
        this._setState("idle", "Ready to listen");
      });
    }

    // --- Inline Dictation Mics on Key Inputs ---
    _attachInlineMics() {
      const bind = (inputId) => {
        const el = document.getElementById(inputId);
        if (!el || el.dataset.voiceBound) return;
        el.dataset.voiceBound = "1";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "inline-mic-btn";
        btn.title = "Dictate with voice";
        btn.setAttribute("aria-label", "Dictate with voice");
        btn.innerHTML = `<i data-lucide="mic"></i>`;
        btn.onclick = (e) => {
          e.preventDefault();
          this.targetInput = el;
          this.toggleListening("dictate");
        };
        const wrap = document.createElement("div");
        wrap.className = "os-input-mic-wrap";
        el.parentNode.insertBefore(wrap, el);
        wrap.appendChild(el);
        wrap.appendChild(btn);
      };

      const scan = () => {
        ["now-doing-input", "ref-win", "ref-slipped", "ref-tomorrow", "goal-new-title", "ev-title", "new-task-input"].forEach(bind);
        if (window.lucide) window.lucide.createIcons();
      };
      setTimeout(scan, 800);
      setInterval(scan, 2500);
    }

    // --- Controls ---
    toggleTalkBack() {
      this.talkBack = !this.talkBack;
      localStorage.setItem("os_voice_talkback", String(this.talkBack));
      const sheetBtn = document.getElementById("voice-talkback-toggle");
      if (sheetBtn) {
        sheetBtn.classList.toggle("active", this.talkBack);
        sheetBtn.innerHTML = `<i data-lucide="${this.talkBack ? "volume-2" : "volume-x"}"></i><span>Talk Back</span>`;
      }
      const dockBtn = document.getElementById("voice-dock-mute-btn");
      if (dockBtn) {
        dockBtn.innerHTML = `<i data-lucide="${this.talkBack ? "volume-2" : "volume-x"}"></i>`;
      }
      if (!this.talkBack && "speechSynthesis" in window) window.speechSynthesis.cancel();
      if (window.lucide) window.lucide.createIcons();
    }

    toggleLoopMode() {
      this.loopMode = !this.loopMode;
      localStorage.setItem("os_voice_loop", String(this.loopMode));
      const btn = document.getElementById("voice-loop-toggle");
      if (btn) btn.classList.toggle("active", this.loopMode);
    }

    openSheet(autoStart = false) {
      this.sheetOpen = true;
      const overlay = document.getElementById("voice-sheet-overlay");
      if (overlay) overlay.classList.add("open");
      if (autoStart && !this.isListening) {
        this.toggleListening("command");
      }
    }

    closeSheet() {
      this.sheetOpen = false;
      const overlay = document.getElementById("voice-sheet-overlay");
      if (overlay) overlay.classList.remove("open");
      if (this.isListening && this.recognition) this.recognition.stop();
      this._stopVisualizer();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }

    _setState(state, label) {
      const overlay = document.getElementById("voice-sheet-overlay");
      const lbl = document.getElementById("voice-state-label");
      const orb = document.getElementById("mobile-voice-orb");
      const dockOrb = document.getElementById("voice-dock-orb-btn");
      if (overlay) overlay.dataset.state = state;
      if (lbl) lbl.textContent = label;
      if (orb) orb.classList.toggle("listening", state === "listening");
      if (dockOrb) dockOrb.classList.toggle("listening", state === "listening");
    }

    _setTranscript(text, isFinal = false) {
      const box = document.getElementById("voice-transcript-box");
      if (!box) return;
      box.textContent = text;
      box.classList.toggle("final", isFinal);
    }

    _showResult(text, undoFn = null, severity = "ok") {
      const card = document.getElementById("voice-result-card");
      const textEl = document.getElementById("voice-result-text");
      const actions = document.getElementById("voice-result-actions");
      if (!card || !textEl || !actions) return;

      card.className = `voice-result-card ${severity}`;
      textEl.textContent = text;
      actions.innerHTML = "";
      clearTimeout(this.undoTimer);

      if (undoFn) {
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "os-btn-sm";
        undoBtn.textContent = "Undo";
        undoBtn.onclick = async () => {
          await undoFn();
          card.classList.add("hidden");
          this.app.showToast("Voice entry undone", "info");
        };
        actions.appendChild(undoBtn);
      }
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "os-btn-sm primary";
      okBtn.textContent = "OK";
      okBtn.onclick = () => card.classList.add("hidden");
      actions.appendChild(okBtn);

      if (!undoFn) {
        this.undoTimer = setTimeout(() => card.classList.add("hidden"), 7000);
      }
    }

    _checkShortcut() {
      const params = new URLSearchParams(window.location.search);
      if (params.get("voice") === "1") {
        setTimeout(() => this.openSheet(true), 600);
      }
    }

    toggleListening(mode = "command") {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        this.openSheet(false);
        this._setState("error", "Voice unsupported");
        this._showResult("Speech recognition isn't supported in this browser. Try Chrome on Android or Edge/Chrome on desktop.", null, "warn");
        return;
      }

      if (this.isListening && this.recognition) {
        this.recognition.stop();
        return;
      }

      this.mode = mode;
      this.finalTranscript = "";
      if (mode === "command") this.openSheet(false);

      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      this.recognition = rec;

      rec.onstart = () => {
        this.isListening = true;
        this.playChime("start");
        this._setState("listening", mode === "dictate" ? "Dictating into field…" : "Listening…");
        this._setTranscript("Go ahead, I'm listening…", false);
        this._startVisualizer();
      };

      rec.onresult = (e) => {
        let interim = "";
        let finalStr = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const piece = e.results[i][0].transcript;
          if (e.results[i].isFinal) finalStr += piece;
          else interim += piece;
        }
        if (finalStr) this.finalTranscript += " " + finalStr;
        const live = (this.finalTranscript + " " + interim).trim();
        this._setTranscript(live, Boolean(finalStr));
        if (this.mode === "dictate" && this.targetInput) {
          this.targetInput.value = live;
        }
      };

      rec.onerror = (e) => {
        this.playChime("warn");
        this._setState("error", `Mic error: ${e.error}`);
        if (e.error === "network") {
          const hasGemini = Boolean((localStorage.getItem("os_gemini_api_key") || "").trim());
          this._showResult(
            hasGemini
              ? "Browser speech service was blocked (network). Re-tapping mic will record via Gemini Audio instead."
              : "Browser speech service couldn't connect (common in Brave, VPNs, or embedded previews). Try Chrome/Android Chrome, add a Gemini API key in Settings, or type your command above.",
            null,
            "warn"
          );
        } else if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          this._showResult("Microphone permission denied. Allow mic access in your browser site settings and try again.", null, "warn");
        } else {
          this._showResult(`Couldn't hear that (${e.error}). Tap the mic to try again.`, null, "warn");
        }
      };

      rec.onend = async () => {
        this.isListening = false;
        this._stopVisualizer();
        const text = this.finalTranscript.trim();
        if (!text) {
          this._setState("idle", "Ready to listen");
          return;
        }
        if (this.mode === "dictate") {
          this.playChime("save");
          this.app.showToast(`Dictated: "${text}"`, "success");
          this._setState("idle", "Ready to listen");
          return;
        }
        if (this.mode === "chat" && window.assistantOS) {
          await window.assistantOS.handleUserMessage(text);
          this.playChime("save");
          this._setState("idle", "Ready to listen");
          return;
        }
        await this.processTranscript(text);
      };

      rec.start();
    }

    async processTranscript(text) {
      const lower = text.toLowerCase();
      const maybeLoop = () => {
        if (this.loopMode && this.sheetOpen && !/\b(done|stop|close|cancel|thanks|thank you)\b/.test(lower)) {
          setTimeout(() => this.sheetOpen && !this.isListening && this.toggleListening("command"), 600);
        }
      };

      // A) Retroactive logging: "in the last 2 hours I ..."
      const retroMatch = lower.match(/\b(?:in the\s+)?(?:last|past)\s+(\d+(?:\.\d+)?)\s*(hour|hours|hr|hrs|minute|minutes|min|mins)\b/);
      if (retroMatch) {
        const val = parseFloat(retroMatch[1]);
        const unit = retroMatch[2];
        const durationMin = unit.startsWith("h") ? Math.round(val * 60) : Math.round(val);
        const now = new Date();
        const startDate = new Date(now.getTime() - durationMin * 60000);
        const dateKey = this.app.getDateKey(startDate);
        const category = /gym|run|walk|workout|exercise/.test(lower)
          ? "exercise"
          : /rest|nap|break|lunch|dinner/.test(lower)
          ? "rest"
          : /reel|youtube|netflix|scroll|distract/.test(lower)
          ? "distraction"
          : "deep-work";

        const hoursToFill = Math.max(1, Math.min(6, Math.round(durationMin / 60)));
        const dayLog = this.app.data[dateKey] || (this.app.data[dateKey] = {});
        const backups = [];
        for (let i = 0; i < hoursToFill; i++) {
          const h = new Date(startDate.getTime() + i * 3600000).getHours();
          backups.push({ dateKey, h, prev: dayLog[h] ? { ...dayLog[h] } : null });
          dayLog[h] = { category, note: dayLog[h] && dayLog[h].note ? `${dayLog[h].note}; ${text}` : text };
        }
        const sessId = "vsess_" + Date.now();
        await window.osStore.put("sessions", {
          id: sessId,
          label: text,
          category,
          startedAt: startDate.getTime(),
          endedAt: now.getTime(),
          durationMin,
          date: dateKey,
        });
        this.app.saveData();
        this.app.renderDailyView();

        this.playChime("save");
        this._setState("saved", "Saved to Daily Log");
        const msg = `Logged ${durationMin}m (${category}): "${text}"`;
        this._showResult(msg, async () => {
          for (const b of backups) {
            if (b.prev) this.app.data[b.dateKey][b.h] = b.prev;
            else delete this.app.data[b.dateKey][b.h];
          }
          await window.osStore.delete("sessions", sessId);
          this.app.saveData();
          this.app.renderDailyView();
        });
        this.speak(`Logged ${durationMin} minutes.`, maybeLoop);
        return;
      }

      // B) Schedule / Meeting add
      if (/\b(schedule|add meeting|book|put on my calendar|remind me|add .* at \d)\b/.test(lower) && window.plannerOS && window.assistantOS) {
        const date = window.assistantOS.parseDateFromText(text);
        const startTime = window.assistantOS.parseTimeFromText(text) || "10:00";
        const durationMin = window.assistantOS.parseDurationMin(text);
        const endTime = window.plannerOS.fromMin(window.plannerOS.toMin(startTime) + durationMin);
        const title =
          text
            .replace(/\b(schedule|add meeting|add|book|put on my calendar|tomorrow|today|for \d+ (?:hours?|hrs?|minutes?|mins?)|at \d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/gi, " ")
            .replace(/\s+/g, " ")
            .trim() || "Voice Event";

        const check = window.plannerOS.checkFeasibility({ date, startTime, durationMin });
        const ev = await window.plannerOS.addEvent({ title, date, startTime, endTime, type: "meeting", source: "voice" });

        if (check.feasible) {
          this.playChime("save");
          this._setState("saved", "Scheduled");
          this._showResult(`Scheduled "${title}" on ${date} (${startTime}–${endTime}).`, () => window.plannerOS.deleteEvent(ev.id), "ok");
          this.speak(`Scheduled ${title} at ${startTime}.`, maybeLoop);
        } else {
          this.playChime("warn");
          this._setState("warn", "Conflict detected");
          this._showResult(`Saved "${title}" with conflict: ${check.summary}`, () => window.plannerOS.deleteEvent(ev.id), "warn");
          this.speak(`Warning, there is a conflict on ${date}.`, maybeLoop);
        }
        return;
      }

      // C) Feasibility query
      if (/\b(am i free|do i have|any meeting|feasible)\b/.test(lower) && window.plannerOS && window.assistantOS) {
        const date = window.assistantOS.parseDateFromText(text);
        const startTime = window.assistantOS.parseTimeFromText(text);
        const durationMin = window.assistantOS.parseDurationMin(text);
        const check = window.plannerOS.checkFeasibility({ date, startTime, durationMin });
        this.playChime(check.feasible ? "save" : "warn");
        this._setState("idle", "Schedule checked");
        this._showResult(check.summary, null, check.feasible ? "ok" : "warn");
        this.speak(check.summary, maybeLoop);
        return;
      }

      // D) Default: send into Assistant Chat
      if (window.assistantOS) {
        this._setState("idle", "Sent to Assistant");
        if (this.app.switchView) this.app.switchView("assistant");
        await window.assistantOS.handleUserMessage(text);
        this.playChime("save");
        this._showResult(`Sent to Assistant: "${text}"`, null, "ok");
        maybeLoop();
      }
    }
  }

  window.VoiceOS = VoiceOS;
})();

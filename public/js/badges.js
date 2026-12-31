// Bespoke SVG Badge Medallion System for pyTron / DailyTrackerOS
(function () {
  const RARITY_XP = {
    common: 100,
    rare: 250,
    epic: 500,
    legendary: 1000,
  };

  const RARITY_PALETTE = {
    common: { a: "#CD8B5B", b: "#8A5634", ring: "#E8C3A3", glow: "rgba(205,139,91,0.32)" },
    rare: { a: "#38BDF8", b: "#1D4ED8", ring: "#BAE6FD", glow: "rgba(56,189,248,0.38)" },
    epic: { a: "#C084FC", b: "#7E22CE", ring: "#F0ABFC", glow: "rgba(192,132,252,0.42)" },
    legendary: { a: "#FDE047", b: "#EA580C", ring: "#FEF08A", glow: "rgba(250,204,21,0.48)" },
  };

  const BADGE_GLYPHS = {
    fire_starter: `<path d="M32 14c1.5 6-2 9.5-2 13 0 2.5 1.8 4.2 3.8 4.2 2.4 0 4.2-2.2 4.2-5.2 4 3.4 6.5 8 6.5 13 0 7.2-5.6 13-12.5 13S19.5 46.2 19.5 39c0-6.8 4.8-12 7.5-15.6C29.4 20.1 31.2 17.5 32 14z" fill="currentColor"/><path d="M32 31c1.8 2.8 4 4.7 4 8a4 4 0 1 1-8 0c0-3.3 2.2-5.2 4-8z" fill="#fff" opacity="0.88"/>`,
    hot_streak: `<path d="M35.5 13L18 35h12l-2 16 18-23H33.5l2-15z" fill="currentColor"/><path d="M33.2 20L24 32h9l-1 8.5L40 29h-8l1.2-9z" fill="#fff" opacity="0.45"/>`,
    inferno: `<circle cx="32" cy="32" r="9.5" fill="currentColor"/><g stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><line x1="32" y1="12" x2="32" y2="18"/><line x1="32" y1="46" x2="32" y2="52"/><line x1="12" y1="32" x2="18" y2="32"/><line x1="46" y1="32" x2="52" y2="32"/><line x1="18" y1="18" x2="22.3" y2="22.3"/><line x1="41.7" y1="41.7" x2="46" y2="46"/><line x1="46" y1="18" x2="41.7" y2="22.3"/><line x1="22.3" y1="41.7" x2="18" y2="46"/></g><circle cx="32" cy="32" r="4.5" fill="#fff" opacity="0.75"/>`,
    focused: `<circle cx="32" cy="32" r="16" fill="none" stroke="currentColor" stroke-width="3.5"/><circle cx="32" cy="32" r="9.5" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="32" cy="32" r="4" fill="currentColor"/><path d="M44 20l-9 9" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`,
    deep_diver: `<path d="M14 27c4.5-4.5 9-4.5 13.5 0s9 4.5 13.5 0 6.5-3 9 0" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/><path d="M14 36c4.5-4.5 9-4.5 13.5 0s9 4.5 13.5 0 6.5-3 9 0" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" opacity="0.85"/><path d="M18 45c3.5-3 7-3 10.5 0s7 3 10.5 0 5-2 7 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.65"/>`,
    flow_master: `<path d="M14 25h22a5 5 0 1 0-4.5-7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/><path d="M12 33h31a4.5 4.5 0 1 1-4 6.5" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity="0.9"/><path d="M18 41h16a4 4 0 1 1-3.5 6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>`,
    starter: `<circle cx="32" cy="32" r="15" fill="currentColor" opacity="0.22"/><circle cx="32" cy="32" r="15" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M24.5 32.5l5 5 10.5-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
    achiever: `<circle cx="32" cy="26" r="11" fill="currentColor"/><path d="M25.5 35L23 50l9-4.5L41 50l-2.5-15" fill="currentColor" opacity="0.88"/><path d="M32 20l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6L32 20z" fill="#fff"/>`,
    completionist: `<path d="M15 41l2.5-17 8.5 7 6-12 6 12 8.5-7L49 41H15z" fill="currentColor"/><rect x="16" y="43" width="32" height="5" rx="2.5" fill="#fff" opacity="0.9"/><circle cx="32" cy="19" r="2.6" fill="#fff"/><circle cx="17.5" cy="24" r="2.2" fill="#fff"/><circle cx="46.5" cy="24" r="2.2" fill="#fff"/>`,
    early_bird: `<path d="M15 38h34" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.85"/><path d="M21 38a11 11 0 0 1 22 0" fill="currentColor"/><g stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="32" y1="16" x2="32" y2="22"/><line x1="18" y1="26" x2="21.5" y2="29"/><line x1="46" y1="26" x2="42.5" y2="29"/></g><path d="M22 44h20" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.65"/>`,
    night_owl: `<path d="M38.5 16A15 15 0 1 0 48 40.5 12.2 12.2 0 1 1 38.5 16z" fill="currentColor"/><path d="M43 18l1.2 2.8L47 22l-2.8 1.2L43 26l-1.2-2.8L39 22l2.8-1.2L43 18z" fill="#fff"/><circle cx="36" cy="26" r="1.6" fill="#fff" opacity="0.85"/>`,
    perfect_week: `<rect x="16" y="19" width="32" height="29" rx="5" fill="none" stroke="currentColor" stroke-width="3.2"/><path d="M16 28h32" stroke="currentColor" stroke-width="2.8"/><path d="M24 14v7M40 14v7" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M32 42.5s-7-4.3-7-8.6a3.9 3.9 0 0 1 7-2.2 3.9 3.9 0 0 1 7 2.2c0 4.3-7 8.6-7 8.6z" fill="#fff"/>`,
    century: `<path d="M15 24l17-9 17 9H15z" fill="currentColor"/><rect x="18" y="27" width="5" height="15" rx="1.5" fill="#fff" opacity="0.9"/><rect x="29.5" y="27" width="5" height="15" rx="1.5" fill="#fff" opacity="0.9"/><rect x="41" y="27" width="5" height="15" rx="1.5" fill="#fff" opacity="0.9"/><rect x="15" y="44" width="34" height="4.5" rx="2" fill="currentColor"/>`,
  };

  function buildFramePath(rarity) {
    if (rarity === "legendary") {
      // Scalloped 12-point crest
      return `<polygon points="32,2 39,7 48,6 51,15 59,20 57,29 62,36 55,43 54,52 45,54 39,61 32,57 25,61 19,54 10,52 9,43 2,36 7,29 5,20 13,15 16,6 25,7" />`;
    }
    if (rarity === "epic") {
      // Faceted octagon
      return `<polygon points="21,4 43,4 60,21 60,43 43,60 21,60 4,43 4,21" />`;
    }
    if (rarity === "rare") {
      // Crisp shield medallion
      return `<path d="M32 3L55 12v19c0 14.5-9.8 24.4-23 30C18.8 55.4 9 45.5 9 31V12L32 3z" />`;
    }
    // Common hexagon
    return `<polygon points="32,3 56,17 56,47 32,61 8,47 8,17" />`;
  }

  window.renderBadgeMedallionSVG = function (badgeId, rarity = "common", size = 76) {
    const pal = RARITY_PALETTE[rarity] || RARITY_PALETTE.common;
    const uid = `bg_${badgeId}_${Math.random().toString(36).slice(2, 6)}`;
    const glyph = BADGE_GLYPHS[badgeId] || BADGE_GLYPHS.starter;
    const frame = buildFramePath(rarity);

    return `
      <svg class="badge-medallion-svg" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}_grad" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${pal.a}"/>
            <stop offset="100%" stop-color="${pal.b}"/>
          </linearGradient>
          <linearGradient id="${uid}_shine" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.38"/>
            <stop offset="50%" stop-color="#ffffff" stop-opacity="0.06"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="0.22"/>
          </linearGradient>
        </defs>
        <g fill="url(#${uid}_grad)" stroke="${pal.ring}" stroke-width="2.4" stroke-linejoin="round">
          ${frame}
        </g>
        <g fill="url(#${uid}_shine)" opacity="0.9">
          ${frame}
        </g>
        <circle cx="32" cy="32" r="21" fill="rgba(0,0,0,0.2)" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
        <g color="${pal.ring}">
          ${glyph}
        </g>
      </svg>`;
  };

  window.BADGE_RARITY_XP = RARITY_XP;
  window.BADGE_RARITY_PALETTE = RARITY_PALETTE;
})();

class BadgeSystem {
  constructor(app) {
    this.app = app;
    this.unlockedBadges = this.loadUnlockedBadges();

    this.badges = {
      fire_starter: {
        id: "fire_starter",
        name: "Fire Starter",
        emoji: "🔥",
        description: "Maintain a 7-day streak",
        category: "streak",
        target: 7,
        unit: "days",
        condition: () => (this.app.currentStreak || 0) >= 7,
        rarity: "common",
      },
      hot_streak: {
        id: "hot_streak",
        name: "Hot Streak",
        emoji: "⚡",
        description: "Maintain a 30-day streak",
        category: "streak",
        target: 30,
        unit: "days",
        condition: () => (this.app.currentStreak || 0) >= 30,
        rarity: "rare",
      },
      inferno: {
        id: "inferno",
        name: "Inferno",
        emoji: "☀️",
        description: "Maintain a 100-day streak",
        category: "streak",
        target: 100,
        unit: "days",
        condition: () => (this.app.currentStreak || 0) >= 100,
        rarity: "legendary",
      },
      focused: {
        id: "focused",
        name: "Focused",
        emoji: "🎯",
        description: "Log 10 hours of deep work",
        category: "deepwork",
        target: 10,
        unit: "hrs",
        condition: () => this.getTotalDeepWorkHours() >= 10,
        rarity: "common",
      },
      deep_diver: {
        id: "deep_diver",
        name: "Deep Diver",
        emoji: "🌊",
        description: "Log 50 hours of deep work",
        category: "deepwork",
        target: 50,
        unit: "hrs",
        condition: () => this.getTotalDeepWorkHours() >= 50,
        rarity: "rare",
      },
      flow_master: {
        id: "flow_master",
        name: "Flow Master",
        emoji: "💨",
        description: "Log 100 hours of deep work",
        category: "deepwork",
        target: 100,
        unit: "hrs",
        condition: () => this.getTotalDeepWorkHours() >= 100,
        rarity: "legendary",
      },
      starter: {
        id: "starter",
        name: "Starter",
        emoji: "✅",
        description: "Complete 10 tasks",
        category: "tasks",
        target: 10,
        unit: "tasks",
        condition: () => this.getCompletedTasksCount() >= 10,
        rarity: "common",
      },
      achiever: {
        id: "achiever",
        name: "Achiever",
        emoji: "🏅",
        description: "Complete 50 tasks",
        category: "tasks",
        target: 50,
        unit: "tasks",
        condition: () => this.getCompletedTasksCount() >= 50,
        rarity: "rare",
      },
      completionist: {
        id: "completionist",
        name: "Completionist",
        emoji: "👑",
        description: "Complete 100 tasks",
        category: "tasks",
        target: 100,
        unit: "tasks",
        condition: () => this.getCompletedTasksCount() >= 100,
        rarity: "legendary",
      },
      early_bird: {
        id: "early_bird",
        name: "Early Bird",
        emoji: "🌅",
        description: "Log deep work between 5–7 AM",
        category: "special",
        target: 1,
        unit: "session",
        condition: () => this.hasEarlyMorningWork(),
        rarity: "rare",
      },
      night_owl: {
        id: "night_owl",
        name: "Night Owl",
        emoji: "🌙",
        description: "Log deep work between 10 PM–12 AM",
        category: "special",
        target: 1,
        unit: "session",
        condition: () => this.hasLateNightWork(),
        rarity: "rare",
      },
      perfect_week: {
        id: "perfect_week",
        name: "Perfect Week",
        emoji: "📅",
        description: "Log deep work every day for 7 days",
        category: "special",
        target: 7,
        unit: "days",
        condition: () => this.hasPerfectWeek(),
        rarity: "epic",
      },
      century: {
        id: "century",
        name: "Century",
        emoji: "🏛️",
        description: "Log 100 total hours tracked",
        category: "special",
        target: 100,
        unit: "hrs",
        condition: () => this.getTotalHoursTracked() >= 100,
        rarity: "epic",
      },
    };
  }

  _isDeepWork(entry) {
    if (!entry || !entry.category) return false;
    return String(entry.category).toUpperCase().replace("-", "_") === "DEEP_WORK";
  }

  getBadgeIconHTML(badgeId, size = 76) {
    const badge = this.badges[badgeId];
    if (!badge) return "";
    return window.renderBadgeMedallionSVG(badge.id, badge.rarity, size);
  }

  loadUnlockedBadges() {
    const stored = localStorage.getItem("pytron_unlocked_badges");
    return stored ? JSON.parse(stored) : [];
  }

  saveUnlockedBadges() {
    localStorage.setItem("pytron_unlocked_badges", JSON.stringify(this.unlockedBadges));
  }

  checkAllBadges() {
    const newlyUnlocked = [];
    for (const [id, badge] of Object.entries(this.badges)) {
      if (this.unlockedBadges.includes(id)) continue;
      if (badge.condition()) {
        this.unlockBadge(id);
        newlyUnlocked.push(badge);
      }
    }
    return newlyUnlocked;
  }

  unlockBadge(badgeId) {
    if (this.unlockedBadges.includes(badgeId)) return;
    this.unlockedBadges.push(badgeId);
    this.saveUnlockedBadges();

    const badge = this.badges[badgeId];
    this.showBadgeUnlock(badge);

    if (window.notificationService) {
      window.notificationService.sendNotification(
        "Badge Unlocked! 🏆",
        `${badge.emoji} ${badge.name} — ${badge.description}`,
        { icon: "/icons/icon-192.png", tag: `badge-${badgeId}` }
      );
    }
  }

  showBadgeUnlock(badge) {
    const modal = document.createElement("div");
    modal.className = "badge-unlock-modal";
    modal.innerHTML = `
      <div class="badge-unlock-content">
        <div class="badge-unlock-medallion">${this.getBadgeIconHTML(badge.id, 108)}</div>
        <h2>Badge Unlocked!</h2>
        <h3>${badge.name}</h3>
        <p>${badge.description}</p>
        <div class="badge-rarity badge-rarity-${badge.rarity}">
          ${badge.rarity.toUpperCase()} • +${window.BADGE_RARITY_XP[badge.rarity] || 100} XP
        </div>
        <button class="btn-primary mt-4" onclick="this.closest('.badge-unlock-modal').remove()">
          Awesome!
        </button>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.parentElement && modal.remove(), 10000);
  }

  getTotalDeepWorkHours() {
    let total = 0;
    for (const hours of Object.values(this.app.data || {})) {
      for (const entry of Object.values(hours || {})) {
        if (this._isDeepWork(entry)) total++;
      }
    }
    return total;
  }

  getCompletedTasksCount() {
    return (this.app.tasks || []).filter((t) => t.completed).length;
  }

  getTotalHoursTracked() {
    let total = 0;
    for (const hours of Object.values(this.app.data || {})) {
      total += Object.keys(hours || {}).length;
    }
    return total;
  }

  getRecentDeepWorkStreak() {
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dayData = (this.app.data || {})[this.app.getDateKey(date)];
      if (dayData && Object.values(dayData).some((e) => this._isDeepWork(e))) count++;
      else break;
    }
    return count;
  }

  hasEarlyMorningWork() {
    for (const hours of Object.values(this.app.data || {})) {
      for (const [hour, entry] of Object.entries(hours || {})) {
        const h = parseInt(hour, 10);
        if (this._isDeepWork(entry) && h >= 5 && h < 7) return true;
      }
    }
    return false;
  }

  hasLateNightWork() {
    for (const hours of Object.values(this.app.data || {})) {
      for (const [hour, entry] of Object.entries(hours || {})) {
        const h = parseInt(hour, 10);
        if (this._isDeepWork(entry) && h >= 22 && h < 24) return true;
      }
    }
    return false;
  }

  hasPerfectWeek() {
    return this.getRecentDeepWorkStreak() >= 7;
  }

  getProgressMeta(badgeId) {
    const badge = this.badges[badgeId];
    if (!badge) return { current: 0, target: 1, percent: 0, unit: "" };
    let current = 0;
    if (badge.category === "streak") current = this.app.currentStreak || 0;
    else if (badge.category === "deepwork") current = this.getTotalDeepWorkHours();
    else if (badge.category === "tasks") current = this.getCompletedTasksCount();
    else if (badge.id === "century") current = this.getTotalHoursTracked();
    else if (badge.id === "perfect_week") current = this.getRecentDeepWorkStreak();
    else current = badge.condition() ? 1 : 0;

    const clamped = Math.min(badge.target, current);
    const percent = Math.round((clamped / Math.max(1, badge.target)) * 100);
    return { current: clamped, target: badge.target, percent, unit: badge.unit };
  }

  getProgress(badgeId) {
    return this.getProgressMeta(badgeId).percent;
  }

  getRankSummary() {
    const badges = this.getAllBadges();
    const xp = badges
      .filter((b) => b.unlocked)
      .reduce((sum, b) => sum + (window.BADGE_RARITY_XP[b.rarity] || 100), 0);
    const maxXp = badges.reduce((sum, b) => sum + (window.BADGE_RARITY_XP[b.rarity] || 100), 0);
    const tiers = [
      { min: 0, title: "Rookie" },
      { min: 250, title: "Focused Builder" },
      { min: 700, title: "Deep Performer" },
      { min: 1500, title: "Master Strategist" },
      { min: 3000, title: "Elite Legend" },
    ];
    let currentTier = tiers[0];
    let nextTier = tiers[1];
    for (let i = 0; i < tiers.length; i++) {
      if (xp >= tiers[i].min) {
        currentTier = tiers[i];
        nextTier = tiers[i + 1] || null;
      }
    }
    const levelPct = nextTier
      ? Math.min(100, Math.round(((xp - currentTier.min) / (nextTier.min - currentTier.min)) * 100))
      : 100;
    return { xp, maxXp, rank: currentTier.title, nextRank: nextTier ? nextTier.title : null, nextXp: nextTier ? nextTier.min : maxXp, levelPct };
  }

  getBadgesByCategory(category) {
    return Object.values(this.badges).filter((b) => b.category === category);
  }

  getAllBadges() {
    return Object.values(this.badges).map((badge) => {
      const meta = this.getProgressMeta(badge.id);
      return {
        ...badge,
        icon: this.getBadgeIconHTML(badge.id, 78),
        unlocked: this.unlockedBadges.includes(badge.id),
        progress: meta.percent,
        current: meta.current,
        target: meta.target,
        unit: meta.unit,
        xp: window.BADGE_RARITY_XP[badge.rarity] || 100,
      };
    });
  }
}

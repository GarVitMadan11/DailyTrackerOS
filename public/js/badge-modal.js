// Badge System UI - Refined Medallions, Rank Banner & Filters
(function () {
  "use strict";

  let activePageCategory = "all";
  let activePageStatus = "all";

  function renderRankBanner(hostId) {
    const host = document.getElementById(hostId);
    if (!host || !window.badgeSystem) return;
    const rank = window.badgeSystem.getRankSummary();
    host.innerHTML = `
      <div class="ach-rank-card">
        <div class="ach-rank-left">
          <div class="ach-rank-emblem">
            ${window.renderBadgeMedallionSVG ? window.renderBadgeMedallionSVG("completionist", rank.xp >= 1500 ? "legendary" : rank.xp >= 700 ? "epic" : rank.xp >= 250 ? "rare" : "common", 64) : ""}
          </div>
          <div>
            <div class="ach-rank-kicker">Current Rank</div>
            <div class="ach-rank-title">${rank.rank}</div>
            <div class="ach-rank-sub">${rank.xp.toLocaleString()} XP${rank.nextRank ? ` • ${rank.nextXp - rank.xp} XP to ${rank.nextRank}` : " • Max Rank Reached"}</div>
          </div>
        </div>
        <div class="ach-rank-meter">
          <div class="ach-rank-meter-labels">
            <span>Rank Progress</span>
            <span>${rank.levelPct}%</span>
          </div>
          <div class="ach-rank-track">
            <div class="ach-rank-fill" style="width:${rank.levelPct}%"></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderBadges(category, containerId, status = "all") {
    const container = document.getElementById(containerId);
    if (!container || !window.badgeSystem) return;

    const badges = window.badgeSystem.getAllBadges();
    const filtered = badges.filter((b) => {
      const catOk = category === "all" || b.category === category;
      const statusOk =
        status === "all" ||
        (status === "unlocked" && b.unlocked) ||
        (status === "locked" && !b.unlocked);
      return catOk && statusOk;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="ach-empty-state">
          <i data-lucide="award"></i>
          <p>No badges match this filter yet.</p>
        </div>`;
      if (window.lucide) lucide.createIcons();
      return;
    }

    container.innerHTML = filtered
      .map((badge, index) => {
        const lockedClass = badge.unlocked ? "unlocked" : "locked";
        const progress = Math.round(badge.progress);
        const rarity = badge.rarity.toLowerCase();

        return `
          <div class="ach-card ${lockedClass}" data-rarity="${rarity}" style="animation-delay: ${index * 0.045}s">
            <div class="ach-card-glow"></div>
            <div class="ach-card-top">
              <span class="ach-rarity-pill rarity-${rarity}">${badge.rarity}</span>
              <span class="ach-xp-pill">+${badge.xp} XP</span>
            </div>

            <div class="ach-medallion-wrap">
              <div class="ach-medallion-halo"></div>
              ${badge.icon}
              ${
                badge.unlocked
                  ? `<span class="ach-check-seal" title="Unlocked"><i data-lucide="check"></i></span>`
                  : `<span class="ach-lock-seal" title="Locked"><i data-lucide="lock"></i></span>`
              }
            </div>

            <div class="ach-card-body">
              <h3 class="ach-card-name">${badge.name}</h3>
              <p class="ach-card-desc">${badge.description}</p>
            </div>

            <div class="ach-card-footer">
              ${
                badge.unlocked
                  ? `<div class="ach-unlocked-chip"><i data-lucide="sparkles"></i> Earned</div>`
                  : `
                  <div class="ach-progress-meta">
                    <span>${badge.current} / ${badge.target} ${badge.unit}</span>
                    <span>${progress}%</span>
                  </div>
                  <div class="ach-progress-track">
                    <div class="ach-progress-fill rarity-${rarity}" style="width: ${progress}%"></div>
                  </div>`
              }
            </div>
          </div>
        `;
      })
      .join("");

    if (window.lucide) lucide.createIcons();
  }

  function updateAchievementStats(unlockedId, totalId, progressId) {
    if (!window.badgeSystem) return;
    const badges = window.badgeSystem.getAllBadges();
    const unlocked = badges.filter((b) => b.unlocked).length;
    const total = badges.length;
    const progress = total ? Math.round((unlocked / total) * 100) : 0;

    const u = document.getElementById(unlockedId);
    const t = document.getElementById(totalId);
    const p = document.getElementById(progressId);
    if (u) u.textContent = unlocked;
    if (t) t.textContent = total;
    if (p) p.textContent = progress + "%";
  }

  window.renderAchievementsPage = function () {
    if (!window.badgeSystem) return;

    const view = document.getElementById("view-achievements");
    if (view) {
      if (!document.getElementById("ach-rank-host")) {
        const stats = view.querySelector(".achievement-stats-grid");
        const host = document.createElement("div");
        host.id = "ach-rank-host";
        host.className = "mb-6";
        if (stats) view.insertBefore(host, stats);
      }
      if (!document.getElementById("ach-status-filters")) {
        const filters = view.querySelector(".achievement-category-filters");
        if (filters) {
          const sBar = document.createElement("div");
          sBar.id = "ach-status-filters";
          sBar.className = "ach-status-filters";
          sBar.innerHTML = `
            <button class="ach-status-btn active" data-status="all">All</button>
            <button class="ach-status-btn" data-status="unlocked">Earned</button>
            <button class="ach-status-btn" data-status="locked">In Progress</button>
          `;
          filters.insertAdjacentElement("afterend", sBar);
        }
      }
    }

    renderRankBanner("ach-rank-host");
    renderBadges(activePageCategory, "achievements-container", activePageStatus);
    updateAchievementStats("achievements-unlocked-count", "achievements-total-count", "achievements-progress");

    document.querySelectorAll("#view-achievements .achievement-category-btn").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("#view-achievements .achievement-category-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activePageCategory = btn.dataset.category;
        renderBadges(activePageCategory, "achievements-container", activePageStatus);
      };
    });

    document.querySelectorAll("#ach-status-filters .ach-status-btn").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("#ach-status-filters .ach-status-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activePageStatus = btn.dataset.status;
        renderBadges(activePageCategory, "achievements-container", activePageStatus);
      };
    });
  };

  function createBadgeModal() {
    if (document.getElementById("badge-modal")) return;
    const modal = document.createElement("div");
    modal.id = "badge-modal";
    modal.className = "badge-modal";
    modal.style.display = "none";
    modal.innerHTML = `
      <div class="badge-modal-overlay" onclick="window.closeBadgeModal()"></div>
      <div class="badge-modal-content">
        <div class="achievement-header">
          <div class="achievement-header-content">
            <div class="achievement-header-icon"><i data-lucide="trophy"></i></div>
            <div>
              <h2>Your Achievements</h2>
              <p class="achievement-header-subtitle">Custom medallions & XP progression</p>
            </div>
          </div>
          <button class="badge-modal-close" onclick="window.closeBadgeModal()"><i data-lucide="x"></i></button>
        </div>
        <div id="modal-rank-host" style="padding: 0 1.25rem;"></div>
        <div class="achievement-stats-grid">
          <div class="achievement-stat-card">
            <div class="stat-card-icon unlocked"><i data-lucide="star"></i></div>
            <div class="stat-card-content"><p class="stat-card-value" id="modal-unlocked-count">0</p><p class="stat-card-label">Unlocked</p></div>
          </div>
          <div class="achievement-stat-card">
            <div class="stat-card-icon total"><i data-lucide="target"></i></div>
            <div class="stat-card-content"><p class="stat-card-value" id="modal-total-count">13</p><p class="stat-card-label">Total</p></div>
          </div>
          <div class="achievement-stat-card">
            <div class="stat-card-icon progress"><i data-lucide="zap"></i></div>
            <div class="stat-card-content"><p class="stat-card-value" id="modal-progress">0%</p><p class="stat-card-label">Complete</p></div>
          </div>
        </div>
        <div class="achievement-category-filters">
          <button class="achievement-category-btn active" data-category="all">All</button>
          <button class="achievement-category-btn" data-category="streak">Streaks</button>
          <button class="achievement-category-btn" data-category="deepwork">Deep Work</button>
          <button class="achievement-category-btn" data-category="tasks">Tasks</button>
          <button class="achievement-category-btn" data-category="special">Special</button>
        </div>
        <div class="achievement-showcase">
          <div id="badges-container" class="badges-showcase-grid"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  window.openBadgeModal = function () {
    if (!window.badgeSystem) return;
    createBadgeModal();
    document.getElementById("badge-modal").style.display = "flex";
    renderRankBanner("modal-rank-host");
    renderBadges("all", "badges-container", "all");
    updateAchievementStats("modal-unlocked-count", "modal-total-count", "modal-progress");

    document.querySelectorAll("#badge-modal .achievement-category-btn").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("#badge-modal .achievement-category-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderBadges(btn.dataset.category, "badges-container", "all");
      };
    });
    setTimeout(() => window.lucide && lucide.createIcons(), 40);
  };

  window.closeBadgeModal = function () {
    const m = document.getElementById("badge-modal");
    if (m) m.style.display = "none";
  };

  window.updateDashboardBadgeCount = function () {
    if (!window.badgeSystem) return;
    const badges = window.badgeSystem.getAllBadges();
    const unlocked = badges.filter((b) => b.unlocked).length;
    const el = document.getElementById("qs-badges");
    if (el) el.textContent = `${unlocked}/${badges.length}`;
  };

  document.addEventListener("DOMContentLoaded", () => {
    createBadgeModal();
    setInterval(() => window.badgeSystem && window.updateDashboardBadgeCount(), 2000);
  });
})();

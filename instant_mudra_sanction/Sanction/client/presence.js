// ==============================================================================
// Friendly Salary Sanction Manager CRM - Multi-User Presence, Telemetry & Real-Time Lead Notification Engine
// ==============================================================================

(function () {
  const getApiBase = () => {
    return window.__API_BASE__ || "https://sanction.friendlysalary.site";
  };

  const getAuthToken = () => {
    return localStorage.getItem("credit_token") || localStorage.getItem("token") || localStorage.getItem("authToken") || "";
  };

  const getUser = () => {
    try {
      const u = localStorage.getItem("credit_user") || localStorage.getItem("user") || localStorage.getItem("currentUser");
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  };

  // 1. BACKGROUND HEARTBEAT (30s INTERVAL)
  const sendHeartbeat = async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const token = getAuthToken();
    const user = getUser();
    if (!token && !user) return;

    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${getApiBase()}/api/credit-management/heartbeat`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          userId: user?.id,
          userEmail: user?.email,
          userName: user?.name,
          role: user?.role || "CREDIT",
        }),
      });

      if (res.ok) {
        updatePresenceBadge(true);
      } else if (res.status === 401) {
        updatePresenceBadge(false);
      }
    } catch {
      updatePresenceBadge(false);
    }
  };

  // 2. CLAIM NEXT CASE HANDLER
  window.claimNextCreditLead = async () => {
    const token = getAuthToken();
    const user = getUser();
    const btn = document.getElementById("fl-claim-next-btn") || document.getElementById("gp-claim-next-btn");
    if (btn) btn.innerText = "Claiming...";

    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${getApiBase()}/api/credit-management/leads/claim-next`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          officerId: user?.id,
          officerName: user?.name || "Sanction Manager",
        }),
      });

      const json = await res.json();
      if (res.ok && json.claimed) {
        showToast(`Lead #${json.leadId} claimed successfully! Refreshing queue...`, "success");
        setTimeout(() => {
          window.location.reload();
        }, 1200);
      } else {
        showToast(json.message || "No unassigned cases currently available in Sanction queue.", "info");
      }
    } catch (err) {
      showToast(err.message || "Failed to claim case", "error");
    } finally {
      if (btn) btn.innerText = "Claim Next Case";
    }
  };

  // 3. ASSIGNMENT HISTORY MODAL
  window.showLeadAssignmentHistory = async (leadId) => {
    if (!leadId) return;
    const token = getAuthToken();
    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    try {
      const res = await fetch(`${getApiBase()}/api/credit-management/leads/${leadId}/assignment-history`, {
        headers,
        credentials: "include",
      });
      const json = await res.json();
      const history = json.history || json.data || [];
      renderHistoryModal(leadId, history);
    } catch (err) {
      showToast("Failed to fetch assignment history", "error");
    }
  };

  // 4. REAL-TIME NEW LEAD ARRIVAL DETECTOR (15s Polling Engine)
  let knownLeadIds = null;

  function playNotificationChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      // Pleasing upward two-tone chime (F5 -> A5)
      osc.frequency.setValueAtTime(698.46, ctx.currentTime);
      osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.12);

      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.46);
    } catch {
      // Audio playback restrictions handled gracefully
    }
  }

  const checkNewLeadArrival = async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    const token = getAuthToken();
    const user = getUser();
    if (!token && !user) return;

    try {
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${getApiBase()}/api/credit-management/leads?type=leads&limit=25`, {
        headers,
        credentials: "include",
      });

      if (!res.ok) return;
      const json = await res.json();
      const leads = json.leads || json.data || (Array.isArray(json) ? json : []);

      const currentIds = new Set();
      const currentList = [];

      leads.forEach((l) => {
        const id = String(l.leadId || l.id || l.lead_number || "");
        if (id) {
          currentIds.add(id);
          currentList.push(l);
        }
      });

      // First run: Record existing leads as known baseline
      if (knownLeadIds === null) {
        knownLeadIds = currentIds;
        return;
      }

      // Detect newly arrived leads
      const newlyArrived = [];
      currentList.forEach((l) => {
        const id = String(l.leadId || l.id || l.lead_number || "");
        if (id && !knownLeadIds.has(id)) {
          newlyArrived.push(l);
          knownLeadIds.add(id);
        }
      });

      if (newlyArrived.length > 0) {
        playNotificationChime();
        newlyArrived.forEach((nl) => {
          showNewLeadArrivalToast(nl);
        });
      }
    } catch {
      // Network tolerance
    }
  };

  function showNewLeadArrivalToast(lead) {
    let container = document.getElementById("fl-toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "fl-toast-container";
      container.style.cssText = "position:fixed;bottom:24px;right:24px;z-index:9999999;display:flex;flex-direction:column;gap:10px;max-width:380px;width:calc(100vw - 32px);pointer-events:none;";
      document.body.appendChild(container);
    }

    const leadRef = lead.leadId || lead.lead_number || `FL-LEAD-${lead.id}` || `#${lead.id}`;
    const borrowerName = lead.name || lead.borrower_name || "New Borrower";
    const amountVal = Number(lead.loanAmount || lead.loan_amount || lead.requested_amount || 0);
    const amountText = amountVal > 0 ? ` • ₹${amountVal.toLocaleString('en-IN')}` : "";

    const toast = document.createElement("div");
    toast.style.cssText = `
      pointer-events: auto;
      background: linear-gradient(135deg, rgba(23, 14, 56, 0.96) 0%, rgba(38, 20, 80, 0.96) 100%);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(217, 38, 169, 0.45);
      border-radius: 16px;
      padding: 14px 16px;
      box-shadow: 0 16px 40px rgba(17, 10, 40, 0.6), 0 0 24px rgba(217, 38, 169, 0.25);
      display: flex;
      gap: 12px;
      align-items: flex-start;
      font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
      transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    `;

    toast.innerHTML = `
      <div style="width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg, #0d9488 0%, #047857 100%);display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;flex-shrink:0;box-shadow:0 4px 14px rgba(13,148,136,0.35);">
        🔔
      </div>
      <div style="flex:1;min-width:0;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2px;">
          <span style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#f472b6;">New Lead Arrived</span>
          <span style="font-size:10px;font-weight:700;color:#94a3b8;">Just now</span>
        </div>
        <div style="font-size:13px;font-weight:800;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${borrowerName}
        </div>
        <div style="font-size:11px;font-weight:700;color:#d8b4fe;margin-top:2px;">
          Ref: <span style="color:#ffffff;">${leadRef}</span>${amountText}
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button class="fl-toast-open-btn" style="background:linear-gradient(135deg, #0d9488 0%, #047857 100%);color:#fff;border:none;border-radius:8px;padding:5px 12px;font-size:11px;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(13,148,136,0.35);transition:transform 0.15s;">
            Open Queue
          </button>
          <button class="fl-toast-close-btn" style="background:rgba(255,255,255,0.1);color:#e2e8f0;border:1px solid rgba(255,255,255,0.15);border-radius:8px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;">
            Dismiss
          </button>
        </div>
      </div>
    `;

    container.appendChild(toast);

    const openBtn = toast.querySelector(".fl-toast-open-btn");
    if (openBtn) {
      openBtn.onclick = () => {
        window.location.reload();
      };
    }

    const dismissBtn = toast.querySelector(".fl-toast-close-btn");
    if (dismissBtn) {
      dismissBtn.onclick = () => {
        toast.style.opacity = "0";
        toast.style.transform = "translateX(25px)";
        setTimeout(() => toast.remove(), 250);
      };
    }

    setTimeout(() => {
      if (toast.parentNode) {
        toast.style.opacity = "0";
        toast.style.transform = "translateX(25px)";
        setTimeout(() => toast.remove(), 250);
      }
    }, 8500);
  }

  // Expose trigger globally
  window.triggerLeadToast = (lead) => {
    playNotificationChime();
    showNewLeadArrivalToast(lead);
  };

  // UI TOAST WIDGET
  function showToast(msg, type = "info") {
    let container = document.getElementById("fl-toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "fl-toast-container";
      container.style.cssText = "position:fixed;bottom:24px;right:24px;z-index:9999999;display:flex;flex-direction:column;gap:10px;max-width:380px;width:calc(100vw - 32px);pointer-events:none;";
      document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    const borderColor = type === "success" ? "#10b981" : type === "error" ? "#ef4444" : "#0d9488";
    const icon = type === "success" ? "✓" : type === "error" ? "⚠" : "ℹ";

    toast.style.cssText = `
      pointer-events: auto;
      background: linear-gradient(135deg, rgba(23, 14, 56, 0.96) 0%, rgba(38, 20, 80, 0.96) 100%);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #f8fafc;
      border: 1px solid ${borderColor};
      border-radius: 12px;
      padding: 10px 16px;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5), 0 0 15px rgba(217, 38, 169, 0.2);
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
      transition: all 0.25s ease;
    `;
    toast.innerHTML = `<span style="font-weight:900;color:${borderColor};font-size:14px;">${icon}</span><span>${msg}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(20px)";
      setTimeout(() => toast.remove(), 250);
    }, 4000);
  }

  window.showToast = showToast;

  function updatePresenceBadge(isOnline) {
    const badge = document.getElementById("fl-presence-indicator") || document.getElementById("gp-presence-indicator");
    if (badge) {
      badge.innerHTML = isOnline
        ? `<span class="fl-dot online"></span><span class="fl-text">Live Online</span>`
        : `<span class="fl-dot offline"></span><span class="fl-text">Offline</span>`;
    }
  }

  function renderHistoryModal(leadId, history) {
    let existing = document.getElementById("fl-history-modal");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "fl-history-modal";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(18,10,46,0.75);backdrop-filter:blur(6px);z-index:9999999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;";

    const entries = history.length > 0 ? history.map(h => `
      <div style="background:#1e1445;border:1px solid #332066;border-radius:10px;padding:10px 12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px;">
          <span style="font-weight:800;color:#0d9488;background:#022c22;padding:2px 6px;border-radius:4px;">${h.stage || 'SANCTION'}</span>
          <span style="font-weight:700;color:#94a3b8;">${new Date(h.assigned_at || h.created_at).toLocaleString('en-IN')}</span>
        </div>
        <div style="font-size:12px;font-weight:700;color:#f1f5f9;margin-bottom:2px;">
          Assigned To: <span style="color:#d8b4fe;">${h.user_name || 'Unassigned'}</span> (${h.assignment_type || 'CLAIM'})
        </div>
        ${h.remarks ? `<div style="font-size:11px;color:#cbd5e1;background:#022c22;padding:6px 8px;border-radius:6px;margin-top:4px;">${h.remarks}</div>` : ''}
      </div>
    `).join("") : `<div style="text-align:center;color:#94a3b8;font-size:12px;padding:20px;">No lifecycle assignments recorded yet.</div>`;

    overlay.innerHTML = `
      <div style="background:#042f2e;border:1px solid #0f766e;border-radius:16px;max-width:480px;width:100%;max-height:80vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 50px rgba(0,0,0,0.7);">
        <div style="padding:14px 18px;border-bottom:1px solid #281755;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:14px;font-weight:800;color:#f8fafc;">Lead Lifecycle &amp; Assignment Audit</div>
            <div style="font-size:11px;color:#94a3b8;">Ref: ${leadId}</div>
          </div>
          <button onclick="document.getElementById('fl-history-modal').remove()" style="background:#281755;border:1px solid #0f766e;color:#f8fafc;width:28px;height:28px;border-radius:8px;cursor:pointer;font-weight:800;">✕</button>
        </div>
        <div style="padding:16px;overflow-y:auto;flex:1;">
          ${entries}
        </div>
        <div style="padding:12px 18px;border-top:1px solid #281755;display:flex;justify-content:flex-end;">
          <button onclick="document.getElementById('fl-history-modal').remove()" style="background:linear-gradient(135deg, #0d9488 0%, #047857 100%);color:#ffffff;border:none;padding:6px 16px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;">Close</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
  }

  function mountFloatingPresenceWidget() {
    if (document.getElementById("fl-presence-indicator") || document.getElementById("fl-presence-dock") || document.getElementById("gp-presence-dock")) return;

    const dock = document.createElement("div");
    dock.id = "fl-presence-dock";
    dock.style.cssText = `
      position: fixed;
      top: 12px;
      right: 180px;
      z-index: 99999;
      display: flex;
      align-items: center;
      gap: 10px;
      background: rgba(23, 14, 56, 0.9);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(124, 58, 237, 0.35);
      padding: 5px 12px;
      border-radius: 9999px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4), 0 0 15px rgba(217, 38, 169, 0.15);
      font-family: system-ui, -apple-system, sans-serif;
    `;

    dock.innerHTML = `
      <style>
        .fl-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
        .fl-dot.online { background: #10b981; box-shadow: 0 0 8px #10b981; }
        .fl-dot.offline { background: #64748b; }
        .fl-text { font-size: 11px; font-weight: 700; color: #f8fafc; }
      </style>
      <div id="fl-presence-indicator" style="display:flex;align-items:center;gap:6px;">
        <span class="fl-dot online"></span>
        <span class="fl-text">Live Online</span>
      </div>
    `;

    document.body.appendChild(dock);
  }

  // 5. CRITICAL ACTION CONFIRMATION MODAL POPUP
  window.showCriticalConfirm = function ({
    title = "Confirm Critical Action",
    actionName = "CRITICAL_ACTION",
    leadId = "N/A",
    borrowerName = "N/A",
    amount = "",
    details = "",
    confirmText = "Confirm & Proceed",
    isDestructive = false,
    onConfirm = null,
  }) {
    const existing = document.getElementById("fl-critical-modal");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "fl-critical-modal";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(18,10,46,0.82);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);z-index:99999999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;";

    const formattedAmount = amount ? (typeof amount === "number" ? `₹${amount.toLocaleString('en-IN')}` : String(amount).startsWith("₹") ? amount : `₹${amount}`) : "N/A";
    const btnBg = isDestructive ? "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)" : "linear-gradient(135deg, #0d9488 0%, #047857 100%)";

    overlay.innerHTML = `
      <div style="background:#ffffff;border-radius:20px;max-width:480px;width:100%;box-shadow:0 25px 60px rgba(18,10,46,0.5);border:1px solid #e2e8f0;overflow:hidden;animation:fadeIn 0.2s ease-out;">
        <div style="padding:18px 22px;background:linear-gradient(135deg, #042f2e 0%, #064e3b 100%);color:#fff;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:34px;height:34px;border-radius:10px;background:${btnBg};display:flex;align-items:center;justify-content:center;font-size:16px;color:#fff;">
              ${isDestructive ? '⚠' : '⚡'}
            </div>
            <div>
              <div style="font-size:14px;font-weight:800;letter-spacing:-0.01em;color:#ffffff;">Verify Critical Operation</div>
              <div style="font-size:11px;color:#d8b4fe;">Sanction Manager Review &amp; Confirmation</div>
            </div>
          </div>
          <button id="fl-critical-close" style="background:rgba(255,255,255,0.15);border:none;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-weight:800;">✕</button>
        </div>

        <div style="padding:20px 22px;">
          <div style="font-size:14px;font-weight:800;color:#0f172a;margin-bottom:12px;">
            ${title}
          </div>
          
          <div style="background:#f8faff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:14px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:12px;">
              <div>
                <span style="color:#64748b;font-weight:600;display:block;font-size:10px;text-transform:uppercase;">Lead Reference</span>
                <span style="color:#0f172a;font-weight:800;font-family:monospace;">${leadId}</span>
              </div>
              <div>
                <span style="color:#64748b;font-weight:600;display:block;font-size:10px;text-transform:uppercase;">Borrower Name</span>
                <span style="color:#0f172a;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;">${borrowerName}</span>
              </div>
              <div>
                <span style="color:#64748b;font-weight:600;display:block;font-size:10px;text-transform:uppercase;">Amount</span>
                <span style="color:#0d9488;font-weight:800;">${formattedAmount}</span>
              </div>
              <div>
                <span style="color:#64748b;font-weight:600;display:block;font-size:10px;text-transform:uppercase;">Action</span>
                <span style="color:#0d9488;font-weight:800;">${actionName}</span>
              </div>
            </div>
          </div>

          <div style="background:#fffbeb;border:1px solid #fef3c7;border-left:4px solid #f59e0b;padding:10px 12px;border-radius:8px;font-size:11.5px;color:#92400e;line-height:1.45;margin-bottom:18px;">
            ${details || "Please confirm all parameters before proceeding. This action will permanently update the lead workflow."}
          </div>

          <div style="display:flex;gap:10px;justify-content:flex-end;">
            <button id="fl-critical-cancel" style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;padding:8px 16px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;">
              Cancel
            </button>
            <button id="fl-critical-confirm" style="background:${btnBg};color:#fff;border:none;padding:8px 20px;border-radius:10px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(13,148,136,0.35);">
              ${confirmText}
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector("#fl-critical-close").onclick = close;
    overlay.querySelector("#fl-critical-cancel").onclick = close;

    overlay.querySelector("#fl-critical-confirm").onclick = async () => {
      close();
      // Log confirmed critical action
      try {
        const u = getUser();
        const token = getAuthToken();
        const headers = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;
        fetch(`${getApiBase()}/api/credit-management/log-activity`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: actionName,
            details: `Confirmed critical action '${title}' for lead ${leadId}`,
            officerName: u?.name || "Sanction Manager",
            leadId: leadId ? String(leadId).replace(/[^0-9]/g, "") : null
          })
        }).catch(() => {});
      } catch {}

      if (typeof onConfirm === "function") {
        await onConfirm();
      }
    };
  };

  // 6. UNIVERSAL CLICK LOGGING (Disabled to protect cPanel MySQL connection pool under 300+ concurrent users)
  // document.addEventListener("click", ...);

  // Initialize
  const initEngine = () => {
    mountFloatingPresenceWidget();
    sendHeartbeat();
    setInterval(sendHeartbeat, 60000);

    // Initial check for leads, then poll every 60 seconds
    setTimeout(checkNewLeadArrival, 5000);
    setInterval(checkNewLeadArrival, 60000);

    // Smart Tab Visibility listener: only refresh if at least 30s has passed
    let lastTabRefresh = Date.now();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && (Date.now() - lastTabRefresh > 30000)) {
          lastTabRefresh = Date.now();
          sendHeartbeat();
          checkNewLeadArrival();
        }
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEngine);
  } else {
    initEngine();
  }
})();

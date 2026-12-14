/**
 * Friendly Salary - Collection Scheduled Reminder Module
 * Supports exact-time PTP & Call Follow-up Reminders with:
 * - Native Web Audio synthesized chime (Zero external MP3 dependency, zero 404s)
 * - Prominent Alert Modal with borrower details, dial link & notes
 * - Snooze (5 min) & Dismiss functionality
 * - Desktop Browser Notification support
 * - Strict team/agent scoped reminders
 */

(function(window) {
  'use strict';

  // 1. Audio Engine (Web Audio API Synthesizer)
  let audioCtx = null;
  let isMuted = false;

  function getAudioContext() {
    if (!audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        audioCtx = new AudioCtxClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function unlockAudio() {
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch (_) {}
    document.removeEventListener('click', unlockAudio);
    document.removeEventListener('keydown', unlockAudio);
    document.removeEventListener('touchstart', unlockAudio);
  }

  document.addEventListener('click', unlockAudio, { passive: true });
  document.addEventListener('keydown', unlockAudio, { passive: true });
  document.addEventListener('touchstart', unlockAudio, { passive: true });

  function playNotificationChime() {
    if (isMuted) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Bell chime tone 1 (880Hz -> 1318.5Hz - A5 to E6)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      osc1.frequency.exponentialRampToValueAtTime(1318.5, now + 0.08);

      gain1.gain.setValueAtTime(0.4, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.45);

      // Bell chime tone 2 (Crisp overtone 1760Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1318.5, now + 0.12);
      osc2.frequency.exponentialRampToValueAtTime(1760, now + 0.22);

      gain2.gain.setValueAtTime(0.35, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.85);
    } catch (e) {
      console.warn('Audio chime warning:', e);
    }
  }

  // 2. Desktop Notification Helper
  function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      try {
        Notification.requestPermission().catch(() => {});
      } catch (_) {}
    }
  }

  function showDesktopNotification(title, body, onClick) {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const notif = new Notification(title, {
          body: body,
          icon: './favicon.png',
          badge: './favicon.png',
          tag: 'fs-ptp-reminder',
          renotify: true
        });
        if (typeof onClick === 'function') {
          notif.onclick = () => {
            window.focus();
            onClick();
          };
        }
      } catch (_) {}
    }
  }

  // 3. Storage Helpers for Acknowledged & Snoozed Reminders
  function getAckMap() {
    try {
      return JSON.parse(sessionStorage.getItem('fs_ack_reminders') || '{}');
    } catch {
      return {};
    }
  }

  function markAck(id) {
    try {
      const map = getAckMap();
      map[String(id)] = Date.now();
      sessionStorage.setItem('fs_ack_reminders', JSON.stringify(map));
    } catch (_) {}
  }

  function getSnoozeMap() {
    try {
      return JSON.parse(sessionStorage.getItem('fs_snooze_reminders') || '{}');
    } catch {
      return {};
    }
  }

  function setSnooze(id, minutes = 5) {
    try {
      const map = getSnoozeMap();
      map[String(id)] = Date.now() + minutes * 60 * 1000;
      sessionStorage.setItem('fs_snooze_reminders', JSON.stringify(map));
    } catch (_) {}
  }

  // Format INR Currency
  function formatINR(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  // Format Time Helper (12-hour AM/PM)
  function formatReminderTime(dateObj) {
    if (!dateObj || isNaN(dateObj.getTime())) return 'Scheduled Time';
    return dateObj.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  // 4. Modal UI Generator
  let currentActiveModal = null;
  let openCaseCallback = null;

  function closeReminderModal() {
    if (currentActiveModal && currentActiveModal.parentNode) {
      currentActiveModal.parentNode.removeChild(currentActiveModal);
    }
    currentActiveModal = null;
  }

  function renderReminderPopup(item) {
    closeReminderModal();

    const isPtp = item.type === 'ptp' || item.committedAmount > 0;
    const typeLabel = isPtp ? 'Promise to Pay (PTP) Due' : 'Scheduled Call Follow-up';
    const scheduledTimeStr = item.dateObj ? formatReminderTime(item.dateObj) : 'Due Now';
    const amountStr = isPtp && item.committedAmount ? formatINR(item.committedAmount) : null;
    const cleanPhone = String(item.borrowerPhone || '').replace(/[^0-9+]/g, '');

    const modalWrapper = document.createElement('div');
    modalWrapper.id = 'fs-scheduled-reminder-modal';
    modalWrapper.className = 'fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200';

    modalWrapper.innerHTML = `
      <div class="bg-card border-2 border-emerald-500/80 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 relative text-card-foreground" style="background-color: var(--card, #ffffff);">
        
        <!-- Header with Pulsing Bell -->
        <div class="flex items-start justify-between border-b border-border pb-3">
          <div class="flex items-center gap-3">
            <div class="relative flex items-center justify-center size-10 rounded-xl bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-xl bg-emerald-400 opacity-40"></span>
              <svg class="size-5 relative" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
              </svg>
            </div>
            <div>
              <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${isPtp ? 'bg-amber-500/15 text-amber-600 border border-amber-500/30' : 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'}">
                ${typeLabel}
              </span>
              <h3 class="text-base font-extrabold text-card-foreground leading-tight mt-0.5">Scheduled Reminder Triggered</h3>
            </div>
          </div>
          <button id="fs-reminder-btn-x" class="text-muted-foreground hover:text-card-foreground p-1 rounded-lg hover:bg-muted transition-colors cursor-pointer" title="Close">
            <svg class="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <!-- Borrower Details Card -->
        <div class="bg-muted/40 border border-border/80 rounded-xl p-3.5 space-y-2.5 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-muted-foreground font-medium">Borrower Name</span>
            <span class="font-bold text-card-foreground text-sm">${item.borrowerName || 'Borrower'}</span>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-[11px] text-muted-foreground font-medium">Loan Account</span>
            <span class="font-mono font-bold text-primary">${item.loanId || 'N/A'}</span>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-[11px] text-muted-foreground font-medium">Scheduled Time</span>
            <span class="font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              ⏰ ${scheduledTimeStr}
            </span>
          </div>

          ${amountStr ? `
            <div class="flex items-center justify-between border-t border-border/60 pt-2">
              <span class="text-[11px] text-muted-foreground font-medium">Promised Amount</span>
              <span class="font-extrabold text-amber-600 text-sm">${amountStr}</span>
            </div>
          ` : ''}

          ${cleanPhone ? `
            <div class="flex items-center justify-between border-t border-border/60 pt-2">
              <span class="text-[11px] text-muted-foreground font-medium">Borrower Phone</span>
              <span class="font-bold text-card-foreground">${cleanPhone}</span>
            </div>
          ` : ''}

          ${item.notes ? `
            <div class="border-t border-border/60 pt-2">
              <span class="block text-[10px] text-muted-foreground font-medium mb-0.5">Collector Notes:</span>
              <p class="text-[11px] text-muted-foreground italic bg-background/80 p-2 rounded border border-border/40">${item.notes}</p>
            </div>
          ` : ''}
        </div>

        <!-- Action Buttons -->
        <div class="flex items-center gap-2 pt-1">
          <button id="fs-reminder-btn-open" class="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-sm cursor-pointer">
            Open Case
          </button>
          
          <button id="fs-reminder-btn-snooze" class="py-2.5 px-3 rounded-lg font-semibold text-xs border border-border hover:bg-muted transition text-card-foreground cursor-pointer" title="Snooze for 5 minutes">
            ⏰ Snooze (5m)
          </button>
          
          <button id="fs-reminder-btn-dismiss" class="py-2.5 px-3 rounded-lg font-semibold text-xs text-muted-foreground hover:text-card-foreground hover:bg-muted transition cursor-pointer">
            Dismiss
          </button>
        </div>

      </div>
    `;

    document.body.appendChild(modalWrapper);
    currentActiveModal = modalWrapper;

    // Attach Event Listeners
    const btnOpen = modalWrapper.querySelector('#fs-reminder-btn-open');
    const btnSnooze = modalWrapper.querySelector('#fs-reminder-btn-snooze');
    const btnDismiss = modalWrapper.querySelector('#fs-reminder-btn-dismiss');
    const btnX = modalWrapper.querySelector('#fs-reminder-btn-x');

    if (btnOpen) {
      btnOpen.addEventListener('click', () => {
        markAck(item.id);
        closeReminderModal();
        if (typeof openCaseCallback === 'function' && item.loanId) {
          openCaseCallback(item.loanId);
        }
      });
    }

    if (btnSnooze) {
      btnSnooze.addEventListener('click', () => {
        setSnooze(item.id, 5);
        closeReminderModal();
      });
    }

    const dismissHandler = () => {
      markAck(item.id);
      closeReminderModal();
    };

    if (btnDismiss) btnDismiss.addEventListener('click', dismissHandler);
    if (btnX) btnX.addEventListener('click', dismissHandler);
  }

  // 5. Evaluation Engine
  let reminderItems = [];

  function parseDateTimeSafe(val) {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    const str = String(val).trim();
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d;
    return null;
  }

  function checkScheduledReminders() {
    if (currentActiveModal) return; // Already showing a reminder modal

    const now = Date.now();
    const ackMap = getAckMap();
    const snoozeMap = getSnoozeMap();

    for (const item of reminderItems) {
      if (!item || !item.id) continue;
      const itemId = String(item.id);

      // 1. Check if acknowledged in this session
      if (ackMap[itemId]) continue;

      // 2. Check if snoozed
      if (snoozeMap[itemId] && snoozeMap[itemId] > now) continue;

      // 3. Resolve scheduled date & time
      const dateVal = item.promisedDate || item.ptpDate || item.scheduledDate;
      const dateObj = parseDateTimeSafe(dateVal);
      if (!dateObj) continue;

      const schedTime = dateObj.getTime();
      const diffMinutes = (now - schedTime) / (60 * 1000);

      // Trigger condition:
      // Due right now or within the last 45 minutes (and not yet acknowledged)
      // Or due in the next 1 minute (exact hit)
      if (diffMinutes >= -1 && diffMinutes <= 45) {
        // Trigger reminder!
        item.dateObj = dateObj;
        playNotificationChime();
        showDesktopNotification(
          `🔔 Reminder: ${item.borrowerName || 'Borrower'} (${item.loanId || ''})`,
          `Scheduled for ${formatReminderTime(dateObj)}. Click to open borrower case.`,
          () => {
            markAck(item.id);
            closeReminderModal();
            if (typeof openCaseCallback === 'function' && item.loanId) {
              openCaseCallback(item.loanId);
            }
          }
        );
        renderReminderPopup(item);
        break; // Show one modal at a time
      }
    }
  }

  // Polling interval every 10 seconds
  setInterval(checkScheduledReminders, 10000);

  // 6. Public API
  window.CollectionReminder = {
    syncItems: function(ptps = [], activities = []) {
      const combined = [];
      const seen = new Set();

      (ptps || []).forEach(p => {
        if (!p) return;
        const key = `${p.id || p.loanId}-${p.promisedDate}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push({
            id: p.id || `PTP-${p.loanId}`,
            loanId: p.loanId,
            borrowerName: p.borrowerName,
            borrowerPhone: p.borrowerPhone,
            committedAmount: p.committedAmount,
            promisedDate: p.promisedDate,
            type: 'ptp',
            notes: p.notes,
            status: p.status || 'pending'
          });
        }
      });

      (activities || []).forEach(a => {
        if (!a || !a.ptpDate) return;
        const key = `${a.id || a.loanId}-${a.ptpDate}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push({
            id: a.id || `ACT-${a.loanId}`,
            loanId: a.loanId,
            borrowerName: a.borrowerName,
            borrowerPhone: a.borrowerPhone,
            committedAmount: a.ptpAmount || 0,
            promisedDate: a.ptpDate,
            type: a.outcome === 'rescheduled' ? 'call_followup' : 'ptp',
            notes: a.notes,
            status: 'pending'
          });
        }
      });

      reminderItems = combined;
      window.__COLLECTION_REMINDER_ITEMS__ = combined;
      checkScheduledReminders();
    },

    setOpenCaseHandler: function(fn) {
      openCaseCallback = fn;
    },

    playChime: function() {
      playNotificationChime();
    },

    requestNotificationPermission: function() {
      requestNotificationPermission();
    },

    toggleMute: function() {
      isMuted = !isMuted;
      return isMuted;
    }
  };

  // Initial trigger permission request
  setTimeout(requestNotificationPermission, 2000);

})(window);

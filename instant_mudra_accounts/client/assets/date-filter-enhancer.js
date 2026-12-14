/**
 * ==============================================================================
 * Instant Mudra Account Panel - Universal Date Range Filter Enhancer
 * Adds Date Filter (From/To, Today, Yesterday, This Week, This Month) to Every Page
 * ==============================================================================
 */

(function () {
  'use strict';

  // State
  const state = {
    fromDate: null, // 'YYYY-MM-DD'
    toDate: null,   // 'YYYY-MM-DD'
    activePreset: 'all', // 'today' | 'yesterday' | 'this_week' | 'this_month' | 'all'
    isFiltering: false,
  };

  /**
   * Helper: format Date object to 'YYYY-MM-DD'
   */
  function formatDateYMD(d) {
    if (!d || isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Parse arbitrary date string into Date object
   */
  function parseAnyDate(str) {
    if (!str) return null;
    if (str instanceof Date) return isNaN(str.getTime()) ? null : str;
    const s = String(str).trim();
    if (!s || s === '—' || s === '-' || s.length < 4) return null;

    // 1. ISO format: YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (ymd) {
      const year = parseInt(ymd[1], 10);
      const month = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime())) return d;
    }

    // 2. DMY format: DD-MM-YYYY or DD/MM/YYYY
    const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const month = parseInt(dmy[2], 10) - 1;
      const year = parseInt(dmy[3], 10);
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime())) return d;
    }

    // 3. Textual Indian / English format: e.g. "08 Oct 2026", "08 Oct 2026, 02:07 PM", "Oct 08, 2026"
    const cleanStr = s.replace(/Sept/i, 'Sep').replace(/,/g, ' ');
    const textDateMatch = cleanStr.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})/i) ||
                          cleanStr.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})\s+(\d{4})/i);

    if (textDateMatch) {
      const parsed = new Date(cleanStr);
      if (!isNaN(parsed.getTime())) return parsed;
    }

    const generic = new Date(s);
    if (!isNaN(generic.getTime()) && generic.getFullYear() > 2000 && generic.getFullYear() < 2100) {
      return generic;
    }

    return null;
  }

  /**
   * Calculate preset date ranges based on local today
   */
  function getPresetRange(preset) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayStr = formatDateYMD(today);

    switch (preset) {
      case 'today':
        return { from: todayStr, to: todayStr };

      case 'yesterday': {
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        const yStr = formatDateYMD(y);
        return { from: yStr, to: yStr };
      }

      case 'this_week': {
        // Monday of current week
        const d = new Date(today);
        const day = d.getDay(); // 0 is Sunday, 1 is Monday
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        d.setDate(diff);
        return { from: formatDateYMD(d), to: todayStr };
      }

      case 'this_month': {
        const d = new Date(today.getFullYear(), today.getMonth(), 1);
        return { from: formatDateYMD(d), to: todayStr };
      }

      case 'all':
      default:
        return { from: null, to: null };
    }
  }

  /**
   * Create or update the Date Filter Bar DOM inside <main>
   */
  function ensureDateFilterBar() {
    const main = document.querySelector('main');
    if (!main) return null;

    let bar = document.getElementById('fl-date-filter-bar');
    if (bar && bar.parentElement === main) {
      return bar;
    }

    // Nav element inside main
    const nav = main.querySelector('nav');
    if (!nav) return null;

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'fl-date-filter-bar';
      bar.className = 'fl-date-filter-wrapper';

      bar.innerHTML = `
        <div class="fl-date-filter-inner">
          <div class="fl-date-filter-left">
            <div class="fl-filter-brand-tag">
              <span class="fl-filter-icon">📅</span>
              <span>Filter by Date</span>
            </div>

            <div class="fl-date-inputs-cluster">
              <div class="fl-date-input-group" title="From Date (inclusive)">
                <span class="fl-date-label">From:</span>
                <input type="date" id="fl-filter-from" class="fl-date-input" aria-label="From Date" />
              </div>

              <span class="fl-date-separator">→</span>

              <div class="fl-date-input-group" title="To Date (inclusive)">
                <span class="fl-date-label">To:</span>
                <input type="date" id="fl-filter-to" class="fl-date-input" aria-label="To Date" />
              </div>
            </div>

            <div class="fl-date-presets-cluster">
              <button type="button" class="fl-preset-btn ${state.activePreset === 'today' ? 'is-active' : ''}" data-preset="today">Today</button>
              <button type="button" class="fl-preset-btn ${state.activePreset === 'yesterday' ? 'is-active' : ''}" data-preset="yesterday">Yesterday</button>
              <button type="button" class="fl-preset-btn ${state.activePreset === 'this_week' ? 'is-active' : ''}" data-preset="this_week">This Week</button>
              <button type="button" class="fl-preset-btn ${state.activePreset === 'this_month' ? 'is-active' : ''}" data-preset="this_month">This Month</button>
              <button type="button" class="fl-preset-btn ${state.activePreset === 'all' ? 'is-active' : ''}" data-preset="all">All Time</button>
            </div>
          </div>

          <div class="fl-date-filter-right">
            <span id="fl-filter-count-badge" class="fl-filter-badge">
              <span>●</span> <span id="fl-badge-text">All Records</span>
            </span>
            <button type="button" id="fl-filter-clear-btn" class="fl-clear-btn" title="Reset date filters" style="display: none;">
              ✕ Reset
            </button>
          </div>
        </div>
      `;

      // Event handlers
      const fromInput = bar.querySelector('#fl-filter-from');
      const toInput = bar.querySelector('#fl-filter-to');
      const clearBtn = bar.querySelector('#fl-filter-clear-btn');
      const presetBtns = bar.querySelectorAll('.fl-preset-btn');

      fromInput.addEventListener('change', () => {
        state.fromDate = fromInput.value || null;
        state.activePreset = 'custom';
        updateActivePresetButtons(bar);
        applyDateFilter();
      });

      toInput.addEventListener('change', () => {
        state.toDate = toInput.value || null;
        state.activePreset = 'custom';
        updateActivePresetButtons(bar);
        applyDateFilter();
      });

      presetBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = btn.getAttribute('data-preset');
          setPreset(preset, bar);
        });
      });

      clearBtn.addEventListener('click', () => {
        setPreset('all', bar);
      });
    }

    // Insert right below nav
    if (nav.nextSibling) {
      main.insertBefore(bar, nav.nextSibling);
    } else {
      main.appendChild(bar);
    }

    return bar;
  }

  function setPreset(preset, barEl) {
    state.activePreset = preset;
    const range = getPresetRange(preset);
    state.fromDate = range.from;
    state.toDate = range.to;

    const bar = barEl || document.getElementById('fl-date-filter-bar');
    if (bar) {
      const fromInput = bar.querySelector('#fl-filter-from');
      const toInput = bar.querySelector('#fl-filter-to');
      if (fromInput) fromInput.value = state.fromDate || '';
      if (toInput) toInput.value = state.toDate || '';
      updateActivePresetButtons(bar);
    }

    applyDateFilter();
  }

  function updateActivePresetButtons(bar) {
    if (!bar) return;
    const presetBtns = bar.querySelectorAll('.fl-preset-btn');
    presetBtns.forEach((btn) => {
      const p = btn.getAttribute('data-preset');
      if (p === state.activePreset) {
        btn.classList.add('is-active');
      } else {
        btn.classList.remove('is-active');
      }
    });

    const clearBtn = bar.querySelector('#fl-filter-clear-btn');
    if (clearBtn) {
      clearBtn.style.display = (state.fromDate || state.toDate) ? 'inline-flex' : 'none';
    }
  }

  /**
   * Extract best date candidate from a table row or card element
   */
  function extractElementDate(el) {
    if (!el) return null;

    // Check data attributes
    const attrDate = el.getAttribute('data-date') ||
                     el.getAttribute('data-disbursed-date') ||
                     el.getAttribute('data-created-at');
    if (attrDate) {
      const d = parseAnyDate(attrDate);
      if (d) return d;
    }

    // Check specific table columns
    const cells = el.querySelectorAll ? el.querySelectorAll('td') : [];
    for (const cell of cells) {
      const txt = (cell.innerText || cell.textContent || '').trim();
      const d = parseAnyDate(txt);
      if (d) return d;
    }

    // Fallback: search all child text nodes
    const fullText = (el.innerText || el.textContent || '').trim();
    return parseAnyDate(fullText);
  }

  /**
   * Filter visible tables and cards based on [state.fromDate, state.toDate]
   */
  function applyDateFilter() {
    if (state.isFiltering) return;
    state.isFiltering = true;

    try {
      const fromObj = state.fromDate ? new Date(state.fromDate + 'T00:00:00') : null;
      const toObj = state.toDate ? new Date(state.toDate + 'T23:59:59') : null;
      const hasFilter = Boolean(fromObj || toObj);

      let totalItems = 0;
      let visibleItems = 0;

      // 1. Process table rows across any visible table
      const tables = document.querySelectorAll('main table');
      tables.forEach((table) => {
        const rows = table.querySelectorAll('tbody tr:not(.fl-filter-empty-row)');
        let tableVisibleCount = 0;

        rows.forEach((row) => {
          totalItems++;
          const d = extractElementDate(row);

          let matches = true;
          if (d) {
            if (fromObj && d < fromObj) matches = false;
            if (toObj && d > toObj) matches = false;
          }

          if (matches) {
            row.classList.remove('fl-row-hidden');
            visibleItems++;
            tableVisibleCount++;
          } else {
            row.classList.add('fl-row-hidden');
          }
        });

        // Handle empty table row notice
        let emptyRow = table.querySelector('.fl-filter-empty-row');
        if (rows.length > 0 && tableVisibleCount === 0 && hasFilter) {
          if (!emptyRow) {
            const colCount = table.querySelectorAll('thead th').length || 8;
            emptyRow = document.createElement('tr');
            emptyRow.className = 'fl-filter-empty-row';
            emptyRow.innerHTML = `<td colspan="${colCount}">No records found for selected date range (${state.fromDate || 'Start'} to ${state.toDate || 'Present'}).</td>`;
            const tbody = table.querySelector('tbody');
            if (tbody) tbody.appendChild(emptyRow);
          } else {
            emptyRow.style.display = '';
          }
        } else if (emptyRow) {
          emptyRow.style.display = 'none';
        }
      });

      // 2. Process cards in grid view (e.g. Disbursal queue cards or Overview borrower cards)
      const cardContainers = document.querySelectorAll('main .grid, main .flex.flex-col.gap-3');
      cardContainers.forEach((container) => {
        const cards = container.querySelectorAll('.bg-card, .border.rounded-xl, .border.rounded-2xl');
        cards.forEach((card) => {
          // Skip the date filter bar itself or hero banners
          if (card.id === 'fl-date-filter-bar' || card.closest('#fl-date-filter-bar') || card.classList.contains('fundlelo-hero-banner') || card.classList.contains('friendly-salary-hero-banner')) {
            return;
          }

          // Check if it's a borrower or lead card
          const cardText = card.innerText || '';
          if (!cardText.includes('Lead:') && !cardText.includes('Sanctioned') && !cardText.includes('Borrower') && !cardText.includes('Account')) {
            return;
          }

          totalItems++;
          const d = extractElementDate(card);

          let matches = true;
          if (d) {
            if (fromObj && d < fromObj) matches = false;
            if (toObj && d > toObj) matches = false;
          }

          if (matches) {
            card.classList.remove('fl-card-hidden');
            visibleItems++;
          } else {
            card.classList.add('fl-card-hidden');
          }
        });
      });

      // Update badge text and count indicator
      const bar = document.getElementById('fl-date-filter-bar');
      if (bar) {
        const badge = bar.querySelector('#fl-filter-count-badge');
        const badgeText = bar.querySelector('#fl-badge-text');

        if (badge && badgeText) {
          if (hasFilter) {
            badge.classList.add('has-filter');
            badgeText.textContent = `Showing ${visibleItems} of ${totalItems} records`;
          } else {
            badge.classList.remove('has-filter');
            badgeText.textContent = totalItems > 0 ? `Showing all ${totalItems} records` : 'All Records';
          }
        }
      }
    } catch (err) {
      console.warn('[InstantMudraDateFilter] filter error:', err);
    } finally {
      state.isFiltering = false;
    }
  }

  // Periodic watcher to keep filter active across React re-renders and tab switches
  let lastUrl = window.location.href;
  setInterval(() => {
    if (!document.hidden) {
      ensureDateFilterBar();
      if (state.fromDate || state.toDate) {
        applyDateFilter();
      }
    }
  }, 400);

  // Initial boot
  window.addEventListener('DOMContentLoaded', () => {
    ensureDateFilterBar();
  });

  // Global API exposure
  window.FriendlySalaryDateFilter = window.FundleloDateFilter = {
    setPreset,
    applyDateFilter,
    getState: () => ({ ...state }),
  };
})();

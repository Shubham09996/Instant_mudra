// Professional Web Audio Synthesizer for Notifications & Follow-up Chimes
// Does not require external MP3/WAV files - 100% offline, zero-latency, cross-browser

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// Ensure audio context is unlocked on first user touch/click
if (typeof window !== 'undefined') {
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    window.removeEventListener('click', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  };
  window.addEventListener('click', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
}

/**
 * Plays a rich, pleasant 3-tone chime for Follow-up Reminders (D5 -> G5 -> B5)
 */
export function playFollowUpChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0.0, dur: 0.22 },   // D5
      { freq: 783.99, start: 0.12, dur: 0.28 },  // G5
      { freq: 987.77, start: 0.25, dur: 0.55 },  // B5
      { freq: 1174.66, start: 0.38, dur: 0.70 }  // D6 (high bell shimmer)
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      // Bell envelope (instant attack, exponential decay)
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.35, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + dur);
    });
  } catch (err) {
    console.warn('[SoundEffects] Follow-up chime note:', err);
  }
}

/**
 * Plays an energetic 2-tone melodic chime for New Leads
 */
export function playNewLeadChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.2 },   // C5
      { freq: 659.25, start: 0.1, dur: 0.25 },  // E5
      { freq: 783.99, start: 0.2, dur: 0.45 }   // G5
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.28, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + dur);
    });
  } catch (err) {
    console.warn('[SoundEffects] New lead chime note:', err);
  }
}

/**
 * Triggers browser desktop notification with sound and user focus
 */
export async function sendDesktopNotification(
  title: string, 
  options: { body: string; tag?: string; icon?: string; onClick?: () => void }
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;

  try {
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }

    if (perm === 'granted') {
      const notif = new Notification(title, {
        body: options.body,
        icon: options.icon || '/assets/favicon.png',
        tag: options.tag || `friendly-${Date.now()}`
      });

      notif.onclick = () => {
        window.focus();
        if (options.onClick) options.onClick();
        notif.close();
      };
    }
  } catch (err) {
    console.warn('[DesktopNotification] Notice:', err);
  }
}

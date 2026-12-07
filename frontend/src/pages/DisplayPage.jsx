import { Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQueueSocket } from '../hooks/useQueueSocket';
import { fetchDisplayData } from '../services/publicService';
import { extractErrorMessage } from '../utils/errors';

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq, startOffset, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playTone(587.33, 0, 0.25);
    playTone(880.0, 0.18, 0.45);

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore browser audio errors
  }
}

export default function DisplayPage() {
  const { queueId } = useParams();

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  const seenCalledIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  const loadDisplay = useCallback(async () => {
    try {
      const res = await fetchDisplayData(queueId);
      setData(res);
      setError(null);

      const calledTokens = (res.nowServing || []).filter((t) => t.status === 'CALLED');
      const currentCalledIds = new Set(calledTokens.map((t) => t.id));

      if (initializedRef.current && soundEnabled && res.displaySettings?.tvChimeEnabled) {
        const hasNewCall = calledTokens.some((t) => !seenCalledIdsRef.current.has(t.id));
        if (hasNewCall) {
          playNotificationChime();
        }
      }

      seenCalledIdsRef.current = currentCalledIds;
      initializedRef.current = true;
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load waiting area display'));
    }
  }, [queueId, soundEnabled]);

  const { connected: socketConnected } = useQueueSocket({
    roomType: queueId ? 'display' : null,
    roomParams: { queueId },
    onResync: loadDisplay,
    onEvent: (eventName) => {
      if (eventName === 'queue:updated') {
        loadDisplay();
      }
    },
  });

  useEffect(() => {
    loadDisplay();
    if (socketConnected) return undefined;
    const poll = setInterval(loadDisplay, 10000);
    return () => clearInterval(poll);
  }, [loadDisplay, socketConnected]);

  useEffect(() => {
    const tick = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      playNotificationChime();
    }
  };

  const formattedTime = (() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: data?.business?.timezone || undefined,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(clock);
    } catch {
      return clock.toLocaleTimeString();
    }
  })();

  if (error && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060913] p-6 text-white">
        <div className="max-w-md rounded-3xl border border-rose-800/60 bg-rose-950/30 p-8 text-center">
          <h1 className="text-2xl font-bold">Display Unavailable</h1>
          <p className="mt-2 text-sm text-rose-200">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden bg-[#060913] text-white">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-emerald-600/15 blur-3xl" />

      <header className="relative border-b border-white/10 bg-slate-900/60 px-6 py-4 backdrop-blur-md sm:px-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-600 text-base font-extrabold text-white shadow-glow">
              QL
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                {data?.business?.name || 'QueueLess Display'}
              </h1>
              <p className="text-xs font-medium text-slate-400 sm:text-sm">
                {data?.queue?.name} • {data?.queue?.service?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                socketConnected
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  socketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {socketConnected ? 'LIVE' : 'SYNCING'}
            </span>

            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                data?.sessionStatus === 'OPEN'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : data?.sessionStatus === 'PAUSED'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-slate-700 text-slate-300'
              }`}
            >
              {data?.sessionStatus || 'LOADING'}
            </span>

            <button
              type="button"
              data-testid="chime-toggle-btn"
              onClick={toggleSound}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                soundEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>{soundEnabled ? 'Chime: ON' : 'Enable Chime'}</span>
            </button>

            <span className="font-mono text-xl font-bold tabular-nums text-white sm:text-2xl">
              {formattedTime}
            </span>
          </div>
        </div>
      </header>

      <main className="relative mx-auto grid w-full max-w-7xl flex-1 gap-6 p-6 sm:p-10 lg:grid-cols-12">
        {/* NOW SERVING */}
        <section data-testid="now-serving-section" className="flex flex-col rounded-3xl border border-white/10 bg-slate-900/70 p-8 backdrop-blur lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold uppercase tracking-[0.18em] text-emerald-400 sm:text-xl">
              Now Serving
            </h2>
            <span className="rounded-full border border-white/10 bg-white/5 px-3.5 py-1 text-sm font-semibold text-slate-300">
              {data?.waitingCount ?? 0} waiting
            </span>
          </div>

          <div className="mt-8 flex flex-1 flex-col justify-center">
            {!data || data.nowServing.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.02] p-14 text-center">
                <p className="text-3xl font-bold text-slate-300">
                  Ready for the next guest
                </p>
                <p className="mt-2 text-base text-slate-400">
                  Scan the entrance QR code with your phone camera to get a digital token.
                </p>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2">
                {data.nowServing.map((tok) => {
                  const isCalled = tok.status === 'CALLED';
                  return (
                    <div
                      key={tok.id}
                      className={`rounded-3xl border p-8 text-center transition ${
                        isCalled
                          ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/20 to-amber-500/5 shadow-2xl shadow-amber-500/15'
                          : 'border-emerald-500/40 bg-gradient-to-b from-emerald-500/15 to-emerald-500/5'
                      }`}
                    >
                      <span
                        className={`inline-block rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
                          isCalled
                            ? 'bg-amber-400 text-slate-950 animate-pulse'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {isCalled ? 'Calling Now' : 'Serving'}
                      </span>
                      <p className="mt-5 font-mono text-6xl font-extrabold tracking-tight text-white sm:text-7xl xl:text-8xl">
                        {tok.tokenCode}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* UP NEXT */}
        <section data-testid="up-next-section" className="flex flex-col rounded-3xl border border-white/10 bg-slate-900/70 p-8 backdrop-blur lg:col-span-4">
          <h2 className="text-lg font-extrabold uppercase tracking-[0.18em] text-sky-400 sm:text-xl">
            Up Next
          </h2>

          <div className="mt-6 flex-1 space-y-3">
            {!data || data.upNext.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
                No waiting tokens right now.
              </div>
            ) : (
              data.upNext.map((tok, idx) => (
                <div
                  key={tok.id}
                  className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4"
                >
                  <span className="font-mono text-3xl font-extrabold tracking-tight text-white">
                    {tok.tokenCode}
                  </span>
                  <span className="rounded-xl bg-white/10 px-3 py-1 text-xs font-bold text-slate-300">
                    #{idx + 1} next
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </main>

      <footer className="relative border-t border-white/10 px-6 py-3 text-center text-xs text-slate-400">
        QueueLess — Skip the line. Save your time.
      </footer>
    </div>
  );
}

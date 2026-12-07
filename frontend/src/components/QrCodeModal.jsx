import { Check, Copy, Download, ExternalLink, QrCode, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchBusinessQr } from '../services/businessService';
import { extractErrorMessage } from '../utils/errors';

export default function QrCodeModal({ open, onClose, queueId = null, target = 'join', title }) {
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCopied(false);

    fetchBusinessQr({ queueId, target })
      .then((data) => {
        if (!cancelled) setQrData(data);
      })
      .catch((err) => {
        if (!cancelled) setError(extractErrorMessage(err, 'Failed to generate QR code'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, queueId, target]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!qrData?.targetUrl) return;
    try {
      await navigator.clipboard.writeText(qrData.targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleDownloadPng = () => {
    if (!qrData?.qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrData.qrDataUrl;
    link.download = `queueless-${qrData.businessSlug}${qrData.queue ? `-${qrData.queue.name.toLowerCase().replace(/\s+/g, '-')}` : ''}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <QrCode className="h-4 w-4" />
            </span>
            <h3 className="text-base font-extrabold text-slate-900">
              {title || 'QueueLess QR Code'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">
          {loading && (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              Generating QR code...
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          )}

          {!loading && !error && qrData && (
            <div className="space-y-4 text-center">
              {/* Printable-style Standee Card */}
              <div className="rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  {qrData.businessName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Scan with your phone camera to skip the line
                </p>
                <div className="mt-3 inline-block rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <img
                    src={qrData.qrDataUrl}
                    alt="QueueLess QR Code"
                    className="h-52 w-52 object-contain"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Target URL
                </p>
                <p className="mt-1 break-all font-mono text-xs text-slate-800">
                  {qrData.targetUrl}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </button>
                <a
                  href={qrData.targetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
                >
                  <span>Open</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

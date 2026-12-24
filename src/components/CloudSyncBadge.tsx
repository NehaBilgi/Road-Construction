import React, { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, RefreshCw, AlertTriangle, UploadCloud, DownloadCloud } from 'lucide-react';
import {
  CloudSyncStatus,
  getCloudStatus,
  pushAllLocalToCloud,
  subscribeCloudStatus,
  syncNow
} from '../lib/cloudStorage';

export const CloudSyncBadge: React.FC = () => {
  const [status, setStatus] = useState<CloudSyncStatus>(() => getCloudStatus());
  const [isBusy, setIsBusy] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeCloudStatus(setStatus);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [isOpen]);

  const handlePullSync = async () => {
    if (isBusy || status.state === 'disabled') return;
    setIsBusy(true);
    setFeedback(null);
    try {
      await syncNow();
      setFeedback('Synced latest cloud data.');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePushAll = async () => {
    if (isBusy || status.state === 'disabled') return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const result = await pushAllLocalToCloud();
      setFeedback(
        result.ok
          ? `Uploaded ${result.count} datasets to cloud.`
          : result.error || 'Upload failed.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const syncing = isBusy || status.state === 'syncing';

  const config = (() => {
    switch (status.state) {
      case 'synced':
        return {
          label: status.pendingCount > 0 ? `Syncing (${status.pendingCount})` : 'Synced',
          classes: 'text-emerald-400 border-emerald-800/60 bg-emerald-950/30 hover:bg-emerald-950/50',
          icon: syncing ? RefreshCw : Cloud
        };
      case 'syncing':
        return {
          label: 'Syncing...',
          classes: 'text-blue-400 border-blue-800/60 bg-blue-950/30',
          icon: RefreshCw
        };
      case 'offline':
        return {
          label: status.pendingCount > 0 ? `Offline (${status.pendingCount})` : 'Offline',
          classes: 'text-amber-400 border-amber-800/60 bg-amber-950/30 hover:bg-amber-950/50',
          icon: CloudOff
        };
      case 'error':
        return {
          label: 'Sync Error',
          classes: 'text-rose-400 border-rose-800/60 bg-rose-950/30 hover:bg-rose-950/50',
          icon: AlertTriangle
        };
      case 'disabled':
      default:
        return {
          label: 'Local Only',
          classes: 'text-amber-300 border-amber-700/60 bg-amber-950/40 hover:bg-amber-950/60',
          icon: CloudOff
        };
    }
  })();

  const Icon = config.icon;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setFeedback(null);
        }}
        title={status.errorMessage || 'Cloud sync status & controls'}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${config.classes}`}
      >
        <Icon className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
        <span className="hidden sm:inline whitespace-nowrap">{config.label}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-[#121927] border border-[#1E293B] rounded-2xl shadow-2xl p-3 z-50 text-xs space-y-2.5 text-slate-200">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">Cloud Sync Status</span>
              <span className="font-mono text-[10px] uppercase text-slate-400">
                {status.state}
                {status.realtimeConnected ? ' • live' : ''}
              </span>
            </div>
            {status.lastSyncedAt && (
              <div className="text-[11px] text-slate-400">
                Last synced: {new Date(status.lastSyncedAt).toLocaleTimeString()}
              </div>
            )}
            {status.pendingCount > 0 && (
              <div className="text-[11px] text-amber-400">
                {status.pendingCount} pending change(s) waiting to upload.
              </div>
            )}
            {status.errorMessage && (
              <div className="text-[11px] text-rose-300 bg-rose-950/40 border border-rose-800/50 rounded-lg p-2">
                {status.errorMessage}
              </div>
            )}
            {feedback && (
              <div className="text-[11px] text-emerald-300 bg-emerald-950/40 border border-emerald-800/50 rounded-lg p-2">
                {feedback}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              disabled={isBusy || status.state === 'disabled'}
              onClick={() => void handlePullSync()}
              className="w-full py-2 px-3 rounded-xl bg-[#162032] hover:bg-[#1f2d47] border border-[#2b3a58] text-slate-100 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <DownloadCloud className="w-3.5 h-3.5 text-blue-400" />
              <span>Sync / Pull from Cloud</span>
            </button>

            <button
              type="button"
              disabled={isBusy || status.state === 'disabled'}
              onClick={() => void handlePushAll()}
              className="w-full py-2 px-3 rounded-xl bg-blue-600/20 hover:bg-blue-600 border border-blue-500/40 text-blue-200 hover:text-white font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Push This Device → Cloud</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CloudSyncBadge;

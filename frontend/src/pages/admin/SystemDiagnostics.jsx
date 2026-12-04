// frontend/src/pages/admin/SystemDiagnostics.jsx
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FaArrowLeft,
  FaCheckCircle,
  FaDatabase,
  FaDownload,
  FaExclamationTriangle,
  FaHeartbeat,
  FaPlay,
  FaServer,
  FaShieldAlt,
  FaSyncAlt,
  FaWifi,
} from 'react-icons/fa';
import API from '../../services/api';
import { useToast } from '../../components/ui/ToastProvider';
import Spinner from '../../components/common/Spinner';

const Badge = ({ ok, label }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider border ${
      ok
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    }`}
  >
    <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-rose-400'}`} />
    {label}
  </span>
);

export default function SystemDiagnostics() {
  const { add } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [summary, setSummary] = useState(null);
  const [indexes, setIndexes] = useState(null);
  const [errorsData, setErrorsData] = useState(null);
  const [probeResult, setProbeResult] = useState(null);
  const [probing, setProbing] = useState(false);
  const [activeSection, setActiveSection] = useState('health');

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const [sumRes, idxRes, errRes] = await Promise.all([
        API.get('/admin/diagnostics/summary'),
        API.get('/admin/diagnostics/indexes'),
        API.get('/admin/diagnostics/errors'),
      ]);
      setSummary(sumRes.data?.data || sumRes.data);
      setIndexes(idxRes.data?.data || idxRes.data);
      setErrorsData(errRes.data?.data || errRes.data);
    } catch (err) {
      if (!silent) add(err.response?.data?.message || 'Failed to load diagnostics telemetry', { type: 'error' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [add]);

  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(() => fetchAll(true), 5000);
    return () => clearInterval(id);
  }, [autoRefresh, fetchAll]);

  const handleRunProbes = async () => {
    setProbing(true);
    try {
      const res = await API.post('/admin/diagnostics/test-endpoints');
      const data = res.data?.data || res.data;
      setProbeResult(data);
      add(`Probes completed: ${data?.passed || 0}/${data?.total || 0} healthy`, {
        type: data?.passed === data?.total ? 'success' : 'info',
      });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to execute probes', { type: 'error' });
    } finally {
      setProbing(false);
    }
  };

  const handleExportReport = async () => {
    try {
      const res = await API.get('/admin/diagnostics/export');
      const payload = res.data;
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `socialverse-diagnostics-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      add('Diagnostic snapshot exported as JSON', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Export failed', { type: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const telemetry = summary?.telemetry || {};
  const integrations = summary?.integrations || {};
  const dbOk = summary?.database?.status === 'connected';
  const redisOk = summary?.redis?.status === 'connected';

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-6 pb-24 text-[#F7F7FC] font-sans">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <Link
            to="/admin/dashboard"
            className="mb-2 inline-flex items-center gap-2 text-xs font-bold text-[#00F2FE] hover:underline"
          >
            <FaArrowLeft /> Back to Admin Command Matrix
          </Link>
          <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[#00F2FE]">
            <FaShieldAlt /> Founder Enclave Telemetry Center
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight font-display">
            System Health &amp; Diagnostics
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              autoRefresh
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-[#CBD5E1] border-white/10 hover:bg-white/10'
            }`}
          >
            {autoRefresh ? 'Live Polling: 5s ON' : 'Live Polling: OFF'}
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => fetchAll(false)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 border border-white/10 transition disabled:opacity-60"
          >
            <FaSyncAlt className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            disabled={probing}
            onClick={handleRunProbes}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#00F2FE]/20 text-[#00F2FE] hover:bg-[#00F2FE]/30 border border-[#00F2FE]/40 transition disabled:opacity-60"
          >
            <FaPlay /> {probing ? 'Running Probes...' : 'Run Safe Endpoint Probes'}
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 border border-indigo-500/40 transition"
          >
            <FaDownload /> Export JSON
          </button>
        </div>
      </div>

      {/* Top Core Subsystems Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A5A9BB]">MongoDB Core</span>
            <FaDatabase className="text-[#00F2FE]" />
          </div>
          <div className="flex items-center justify-between">
            <Badge ok={dbOk} label={summary?.database?.status || 'unknown'} />
            <span className="font-mono text-xs text-[#CBD5E1]">
              {summary?.database?.pingMs != null ? `${summary.database.pingMs} ms` : '—'}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-[#94A3B8] truncate">DB: {summary?.database?.name || 'n/a'}</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A5A9BB]">Redis Cache &amp; PubSub</span>
            <FaServer className="text-purple-400" />
          </div>
          <div className="flex items-center justify-between">
            <Badge ok={redisOk} label={summary?.redis?.status || 'disconnected'} />
            <span className="font-mono text-xs text-[#CBD5E1]">
              {summary?.redis?.pingMs != null ? `${summary.redis.pingMs} ms` : 'fallback'}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-[#94A3B8]">
            {redisOk ? 'Distributed rate-limit & blacklist active' : 'Using local in-memory fallback'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A5A9BB]">Realtime &amp; WebRTC</span>
            <FaWifi className="text-emerald-400" />
          </div>
          <div className="flex items-center justify-between">
            <Badge ok={Boolean(summary?.realtime?.socketio?.active)} label="Socket.IO" />
            <span className="font-mono text-xs text-[#CBD5E1]">
              {summary?.realtime?.socketio?.clientsCount || 0} clients
            </span>
          </div>
          <p className="mt-2 text-[11px] text-[#94A3B8]">
            Mediasoup rooms: {summary?.realtime?.mediasoup?.activeRooms || 0} &bull; Producers:{' '}
            {summary?.realtime?.mediasoup?.activeProducers || 0}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A5A9BB]">Node Runtime</span>
            <FaHeartbeat className="text-amber-400" />
          </div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-sm font-bold text-[#F7F7FC]">{summary?.nodeVersion}</span>
            <span className="font-mono text-xs text-emerald-300">Up {summary?.uptimeSeconds || 0}s</span>
          </div>
          <p className="mt-2 text-[11px] text-[#94A3B8] font-mono">
            Heap {summary?.memoryMb?.heapUsed || 0}MB / RSS {summary?.memoryMb?.rss || 0}MB
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex gap-3 mb-6 border-b border-white/10 pb-2 overflow-x-auto">
        {[
          { id: 'health', label: 'Traffic & Integrations' },
          { id: 'indexes', label: `DB Indexes (${indexes?.collections?.length || 0})` },
          { id: 'errors', label: `Errors & Crons (${errorsData?.recentErrors?.length || 0})` },
          { id: 'probes', label: 'Safe Probes' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition whitespace-nowrap ${
              activeSection === tab.id
                ? 'bg-[#00F2FE]/15 text-[#00F2FE] border border-[#00F2FE]/30'
                : 'text-[#A5A9BB] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeSection === 'health' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#00F2FE] mb-4">
              HTTP Telemetry Since Boot
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="rounded-xl bg-white/5 p-3">
                <div className="text-[11px] text-[#94A3B8]">Total Requests</div>
                <div className="text-xl font-black font-mono">{telemetry.totalRequests || 0}</div>
              </div>
              <div className="rounded-xl bg-white/5 p-3">
                <div className="text-[11px] text-[#94A3B8]">Avg Latency</div>
                <div className="text-xl font-black font-mono">{telemetry.avgLatencyMs || 0} ms</div>
              </div>
              <div className="rounded-xl bg-emerald-500/10 p-3">
                <div className="text-[11px] text-emerald-300">2xx OK</div>
                <div className="text-xl font-black font-mono text-emerald-300">
                  {telemetry.statusBuckets?.s2xx || 0}
                </div>
              </div>
              <div className="rounded-xl bg-rose-500/10 p-3">
                <div className="text-[11px] text-rose-300">4xx / 5xx</div>
                <div className="text-xl font-black font-mono text-rose-300">
                  {(telemetry.statusBuckets?.s4xx || 0) + (telemetry.statusBuckets?.s5xx || 0)}
                </div>
              </div>
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#A5A9BB] mb-2">
              Recent API Activity
            </h3>
            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs font-mono">
              {(telemetry.recentRequests || []).slice(0, 20).map((r, i) => (
                <div key={i} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5">
                  <span className="truncate max-w-[65%]">
                    <span className="text-[#00F2FE] mr-2">{r.method}</span>
                    {r.path}
                  </span>
                  <span className="flex items-center gap-3 shrink-0">
                    <span className={r.statusCode >= 400 ? 'text-rose-400' : 'text-emerald-400'}>
                      {r.statusCode}
                    </span>
                    <span className="text-[#94A3B8]">{r.durationMs}ms</span>
                  </span>
                </div>
              ))}
              {(!telemetry.recentRequests || telemetry.recentRequests.length === 0) && (
                <p className="text-[#94A3B8] py-4 text-center">No requests recorded yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#00F2FE] mb-4">
              Service &amp; Integration Readiness (Redacted)
            </h2>
            <div className="space-y-2.5 text-xs">
              {[
                ['Cloudinary Media CDN', integrations.cloudinaryConfigured],
                ['Resend Email & OTP Delivery', integrations.resendConfigured],
                ['Google OAuth Verification', integrations.googleOAuthConfigured],
                ['Web Push VAPID Keys', integrations.webPushConfigured],
                ['AI Studio Keys (Gemini / OpenAI)', integrations.aiConfigured],
                ['HMAC Coin Purchase Verification', integrations.paymentWebhookConfigured],
              ].map(([label, ok]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3 border border-white/5"
                >
                  <span className="font-semibold text-[#E2E8F0]">{label}</span>
                  <Badge ok={Boolean(ok)} label={ok ? 'Configured' : 'Missing'} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'indexes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(indexes?.collections || []).map((col) => (
            <div key={col.name} className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-mono text-sm font-bold text-[#00F2FE]">{col.name}</h3>
                <span className="text-xs text-[#94A3B8] font-mono">
                  {col.exists ? `${col.count ?? 0} docs • ${col.indexes?.length || 0} indexes` : 'missing'}
                </span>
              </div>
              <div className="space-y-1.5 text-[11px] font-mono">
                {(col.indexes || []).map((idx) => (
                  <div
                    key={idx.name}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-1.5"
                  >
                    <span className="text-[#E2E8F0] truncate">{JSON.stringify(idx.key)}</span>
                    <span className="text-[#94A3B8]">
                      {idx.unique ? 'UNIQUE ' : ''}
                      {idx.sparse ? 'SPARSE ' : ''}
                      {idx.ttlSeconds != null ? `TTL=${idx.ttlSeconds}s` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeSection === 'errors' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#00F2FE] mb-3">
              Scheduled Background Jobs (Cron Status)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(errorsData?.cronRuns || []).map((job) => (
                <div key={job.jobName} className="rounded-xl bg-white/5 p-3.5 border border-white/10">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-bold text-[#F7F7FC]">{job.jobName}</span>
                    <Badge ok={job.status === 'ok'} label={job.status} />
                  </div>
                  <div className="text-[#94A3B8] font-mono text-[11px]">
                    Last run: {new Date(job.lastRunAt).toLocaleString()} &bull; {job.detail}
                  </div>
                </div>
              ))}
              {(!errorsData?.cronRuns || errorsData.cronRuns.length === 0) && (
                <p className="text-xs text-[#94A3B8]">No cron ticks recorded yet since server startup.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-rose-400 mb-3">
              Recent Redacted API Errors
            </h2>
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs font-mono">
              {(errorsData?.recentErrors || []).map((err, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-rose-500/5 border border-rose-500/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="text-rose-300 font-bold mr-2">{err.statusCode}</span>
                    <span className="text-[#00F2FE] mr-2">{err.method}</span>
                    <span className="text-[#F7F7FC]">{err.path}</span>
                    <p className="text-[11px] text-[#CBD5E1] mt-1">{err.message}</p>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">
                    {new Date(err.at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
              {(!errorsData?.recentErrors || errorsData.recentErrors.length === 0) && (
                <p className="text-emerald-300 py-6 text-center font-sans">
                  Zero API errors captured since server startup.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'probes' && (
        <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#00F2FE]">
              Live Subsystem Verification Probes
            </h2>
            <button
              type="button"
              disabled={probing}
              onClick={handleRunProbes}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#00F2FE]/20 text-[#00F2FE] border border-[#00F2FE]/40"
            >
              <FaPlay /> {probing ? 'Running...' : 'Run Now'}
            </button>
          </div>
          {!probeResult ? (
            <p className="text-xs text-[#94A3B8]">
              Click &quot;Run Safe Endpoint Probes&quot; to test MongoDB, Redis, Socket.IO, and critical ledger queries.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs text-[#CBD5E1] mb-2">
                Checked at {new Date(probeResult.checkedAt).toLocaleString()} &bull; Passed{' '}
                <strong>{probeResult.passed}</strong> / {probeResult.total}
              </div>
              {(probeResult.checks || []).map((c, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3 border border-white/10 text-xs"
                >
                  <div className="flex items-center gap-3">
                    {c.ok ? (
                      <FaCheckCircle className="text-emerald-400 shrink-0" />
                    ) : (
                      <FaExclamationTriangle className="text-amber-400 shrink-0" />
                    )}
                    <div>
                      <div className="font-bold text-[#F7F7FC]">{c.label}</div>
                      <div className="text-[11px] font-mono text-[#94A3B8]">{c.detail}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[#CBD5E1]">{c.durationMs} ms</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

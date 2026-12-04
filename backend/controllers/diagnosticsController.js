// backend/controllers/diagnosticsController.js
const diagnosticsService = require('../services/diagnosticsService');

exports.getSummary = async (req, res) => {
  try {
    const data = await diagnosticsService.getSystemSummary(req.app);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load diagnostics summary' });
  }
};

exports.getIndexes = async (req, res) => {
  try {
    const data = await diagnosticsService.getDatabaseIndexes();
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to inspect database indexes' });
  }
};

exports.getErrors = async (req, res) => {
  try {
    const telemetry = diagnosticsService.getTelemetrySnapshot();
    return res.json({
      success: true,
      data: {
        statusBuckets: telemetry.statusBuckets,
        avgLatencyMs: telemetry.avgLatencyMs,
        totalRequests: telemetry.totalRequests,
        recentErrors: telemetry.recentErrors,
        slowRequests: telemetry.slowRequests,
        cronRuns: telemetry.cronRuns,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load recent telemetry errors' });
  }
};

exports.testEndpoints = async (req, res) => {
  try {
    const data = await diagnosticsService.runSafeEndpointProbes(req.app);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Diagnostics probe failed' });
  }
};

exports.exportReport = async (req, res) => {
  try {
    const [summary, indexes, probes] = await Promise.all([
      diagnosticsService.getSystemSummary(req.app),
      diagnosticsService.getDatabaseIndexes(),
      diagnosticsService.runSafeEndpointProbes(req.app),
    ]);
    return res.json({
      success: true,
      generatedAt: new Date().toISOString(),
      report: {
        summary,
        indexes,
        probes,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to export diagnostic report' });
  }
};

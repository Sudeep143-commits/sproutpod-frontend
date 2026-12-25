import React, { useCallback, useEffect, useState } from 'react';
import {
  acknowledgeAlert,
  createPlant,
  deletePlant,
  fetchDashboard,
  fetchHealth,
  updatePlantMoisture,
  waterPlant,
} from './api.js';

const EMPTY_FORM = {
  name: '',
  species: '',
  location: '',
  wateringIntervalDays: 5,
  targetMoisturePct: 55,
  moisturePct: 45,
};

function formatDate(value) {
  return value
    ? new Date(value).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Never';
}

function formatStatus(status) {
  if (status === 'overdue') return 'Overdue';
  if (status === 'due-soon') return 'Due Soon';
  return 'Healthy';
}

export default function App() {
  const [dashboard, setDashboard] = useState({
    plants: [],
    schedule: [],
    logs: [],
    alerts: [],
    alertSummary: { total: 0, active: 0, critical: 0 },
    gatewayPod: '',
  });
  const [health, setHealth] = useState({ gateway: null, services: [] });
  const [activeTab, setActiveTab] = useState('plants');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [dashboardData, healthData] = await Promise.all([
        fetchDashboard(),
        fetchHealth().catch(() => ({ gateway: null, services: [] })),
      ]);
      setDashboard(dashboardData);
      setHealth(healthData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const scheduleByPlantId = new Map(dashboard.schedule.map((item) => [item.plantId, item]));

  async function handleWater(plantId) {
    setBusyKey(`water-${plantId}`);
    setError('');
    try {
      await waterPlant(plantId, 300, 'Quick watering via dashboard');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDry(plant) {
    setBusyKey(`dry-${plant.id}`);
    setError('');
    try {
      const nextMoisture = Math.max(10, plant.moisturePct - 15);
      await updatePlantMoisture(plant.id, nextMoisture);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDelete(plantId) {
    setBusyKey(`del-${plantId}`);
    setError('');
    try {
      await deletePlant(plantId);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreatePlant(e) {
    e.preventDefault();
    setBusyKey('create');
    setError('');
    try {
      await createPlant({
        ...form,
        wateringIntervalDays: Number(form.wateringIntervalDays),
        targetMoisturePct: Number(form.targetMoisturePct),
        moisturePct: Number(form.moisturePct),
      });
      setForm(EMPTY_FORM);
      setShowModal(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAcknowledge(alertId) {
    setBusyKey(`ack-${alertId}`);
    setError('');
    try {
      await acknowledgeAlert(alertId);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  }

  const needsWateringCount = dashboard.schedule.filter((s) => s.status !== 'healthy').length;
  const healthyCount = dashboard.schedule.filter((s) => s.status === 'healthy').length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>SproutPod</h1>
          <p className="subtitle">Kubernetes Microservices Plant Watering Manager</p>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-secondary" onClick={loadData} disabled={loading}>
            Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            + Add Plant
          </button>
        </div>
      </header>

      <section className="health-strip" aria-label="Microservices Pod Health">
        <span className="health-label">Cluster Pods:</span>
        {health.gateway && (
          <span className="pod-pill ok">
            api-gateway ({health.gateway.pod})
          </span>
        )}
        {health.services.map((svc) => (
          <span
            key={svc.service}
            className={`pod-pill ${svc.ok ? 'ok' : 'down'}`}
          >
            {svc.service} {svc.pod ? `(${svc.pod})` : '(down)'}
          </span>
        ))}
      </section>

      {error && <div className="error-banner">{error}</div>}

      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Plants</span>
          <strong className="kpi-value">{dashboard.plants.length}</strong>
        </div>
        <div className="kpi-card warn">
          <span className="kpi-label">Needs Watering</span>
          <strong className="kpi-value">{needsWateringCount}</strong>
        </div>
        <div className="kpi-card good">
          <span className="kpi-label">Healthy</span>
          <strong className="kpi-value">{healthyCount}</strong>
        </div>
        <div className="kpi-card alert">
          <span className="kpi-label">Active Alerts</span>
          <strong className="kpi-value">{dashboard.alertSummary.active}</strong>
        </div>
      </section>

      <nav className="tabs">
        <button
          className={activeTab === 'plants' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('plants')}
        >
          Plants ({dashboard.plants.length})
        </button>
        <button
          className={activeTab === 'schedule' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('schedule')}
        >
          Schedule ({dashboard.schedule.length})
        </button>
        <button
          className={activeTab === 'alerts' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('alerts')}
        >
          Alerts ({dashboard.alertSummary.active})
        </button>
        <button
          className={activeTab === 'logs' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('logs')}
        >
          Watering Logs ({dashboard.logs.length})
        </button>
      </nav>

      {loading ? (
        <div className="empty-state">Loading cluster dashboard...</div>
      ) : (
        <>
          {activeTab === 'plants' && (
            <section className="plant-grid">
              {dashboard.plants.map((plant) => {
                const sched = scheduleByPlantId.get(plant.id);
                const status = sched?.status || 'healthy';
                const isLow = plant.moisturePct < plant.targetMoisturePct;

                return (
                  <article key={plant.id} className="plant-card">
                    <div className="plant-header">
                      <div>
                        <h3>{plant.name}</h3>
                        <p className="plant-meta">
                          {plant.species} · {plant.location}
                        </p>
                      </div>
                      <span className={`badge ${status}`}>{formatStatus(status)}</span>
                    </div>

                    <div className="moisture-block">
                      <div className="moisture-row">
                        <span>Soil Moisture</span>
                        <strong>
                          {plant.moisturePct}% (target {plant.targetMoisturePct}%)
                        </strong>
                      </div>
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${isLow ? 'low' : 'ok'}`}
                          style={{ width: `${plant.moisturePct}%` }}
                        />
                      </div>
                    </div>

                    <dl className="plant-details">
                      <div>
                        <dt>Interval</dt>
                        <dd>Every {plant.wateringIntervalDays}d</dd>
                      </div>
                      <div>
                        <dt>Last Watered</dt>
                        <dd>{formatDate(plant.lastWateredAt)}</dd>
                      </div>
                      <div>
                        <dt>Next Due</dt>
                        <dd>
                          {sched
                            ? sched.daysUntilDue <= 0
                              ? `${Math.abs(sched.daysUntilDue)}d overdue`
                              : `In ${sched.daysUntilDue}d`
                            : '—'}
                        </dd>
                      </div>
                    </dl>

                    <div className="card-actions">
                      <button
                        className="btn btn-primary"
                        onClick={() => handleWater(plant.id)}
                        disabled={busyKey === `water-${plant.id}`}
                      >
                        {busyKey === `water-${plant.id}` ? 'Watering...' : 'Water Now'}
                      </button>
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleDry(plant)}
                        disabled={busyKey === `dry-${plant.id}`}
                        title="Simulate soil drying by 15%"
                      >
                        -15% Moisture
                      </button>
                      <button
                        className="btn btn-danger"
                        onClick={() => handleDelete(plant.id)}
                        disabled={busyKey === `del-${plant.id}`}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {activeTab === 'schedule' && (
            <section className="table-card">
              <table>
                <thead>
                  <tr>
                    <th>Plant</th>
                    <th>Location</th>
                    <th>Interval</th>
                    <th>Next Watering</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.schedule.map((item) => (
                    <tr key={item.plantId}>
                      <td>{item.plantName}</td>
                      <td>{item.location}</td>
                      <td>{item.wateringIntervalDays} days</td>
                      <td>{formatDate(item.nextWateringAt)}</td>
                      <td>
                        <span className={`badge ${item.status}`}>
                          {formatStatus(item.status)}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleWater(item.plantId)}
                        >
                          Water
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {activeTab === 'alerts' && (
            <section className="stack">
              {dashboard.alerts.length === 0 ? (
                <div className="empty-state">All plants are hydrated and on schedule.</div>
              ) : (
                dashboard.alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`alert-row ${alert.severity} ${alert.acknowledged ? 'acked' : ''}`}
                  >
                    <div>
                      <strong>
                        [{alert.severity.toUpperCase()}] {alert.plantName}
                      </strong>
                      <p>
                        {alert.reason} · {alert.location}
                      </p>
                    </div>
                    <div className="alert-actions">
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => handleWater(alert.plantId)}
                      >
                        Water Now
                      </button>
                      {!alert.acknowledged && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleAcknowledge(alert.id)}
                          disabled={busyKey === `ack-${alert.id}`}
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'logs' && (
            <section className="table-card">
              {dashboard.logs.length === 0 ? (
                <div className="empty-state">
                  No watering events recorded yet. Click "Water Now" on any plant.
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Plant</th>
                      <th>Amount</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.logs.map((log) => (
                      <tr key={log.id}>
                        <td>{formatDate(log.wateredAt)}</td>
                        <td>{log.plantName}</td>
                        <td>{log.amountMl} ml</td>
                        <td>{log.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </>
      )}

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add New Plant</h2>
            <form onSubmit={handleCreatePlant} className="form-grid">
              <label>
                Plant Name *
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Boston Fern"
                />
              </label>
              <label>
                Species
                <input
                  value={form.species}
                  onChange={(e) => setForm({ ...form, species: e.target.value })}
                  placeholder="e.g., Nephrolepis exaltata"
                />
              </label>
              <label>
                Location
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g., Bathroom Window"
                />
              </label>
              <div className="form-row">
                <label>
                  Water Every (days)
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={form.wateringIntervalDays}
                    onChange={(e) =>
                      setForm({ ...form, wateringIntervalDays: e.target.value })
                    }
                  />
                </label>
                <label>
                  Target Moisture (%)
                  <input
                    type="number"
                    min="10"
                    max="95"
                    value={form.targetMoisturePct}
                    onChange={(e) =>
                      setForm({ ...form, targetMoisturePct: e.target.value })
                    }
                  />
                </label>
                <label>
                  Current Moisture (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.moisturePct}
                    onChange={(e) =>
                      setForm({ ...form, moisturePct: e.target.value })
                    }
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                >
                  cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyKey === 'create'}
                >
                  {busyKey === 'create' ? 'Saving...' : 'Create Plant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

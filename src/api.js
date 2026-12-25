async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchDashboard() {
  return requestJson('/api/dashboard');
}

export function fetchHealth() {
  return requestJson('/api/health');
}

export function createPlant(plant) {
  return requestJson('/api/plants', {
    method: 'POST',
    body: JSON.stringify(plant),
  });
}

export function updatePlantMoisture(id, moisturePct) {
  return requestJson(`/api/plants/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ moisturePct }),
  });
}

export function deletePlant(id) {
  return requestJson(`/api/plants/${id}`, {
    method: 'DELETE',
  });
}

export function waterPlant(plantId, amountMl = 250, notes = 'Watered from SproutPod UI') {
  return requestJson('/api/watering/water', {
    method: 'POST',
    body: JSON.stringify({ plantId, amountMl, notes }),
  });
}

export function acknowledgeAlert(alertId) {
  return requestJson('/api/alerts/acknowledge', {
    method: 'POST',
    body: JSON.stringify({ alertId }),
  });
}

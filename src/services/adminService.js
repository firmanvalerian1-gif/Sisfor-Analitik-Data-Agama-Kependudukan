// src/services/adminService.js
import { broadcastDataUpdate } from './dataService';

const API_ROOT = import.meta.env.VITE_API_URL || '';
const BASE_URL = `${API_ROOT}/api`;

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function buildQuery(params = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      clean[k] = String(v);
    }
  }
  return new URLSearchParams(clean).toString();
}

async function fetchJson(endpoint, options = {}) {
  const { headers: customHeaders, ...restOptions } = options;
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    credentials: 'include', // Important for httpOnly cookies!
    ...restOptions,
    headers: {
      'Content-Type': 'application/json',
      ...customHeaders
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && !endpoint.startsWith('/auth/') && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kemenag:auth-expired'));
    }
    const error = new Error(data.message || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    error.data = data;
    throw error;
  }

  const method = String(options.method || 'GET').toUpperCase();
  if (MUTATING_METHODS.has(method) && !endpoint.startsWith('/auth/')) {
    broadcastDataUpdate(endpoint);
  }

  return data;
}

export const adminService = {
  // Auth
  async login(username, password) {
    return fetchJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
  },

  async logout() {
    return fetchJson('/auth/logout', { method: 'POST' });
  },

  async getMe() {
    return fetchJson('/auth/me');
  },

  async changePassword(currentPassword, newPassword, confirmPassword) {
    return fetchJson('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
    });
  },

  // Pengaturan Akun (profil & preferensi)
  async getProfile() {
    return fetchJson('/auth/profile');
  },

  async updateProfile(payload) {
    return fetchJson('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async updatePreferences(payload) {
    return fetchJson('/auth/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  // Dashboard Stats
  async getDashboardStats(tahun, wilayah) {
    const query = buildQuery({ tahun, wilayah });
    return fetchJson(`/admin/dashboard-stats${query ? `?${query}` : ''}`);
  },

  // Pimpinan Executive Dashboard
  async getPimpinanSummary(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/pimpinan/summary${query ? `?${query}` : ''}`);
  },

  async getPimpinanLaporanStatistik(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/pimpinan/laporan-statistik${query ? `?${query}` : ''}`);
  },

  // Penduduk CRUD
  async getPenduduk(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/penduduk${query ? `?${query}` : ''}`);
  },

  async createPenduduk(payload) {
    return fetchJson('/admin/penduduk', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updatePenduduk(id, payload) {
    return fetchJson(`/admin/penduduk/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async deletePenduduk(id) {
    return fetchJson(`/admin/penduduk/${id}`, { method: 'DELETE' });
  },

  // Rumah Ibadah CRUD
  async getRumahIbadah(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/rumah-ibadah${query ? `?${query}` : ''}`);
  },

  async createRumahIbadah(payload) {
    return fetchJson('/admin/rumah-ibadah', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateRumahIbadah(id, payload) {
    return fetchJson(`/admin/rumah-ibadah/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async deleteRumahIbadah(id) {
    return fetchJson(`/admin/rumah-ibadah/${id}`, { method: 'DELETE' });
  },

  // Import CSV
  async previewCsv(file, targetType) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('targetType', targetType);

    const res = await fetch(`${BASE_URL}/admin/import/preview`, {
      method: 'POST',
      credentials: 'include',
      body: formData
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.message || 'Gagal memproses pratinjau CSV');
      error.status = res.status;
      error.code = data.code;
      error.data = data;
      throw error;
    }
    return data;
  },

  async commitCsv(targetType, rows, rollbackOnError = false) {
    return fetchJson('/admin/import/commit', {
      method: 'POST',
      body: JSON.stringify({ targetType, rows, rollbackOnError })
    });
  },

  // Master Data
  async getMaster(type, params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/master/${type}${query ? `?${query}` : ''}`);
  },

  async createMaster(type, payload) {
    return fetchJson(`/admin/master/${type}`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateMaster(type, id, payload) {
    return fetchJson(`/admin/master/${type}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async deleteMaster(type, id) {
    return fetchJson(`/admin/master/${type}/${id}`, { method: 'DELETE' });
  },

  // Users
  async getUsers() {
    return fetchJson('/admin/users');
  },

  async createUser(payload) {
    return fetchJson('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateUser(id, payload) {
    return fetchJson(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async resetUserPassword(id, newPassword) {
    return fetchJson(`/admin/users/${id}/reset-password`, {
      method: 'PUT',
      body: JSON.stringify({ newPassword })
    });
  },

  async unlockUser(id) {
    return fetchJson(`/admin/users/${id}/unlock`, { method: 'PUT' });
  },

  async deleteUser(id) {
    return fetchJson(`/admin/users/${id}`, { method: 'DELETE' });
  },

  // Logs
  async getLogs(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/logs${query ? `?${query}` : ''}`);
  },

  // Reports
  async getProvinceReport(tahun) {
    const query = buildQuery({ tahun });
    return fetchJson(`/admin/reports/summary-by-province${query ? `?${query}` : ''}`);
  },

  async getReligionReport(tahun) {
    const query = buildQuery({ tahun });
    return fetchJson(`/admin/reports/summary-by-religion${query ? `?${query}` : ''}`);
  },

  // Kritik dan Saran
  async getKritikSaranStats(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/kritik-saran/statistik${query ? `?${query}` : ''}`);
  },

  async getKritikSaranList(params = {}) {
    const query = buildQuery(params);
    return fetchJson(`/admin/kritik-saran${query ? `?${query}` : ''}`);
  },

  async getKritikSaranDetail(id) {
    return fetchJson(`/admin/kritik-saran/${id}`);
  },

  async createKritikSaran(payload) {
    return fetchJson('/admin/kritik-saran', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateKritikSaran(id, payload) {
    return fetchJson(`/admin/kritik-saran/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async updateKritikSaranStatus(id, payload) {
    return fetchJson(`/admin/kritik-saran/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async updateKritikSaranTanggapan(id, payload) {
    return fetchJson(`/admin/kritik-saran/${id}/tanggapan`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async deleteKritikSaran(id) {
    return fetchJson(`/admin/kritik-saran/${id}`, { method: 'DELETE' });
  },

  getKritikSaranExportUrl(params = {}) {
    const query = buildQuery(params);
    return `${BASE_URL}/admin/kritik-saran/export${query ? `?${query}` : ''}`;
  }
};

export default adminService;

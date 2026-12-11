// src/services/adminService.js
import { broadcastDataUpdate, subscribeDataUpdate } from './dataService';

const API_ROOT = import.meta.env.VITE_API_URL || '';
const BASE_URL = `${API_ROOT}/api`;

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const TAB_AUTH_ROLE_KEY = 'kemenag_tab_auth_role';
const PIMPINAN_CACHE_TTL_MS = 60_000;
const pimpinanCache = new Map();
const pimpinanInFlight = new Map();

function clearPimpinanCache() {
  pimpinanCache.clear();
  pimpinanInFlight.clear();
}

if (typeof window !== 'undefined') {
  subscribeDataUpdate(() => {
    clearPimpinanCache();
  });
}

function fetchPimpinanCached(cacheKey, fetcher) {
  const cached = pimpinanCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < PIMPINAN_CACHE_TTL_MS) {
    return Promise.resolve(cached.value);
  }
  const existing = pimpinanInFlight.get(cacheKey);
  if (existing) {
    return existing;
  }
  const reqPromise = fetcher()
    .then((res) => {
      if (res?.success) {
        pimpinanCache.set(cacheKey, { ts: Date.now(), value: res });
      }
      return res;
    })
    .finally(() => {
      pimpinanInFlight.delete(cacheKey);
    });
  pimpinanInFlight.set(cacheKey, reqPromise);
  return reqPromise;
}

export function getUrlAuthRole() {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const hashQuery = hash.includes('?') ? hash.split('?')[1] : '';
  const search = hashQuery || (window.location.search ? window.location.search.replace(/^\?/, '') : '');
  const role = new URLSearchParams(search).get('role');
  return role === 'admin' || role === 'pimpinan' ? role : null;
}

export function getTabAuthRole() {
  const urlRole = getUrlAuthRole();
  if (urlRole) return urlRole;
  try {
    const stored =
      typeof window !== 'undefined' && window.sessionStorage
        ? window.sessionStorage.getItem(TAB_AUTH_ROLE_KEY)
        : null;
    if (stored === 'admin' || stored === 'pimpinan') return stored;
  } catch {
    // Ignore sessionStorage errors
  }
  return 'admin';
}

export function setTabAuthRole(role) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (role === 'admin' || role === 'pimpinan') {
        window.sessionStorage.setItem(TAB_AUTH_ROLE_KEY, role);
      } else {
        window.sessionStorage.removeItem(TAB_AUTH_ROLE_KEY);
      }
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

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
  const tabRole = getTabAuthRole();
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    credentials: 'include', // Important for httpOnly cookies!
    ...restOptions,
    headers: {
      'Content-Type': 'application/json',
      'X-Auth-Role': tabRole,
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
    clearPimpinanCache();
    broadcastDataUpdate(endpoint);
  }

  return data;
}

export const adminService = {
  // Auth
  async login(username, password) {
    const res = await fetchJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    if (res?.success && res?.user?.role) {
      setTabAuthRole(res.user.role);
    }
    return res;
  },

  async logout() {
    clearPimpinanCache();
    try {
      return await fetchJson('/auth/logout', { method: 'POST' });
    } finally {
      setTabAuthRole(null);
    }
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

  async forgotPassword({ username, role, recoveryPin, newPassword, confirmPassword }) {
    return fetchJson('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ username, role, recoveryPin, newPassword, confirmPassword })
    });
  },

  async updateRecoveryPin({ currentPassword, recoveryPin, confirmRecoveryPin }) {
    return fetchJson('/auth/recovery-pin', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, recoveryPin, confirmRecoveryPin })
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
    const clean = {};
    if (params.tahun !== undefined && params.tahun !== null && params.tahun !== '') {
      clean.tahun = String(params.tahun);
    }
    const wil = String(params.wilayah || '').trim();
    if (wil && wil !== 'Nasional' && wil !== 'Seluruh Indonesia' && wil !== 'Semua Provinsi') {
      clean.wilayah = wil;
    }
    const query = buildQuery(clean);
    const endpoint = `/admin/pimpinan/summary${query ? `?${query}` : ''}`;
    return fetchPimpinanCached(`summary:${endpoint}`, () => fetchJson(endpoint));
  },

  async getPimpinanLaporanStatistik(params = {}) {
    const clean = {};
    if (params.tahun !== undefined && params.tahun !== null && params.tahun !== '') {
      clean.tahun = String(params.tahun);
    }
    const wil = String(params.wilayah || '').trim();
    if (wil && wil !== 'Nasional' && wil !== 'Seluruh Indonesia' && wil !== 'Semua Provinsi') {
      clean.wilayah = wil;
    }
    const mTahun =
      params.mapTahun !== undefined && params.mapTahun !== null && params.mapTahun !== ''
        ? String(params.mapTahun)
        : '';
    if (mTahun && mTahun !== clean.tahun) {
      clean.mapTahun = mTahun;
    }
    const mProv = String(params.mapProvinsi || '').trim();
    if (mProv && mProv !== 'Semua Provinsi' && mProv !== 'Nasional') {
      clean.mapProvinsi = mProv;
    }

    const query = buildQuery(clean);
    const endpoint = `/admin/pimpinan/laporan-statistik${query ? `?${query}` : ''}`;
    const res = await fetchPimpinanCached(`laporan:${endpoint}`, () => fetchJson(endpoint));

    // Also populate canonical year-specific key when default year was resolved
    if (!clean.tahun && res?.success && res?.data?.selectedYear) {
      const resolvedClean = { ...clean, tahun: String(res.data.selectedYear) };
      const resolvedQuery = buildQuery(resolvedClean);
      const resolvedEndpoint = `/admin/pimpinan/laporan-statistik${resolvedQuery ? `?${resolvedQuery}` : ''}`;
      pimpinanCache.set(`laporan:${resolvedEndpoint}`, { ts: Date.now(), value: res });
    }
    return res;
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
      headers: {
        'X-Auth-Role': getTabAuthRole()
      },
      body: formData
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('kemenag:auth-expired'));
      }
      const error = new Error(data.message || 'Gagal memproses pratinjau CSV');
      error.status = res.status;
      error.code = data.code;
      error.data = data;
      throw error;
    }
    return data;
  },

  async commitCsv(targetType, rows, rollbackOnError = false, fileName = '') {
    return fetchJson('/admin/import/commit', {
      method: 'POST',
      body: JSON.stringify({ targetType, rows, rollbackOnError, fileName })
    });
  },

  async getImportHistory(targetType = '') {
    const query = buildQuery({ targetType });
    return fetchJson(`/admin/import/history${query ? `?${query}` : ''}`);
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
    const query = buildQuery({ ...params, _authRole: getTabAuthRole() });
    return `${BASE_URL}/admin/kritik-saran/export${query ? `?${query}` : ''}`;
  }
};

export default adminService;

// src/pages/admin/AdminPendudukView.jsx
import { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import {
  Search, Plus, Edit2, Trash2, ChevronLeft, ChevronRight,
  X, AlertCircle, CheckCircle2, RotateCcw, Users, MapPin, Award,
  Database, BarChart2, PieChart, ArrowRight, Calendar, TrendingUp
} from 'lucide-react';
import {
  AdminAnimatedNumber,
  AdminInteractiveKpiCard,
  AdminTrendAreaChart
} from './AdminDashboardView';
import { AGAMA_COLORS } from '../../data/agamaColors';
import AdminCrudToast from '../../components/AdminCrudToast';

const CANONICAL_RELIGIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
const RECENT_PENDUDUK_STORAGE_KEY = 'kemenag_penduduk_recent_ops';

function loadStoredRecentOps() {
  try {
    const raw = sessionStorage.getItem(RECENT_PENDUDUK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatCompactMillions(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(2).replace('.', ',')} Jt`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1).replace('.', ',')} Rb`;
  }
  return n.toLocaleString('id-ID');
}

function formatCompactMillionsFull(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(2).replace('.', ',')} Juta`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1).replace('.', ',')} Ribu`;
  }
  return n.toLocaleString('id-ID');
}

export default function AdminPendudukView({ defaultLimit = 15 }) {
  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => Number(defaultLimit) || 15);
  const [prevDefaultLimit, setPrevDefaultLimit] = useState(defaultLimit);
  if (defaultLimit !== prevDefaultLimit) {
    setPrevDefaultLimit(defaultLimit);
    if (Number(defaultLimit) >= 5) {
      setLimit(Number(defaultLimit));
    }
  }
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Filters (shared with analytical header & CRUD table)
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedTahun, setSelectedTahun] = useState('');
  const [selectedKodeWilayah, setSelectedKodeWilayah] = useState('');
  const [selectedAgama, setSelectedAgama] = useState('');

  // Analytics snapshot synced with MySQL (matches Admin Dashboard, Pimpinan & Front End)
  const [analyticsStats, setAnalyticsStats] = useState(null);
  const [availableYears, setAvailableYears] = useState([2026, 2025, 2024, 2023, 2022, 2021]);
  const [defaultYear, setDefaultYear] = useState(2025);
  const [agamaDistribution, setAgamaDistribution] = useState([]);
  const [trendSeries, setTrendSeries] = useState([]);
  const [regionalData, setRegionalData] = useState([]);
  const [allMapProvinces, setAllMapProvinces] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsRefreshTick, setAnalyticsRefreshTick] = useState(0);

  // Analytics & CRUD modals
  const [showAgamaDetailModal, setShowAgamaDetailModal] = useState(false);
  const [showAllProvModal, setShowAllProvModal] = useState(false);
  const [showCrudModal, setShowCrudModal] = useState(false);

  // Interactive chart states
  const [pendudukChartMode, setPendudukChartMode] = useState('tren'); // 'tren' | 'wilayah'
  const [hoveredAgama, setHoveredAgama] = useState(null);
  const [pinnedAgama, setPinnedAgama] = useState(null);
  const [hoveredTopProv, setHoveredTopProv] = useState(null);
  const [highlightFullMode, setHighlightFullMode] = useState(false);
  const [highlightReplayTick, setHighlightReplayTick] = useState(0);
  const highlightCardRef = useRef(null);
  const lastHighlightHoverRef = useRef(0);

  // Dropdown reference data
  const [provinces, setProvinces] = useState([]);
  const [agamas, setAgamas] = useState([]);
  const [years, setYears] = useState([2021, 2022, 2023, 2024, 2025, 2026]);

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' or 'edit'
  const [editItem, setEditItem] = useState(null);

  // Form fields
  const [formTahun, setFormTahun] = useState('2025');
  const [formKodeWilayah, setFormKodeWilayah] = useState('');
  const [formAgama, setFormAgama] = useState('');
  const [formJumlah, setFormJumlah] = useState('');
  const [formDuplicateMode, setFormDuplicateMode] = useState('add');
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Delete modal
  const [deleteItem, setDeleteItem] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Notification Banner / Toast
  const [notice, setNotice] = useState(null);

  // Recent added/updated penduduk records (shown directly on Data Penduduk page)
  const [recentDbRows, setRecentDbRows] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentSessionItems, setRecentSessionItems] = useState(loadStoredRecentOps);
  const [highlightedId, setHighlightedId] = useState(null);
  const recentSectionRef = useRef(null);
  const highlightTimerRef = useRef(null);

  const showNotice = (type, message, title) => {
    setNotice({ type, message, title });
    setTimeout(() => setNotice(null), 4500);
  };

  const recordRecentOp = (savedRow, { tag, delta } = {}) => {
    if (!savedRow || !savedRow.id) return;
    const matchedProv = provinces.find(
      p => String(p.kode_wilayah) === String(savedRow.kode_wilayah)
    );
    const enriched = {
      ...savedRow,
      provinsi: savedRow.provinsi || matchedProv?.nama || `Wilayah ${savedRow.kode_wilayah}`,
      gugus_wilayah: savedRow.gugus_wilayah || matchedProv?.gugus_wilayah || '-',
      _recentTag: tag || 'Baru Ditambahkan',
      _recentDelta: delta ?? null,
      _recentAt: new Date().toISOString()
    };

    setRecentSessionItems(prev => {
      const filtered = prev.filter(item => Number(item.id) !== Number(enriched.id));
      const next = [enriched, ...filtered].slice(0, 8);
      try {
        sessionStorage.setItem(RECENT_PENDUDUK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });

    setHighlightedId(Number(enriched.id));
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedId(null);
    }, 8000);

    if (!showCrudModal) {
      requestAnimationFrame(() => {
        recentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  // Load master reference options once
  useEffect(() => {
    async function loadMasters() {
      try {
        const [provRes, agRes, perRes] = await Promise.all([
          adminService.getMaster('provinsi'),
          adminService.getMaster('agama'),
          adminService.getMaster('periode')
        ]);
        if (provRes.success) setProvinces(provRes.data);
        if (agRes.success) setAgamas(agRes.data);
        if (perRes.success && perRes.data.length > 0) {
          const dbYears = perRes.data.map(p => Number(p.tahun));
          setYears(prev => Array.from(new Set([...prev, ...dbYears])).sort((a, b) => a - b));
        }
      } catch (e) {
        console.error('Failed to load masters for penduduk view:', e);
      }
    }
    loadMasters();
  }, []);

  // Fetch synchronized MySQL analytical data (matches Dashboard, Pimpinan & Front End)
  useEffect(() => {
    let active = true;
    async function loadAnalytics() {
      setAnalyticsLoading(true);
      try {
        const targetYear = selectedTahun || undefined;
        const targetWilayah = selectedKodeWilayah || undefined;
        const [dashRes, lapRes] = await Promise.all([
          adminService.getDashboardStats(targetYear, targetWilayah),
          adminService.getPimpinanLaporanStatistik({
            tahun: targetYear,
            wilayah: targetWilayah,
            mapTahun: targetYear
          })
        ]);

        if (!active) return;

        if (dashRes?.success) {
          setAnalyticsStats(dashRes.stats || null);
          if (Number.isInteger(Number(dashRes.stats?.latestYear))) {
            setDefaultYear(Number(dashRes.stats.latestYear));
          }
          if (Array.isArray(dashRes.availableYears) && dashRes.availableYears.length > 0) {
            setAvailableYears(dashRes.availableYears);
            const numericYears = dashRes.availableYears.map(Number).filter(n => !isNaN(n));
            setYears(prev => Array.from(new Set([...prev, ...numericYears])).sort((a, b) => a - b));
          }
          setAgamaDistribution(dashRes.agamaDistribution || []);
          setRegionalData(dashRes.regionalComparison || []);
        }

        if (lapRes?.success && lapRes.data) {
          setTrendSeries(lapRes.data.religionTrendSeries || []);
          setAllMapProvinces(lapRes.data.allMapProvinces || []);
          if ((!dashRes?.agamaDistribution || dashRes.agamaDistribution.length === 0) && lapRes.data.agamaDistribution) {
            setAgamaDistribution(lapRes.data.agamaDistribution);
          }
        }
      } catch (err) {
        console.error('Failed to load penduduk analytics:', err);
      } finally {
        if (active) setAnalyticsLoading(false);
      }
    }
    loadAnalytics();
    return () => { active = false; };
  }, [selectedTahun, selectedKodeWilayah, analyticsRefreshTick]);

  // Keep analytics synced with MySQL changes from other views or tabs (placed after loadDataRef/pageRef)

  // Fetch newest rows directly from MySQL (ORDER BY id DESC) for "Data Penduduk Terbaru"
  useEffect(() => {
    let active = true;
    async function loadRecentDb() {
      setRecentLoading(true);
      try {
        const res = await adminService.getPenduduk({
          page: 1,
          limit: 8,
          sortBy: 'id',
          sortOrder: 'DESC'
        });
        if (active && res.success) {
          setRecentDbRows(Array.isArray(res.data) ? res.data : []);
        }
      } catch (err) {
        console.error('Failed to fetch recent penduduk rows:', err);
      } finally {
        if (active) setRecentLoading(false);
      }
    }
    loadRecentDb();
    return () => { active = false; };
  }, [analyticsRefreshTick]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const displayedRecentRows = useMemo(() => {
    const merged = [];
    const seenIds = new Set();
    const resolveProv = (row) => {
      if (row.provinsi) return row;
      const found = provinces.find(p => String(p.kode_wilayah) === String(row.kode_wilayah));
      return {
        ...row,
        provinsi: found?.nama || `Wilayah ${row.kode_wilayah}`,
        gugus_wilayah: found?.gugus_wilayah || row.gugus_wilayah || '-'
      };
    };

    recentSessionItems.forEach(item => {
      const idNum = Number(item.id);
      if (!seenIds.has(idNum)) {
        seenIds.add(idNum);
        merged.push(resolveProv(item));
      }
    });

    recentDbRows.forEach(item => {
      const idNum = Number(item.id);
      if (!seenIds.has(idNum)) {
        seenIds.add(idNum);
        merged.push(resolveProv({ ...item, _recentTag: null }));
      }
    });

    return merged.slice(0, 10);
  }, [recentSessionItems, recentDbRows, provinces]);

  // Fetch paginated data
  const loadData = async (targetPage = page, searchOverride = appliedSearch) => {
    setIsLoading(true);
    try {
      const res = await adminService.getPenduduk({
        page: targetPage,
        limit,
        search: String(searchOverride ?? '').trim(),
        tahun: selectedTahun,
        kode_wilayah: selectedKodeWilayah,
        agama: selectedAgama
      });

      if (res.success) {
        setData(res.data);
        setTotal(res.total);
        setPage(res.page);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      console.error('Failed to fetch penduduk data:', err);
      showNotice('danger', err.message || 'Gagal memuat data penduduk.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadData(1);
    })();
    return () => { active = false; };
  }, [selectedTahun, selectedKodeWilayah, selectedAgama, appliedSearch, limit]);

  const loadDataRef = useRef(loadData);
  const pageRef = useRef(page);

  useEffect(() => {
    loadDataRef.current = loadData;
    pageRef.current = page;
  });

  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      setAnalyticsRefreshTick(t => t + 1);
      loadDataRef.current(pageRef.current);
    });
    return () => unsubscribe();
  }, []);

  // Debounced live search sync inside Cari & Kelola modal
  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === appliedSearch) return undefined;
    const timer = setTimeout(() => {
      setAppliedSearch(trimmed);
    }, 280);
    return () => clearTimeout(timer);
  }, [search, appliedSearch]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed === appliedSearch) {
      loadData(1, trimmed);
    } else {
      setAppliedSearch(trimmed);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setAppliedSearch('');
    setSelectedTahun('');
    setSelectedKodeWilayah('');
    setSelectedAgama('');
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setModalMode('create');
    setEditItem(null);
    const defaultTahun = selectedTahun || String(defaultYear || years[years.length - 1] || '2025');
    setFormTahun(defaultTahun);
    setFormKodeWilayah(selectedKodeWilayah || provinces[0]?.kode_wilayah || '11');
    setFormAgama(selectedAgama || agamas[0]?.nama || 'Islam');
    setFormJumlah('');
    setFormDuplicateMode('add');
    setFormError('');
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setModalMode('edit');
    setEditItem(item);
    setFormTahun(String(item.tahun));
    setFormKodeWilayah(String(item.kode_wilayah || ''));
    setFormAgama(item.agama || '');
    setFormJumlah(String(item.jumlah ?? ''));
    setFormError('');
    setIsModalOpen(true);
  };

  // Save Add/Edit
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formTahun || !formKodeWilayah || !formAgama || formJumlah === '') {
      setFormError('Semua kolom wajib diisi.');
      return;
    }

    const yr = Number(formTahun);
    if (!Number.isInteger(yr) || yr < 1990 || yr > 2050) {
      setFormError('Tahun harus berupa angka bulat antara 1990 sampai 2050.');
      return;
    }

    const jml = parseInt(formJumlah, 10);
    if (isNaN(jml) || jml < 0) {
      setFormError('Jumlah penduduk harus berupa angka bulat positif.');
      return;
    }

    setFormSubmitting(true);
    try {
      const payload = {
        tahun: Number(formTahun),
        kode_wilayah: formKodeWilayah,
        agama: formAgama,
        jumlah: jml
      };

      if (modalMode === 'create') {
        const res = await adminService.createPenduduk({
          ...payload,
          duplicateMode: formDuplicateMode
        });
        if (res.success) {
          showNotice(
            'success',
            res.message || `Data penduduk tahun ${payload.tahun} berhasil ditambahkan.`,
            res.replaced ? 'Berhasil Memperbarui' : 'Berhasil Menambahkan'
          );
          setYears(prev => Array.from(new Set([...prev, payload.tahun])).sort((a, b) => a - b));
          setIsModalOpen(false);
          recordRecentOp(res.data, {
            tag: res.merged ? '+Akumulasi' : res.replaced ? 'Diperbarui' : 'Baru Ditambahkan',
            delta: res.merged ? payload.jumlah : null
          });
          loadData(1);
          setAnalyticsRefreshTick(t => t + 1);
        }
      } else {
        const res = await adminService.updatePenduduk(editItem.id, payload);
        if (res.success) {
          showNotice(
            'success',
            res.message || `Data penduduk ID #${editItem.id} berhasil diperbarui.`,
            'Berhasil Memperbarui'
          );
          setYears(prev => Array.from(new Set([...prev, payload.tahun])).sort((a, b) => a - b));
          setIsModalOpen(false);
          recordRecentOp(res.data, { tag: 'Diedit' });
          loadData(page);
          setAnalyticsRefreshTick(t => t + 1);
        }
      }
    } catch (err) {
      setFormError(err.message || 'Terjadi kesalahan saat menyimpan data.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Delete Action
  const handleDelete = async () => {
    if (!deleteItem) return;
    setDeleteSubmitting(true);
    try {
      const res = await adminService.deletePenduduk(deleteItem.id);
      if (res.success) {
        const deletedId = Number(deleteItem.id);
        showNotice('success', `Data penduduk ID #${deleteItem.id} berhasil dihapus.`);
        setRecentSessionItems(prev => {
          const next = prev.filter(item => Number(item.id) !== deletedId);
          try {
            sessionStorage.setItem(RECENT_PENDUDUK_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore storage quota errors
          }
          return next;
        });
        if (highlightedId === deletedId) setHighlightedId(null);
        setDeleteItem(null);
        const nextPage = data.length === 1 && page > 1 ? page - 1 : page;
        loadData(nextPage);
        setAnalyticsRefreshTick(t => t + 1);
      }
    } catch (err) {
      showNotice('danger', err.message || 'Gagal menghapus data.');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // Derived analytics computations (100% sourced from MySQL responses)
  const effectiveYear = Number(selectedTahun) || analyticsStats?.selectedYear || defaultYear || 2025;
  const orderedProvinces = useMemo(() => {
    return [...provinces].sort((a, b) => {
      const ka = a.kode_wilayah === '91' ? '93' : String(a.kode_wilayah || '');
      const kb = b.kode_wilayah === '91' ? '93' : String(b.kode_wilayah || '');
      return ka.localeCompare(kb, 'id');
    });
  }, [provinces]);

  const selectedProvinceObj = useMemo(
    () => orderedProvinces.find(p => String(p.kode_wilayah) === String(selectedKodeWilayah)) || null,
    [orderedProvinces, selectedKodeWilayah]
  );
  const wilayahDisplayName = selectedProvinceObj?.nama || selectedProvinceObj?.provinsi || 'Seluruh Indonesia';

  const normalizedReligions = useMemo(() => {
    const sumFromDist = agamaDistribution.reduce(
      (acc, item) => acc + Number(item.total ?? item.jumlah ?? 0),
      0
    );
    const totalPop = Number(analyticsStats?.totalPenduduk || 0) || sumFromDist;
    const byName = new Map();
    agamaDistribution.forEach(item => {
      const rawName = String(item.agama || '').trim();
      const canonicalName = rawName === 'Kristen Katolik' ? 'Katolik' : rawName;
      byName.set(canonicalName, Number(item.total ?? item.jumlah ?? 0));
    });

    const items = CANONICAL_RELIGIONS.map((name) => {
      const jumlah = byName.get(name) || 0;
      const pct = totalPop > 0 ? (jumlah / totalPop) * 100 : 0;
      return {
        agama: name,
        jumlah,
        pct,
        color: AGAMA_COLORS[name] || '#64748B'
      };
    });

    const lainnyaCount = byName.get('Lainnya') || 0;
    const modalItems = lainnyaCount > 0
      ? [
        ...items,
        {
          agama: 'Lainnya',
          jumlah: lainnyaCount,
          pct: totalPop > 0 ? (lainnyaCount / totalPop) * 100 : 0,
          color: '#CBD5E1'
        }
      ]
      : items;

    return { items, modalItems, totalPop };
  }, [agamaDistribution, analyticsStats]);

  const topReligion = useMemo(() => {
    const sorted = [...normalizedReligions.items].sort((a, b) => b.jumlah - a.jumlah);
    return sorted[0] || { agama: 'Islam', jumlah: 0, pct: 0 };
  }, [normalizedReligions]);

  const activeAgamaName = hoveredAgama || pinnedAgama;
  const activeAgamaObj = useMemo(
    () => normalizedReligions.items.find(i => i.agama === activeAgamaName) || null,
    [normalizedReligions.items, activeAgamaName]
  );

  const togglePinnedAgama = (agamaName) => {
    setPinnedAgama(prev => (prev === agamaName ? null : agamaName));
  };

  const sortedAllProvinces = useMemo(() => {
    const getVal = (p) => {
      if (activeAgamaName && p.agamaPenduduk) {
        return Number(p.agamaPenduduk[activeAgamaName] || 0);
      }
      return Number(p.totalPenduduk || 0);
    };
    const nationalSum = allMapProvinces.reduce((s, p) => s + getVal(p), 0);
    return [...allMapProvinces]
      .sort((a, b) => getVal(b) - getVal(a))
      .map((p, idx) => {
        const val = getVal(p);
        return {
          ...p,
          rank: idx + 1,
          totalPenduduk: val,
          sharePct: nationalSum > 0 ? (val / nationalSum) * 100 : 0
        };
      });
  }, [allMapProvinces, activeAgamaName]);

  const top5Provinces = useMemo(() => sortedAllProvinces.slice(0, 5), [sortedAllProvinces]);

  const pendudukRegionRows = useMemo(() => {
    const sorted = [...(regionalData || [])].sort((a, b) => Number(b.penduduk || 0) - Number(a.penduduk || 0));
    const maxVal = sorted.reduce((m, r) => Math.max(m, Number(r.penduduk || 0)), 0);
    const totalSum = sorted.reduce((s, r) => s + Number(r.penduduk || 0), 0);
    return sorted.map((r) => {
      const val = Number(r.penduduk || 0);
      return {
        wilayah: r.wilayah,
        penduduk: val,
        pctOfMax: maxVal > 0 ? Math.min(100, Math.max(val > 0 ? 2 : 0, (val / maxVal) * 100)) : 0,
        sharePct: totalSum > 0 ? (val / totalSum) * 100 : 0
      };
    });
  }, [regionalData]);

  return (
    <div className="admin-view-content admin-exec-dashboard admin-penduduk-page">
      {/* Header Banner */}
      <section className="admin-penduduk-hero">
        <div className="admin-penduduk-hero-left">
          <div className="admin-penduduk-hero-icon" aria-hidden="true">
            <Users size={24} color="#FFFFFF" />
          </div>
          <div>
            <h1 className="admin-penduduk-hero-title">Data Penduduk</h1>
            <p className="admin-penduduk-hero-subtitle">
              Informasi statistik kependudukan berdasarkan agama di {wilayahDisplayName}.
            </p>
          </div>
        </div>

        <div className="admin-welcome-controls">
          <div className="pimpinan-select-filter admin-filter-pill">
            <Calendar size={15} color="#064E3B" />
            <span>Tahun:</span>
            <select
              value={selectedTahun}
              onChange={(e) => setSelectedTahun(e.target.value)}
              aria-label="Pilih Tahun"
            >
              {availableYears
                .filter(y => y > defaultYear)
                .map(y => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              <option value="">{defaultYear}</option>
              {availableYears
                .filter(y => y < defaultYear)
                .map(y => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
            </select>
          </div>

          <div className="pimpinan-select-filter admin-filter-pill">
            <MapPin size={15} color="#064E3B" />
            <select
              value={selectedKodeWilayah}
              onChange={(e) => setSelectedKodeWilayah(e.target.value)}
              aria-label="Pilih Wilayah"
            >
              <option value="">Seluruh Indonesia</option>
              {orderedProvinces.map(p => (
                <option key={p.kode_wilayah} value={p.kode_wilayah}>
                  {p.nama || p.provinsi}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowCrudModal(true)}
            className="pimpinan-select-filter admin-filter-pill admin-penduduk-cari-btn"
            title="Cari dan kelola data penduduk di MySQL (Tambah / Edit / Hapus)"
          >
            <Search size={15} color="#064E3B" />
            <span>Cari</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="btn-admin-primary btn-icon-text"
            title="Tambah data penduduk baru ke database MySQL"
          >
            <Plus size={16} /> Tambah Data Penduduk
          </button>
        </div>
      </section>

      {/* Notice alert banner & floating toast */}
      <AdminCrudToast notice={notice} onClose={() => setNotice(null)} />
      {notice && (
        <div className={`admin-alert alert-${notice.type}`}>
          {notice.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{notice.message}</span>
        </div>
      )}

      {/* Row 1: 4 Interactive KPI Cards (100% Real MySQL Data) */}
      <section className="admin-exec-kpi-grid">
        <AdminInteractiveKpiCard
          icon={<Users size={22} color="#FFFFFF" />}
          label={selectedKodeWilayah ? `Penduduk ${wilayahDisplayName}` : 'Total Penduduk Indonesia'}
          value={(tick) => (
            <AdminAnimatedNumber
              value={analyticsStats?.totalPenduduk}
              isReady={Boolean(analyticsStats)}
              fallback="..."
              replayKey={tick}
            />
          )}
          isGrowth
          subText={
            analyticsStats?.pendudukGrowth !== null && analyticsStats?.pendudukGrowth !== undefined
              ? `↑ ${analyticsStats.pendudukGrowth > 0 ? '+' : ''}${analyticsStats.pendudukGrowth.toFixed(2).replace('.', ',')}% dari tahun sebelumnya`
              : `Data tahun ${effectiveYear}`
          }
          actionLabel="Agama"
          tooltip="Klik untuk melihat rincian penduduk berdasarkan agama"
          onClick={() => setShowAgamaDetailModal(true)}
        />

        <AdminInteractiveKpiCard
          icon={<MapPin size={22} color="#FFFFFF" />}
          label="Jumlah Provinsi"
          value={(tick) => (
            <AdminAnimatedNumber
              value={selectedKodeWilayah ? 1 : (analyticsStats?.totalProvinsi || 34)}
              formatter={(v) => String(Math.round(v))}
              replayKey={tick}
            />
          )}
          isGrowth
          subText={
            selectedKodeWilayah
              ? (selectedProvinceObj?.gugus_wilayah || 'Provinsi Terpilih')
              : '5 Gugus Wilayah Kepulauan'
          }
          actionLabel="Peringkat"
          tooltip="Klik untuk melihat peringkat populasi 34 provinsi"
          onClick={() => setShowAllProvModal(true)}
        />

        <AdminInteractiveKpiCard
          icon={<Award size={22} color="#FFFFFF" />}
          label="Pemeluk Agama Terbesar"
          value={(tick) => (
            <AdminAnimatedNumber
              value={topReligion.pct}
              isReady={Boolean(analyticsStats)}
              formatter={(v) => `${topReligion.agama} (${v.toFixed(1).replace('.', ',')}%)`}
              replayKey={tick}
            />
          )}
          isGrowth
          subText={`${Number(topReligion.jumlah || 0).toLocaleString('id-ID')} jiwa (${effectiveYear})`}
          actionLabel="Detail"
          tooltip="Klik untuk melihat detail komposisi agama"
          onClick={() => setShowAgamaDetailModal(true)}
        />

        <AdminInteractiveKpiCard
          icon={<Database size={22} color="#FFFFFF" />}
          label="Rekaman Data MySQL"
          value={(tick) => (
            <AdminAnimatedNumber
              value={analyticsStats?.countPendudukRows ?? 0}
              isReady={Boolean(analyticsStats)}
              replayKey={tick}
            />
          )}
          isGrowth
          subText={`${Number(analyticsStats?.countPendudukRows ?? total ?? 0).toLocaleString('id-ID')} baris aktif di MySQL • Kelola Data →`}
          actionLabel="Kelola"
          tooltip="Klik untuk membuka tabel kelola data penduduk MySQL"
          onClick={() => setShowCrudModal(true)}
        />
      </section>

      {/* Row 2: Interactive Horizontal Bar (Agama) + Vertical Bar (Perkembangan per Tahun) */}
      <section className="admin-penduduk-mid-grid">
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <BarChart2 size={18} color="#064E3B" />
              <span>Penduduk Berdasarkan Agama</span>
            </div>
            <button
              type="button"
              onClick={() => setShowAgamaDetailModal(true)}
              className="admin-card-see-all"
            >
              Lihat Detail <ArrowRight size={13} />
            </button>
          </div>

          <div className="admin-exec-card-body">
            <div className="admin-penduduk-hbar-wrap">
              <div className="admin-penduduk-hbar-grid">
                {[0, 20, 40, 60, 80, 100].map(tick => (
                  <div
                    key={tick}
                    className="admin-penduduk-hbar-gridline"
                    style={{ left: `${tick}%` }}
                  />
                ))}

                <div
                  key={`hbar-${effectiveYear}-${selectedKodeWilayah || 'all'}-${analyticsRefreshTick}`}
                  className="admin-penduduk-hbar-rows"
                >
                  {normalizedReligions.items.map((item, idx) => {
                    const isActive = activeAgamaName === item.agama;
                    const isDimmed = Boolean(activeAgamaName) && !isActive;
                    return (
                      <div
                        key={item.agama}
                        role="button"
                        tabIndex={0}
                        className={`admin-penduduk-hbar-row${isActive ? ' is-active' : ''}${isDimmed ? ' is-dimmed' : ''}`}
                        style={{ '--hbar-idx': idx }}
                        title={`${item.agama}: ${item.jumlah.toLocaleString('id-ID')} jiwa (${item.pct.toFixed(2).replace('.', ',')}%) — Klik untuk sorot`}
                        onMouseEnter={() => setHoveredAgama(item.agama)}
                        onMouseLeave={() => setHoveredAgama(null)}
                        onClick={() => togglePinnedAgama(item.agama)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            togglePinnedAgama(item.agama);
                          }
                        }}
                      >
                        <span className="admin-penduduk-hbar-label">{item.agama}</span>
                        <div className="admin-penduduk-hbar-track">
                          <div
                            className="admin-penduduk-hbar-fill"
                            style={{
                              width: `${Math.max(item.pct, item.jumlah > 0 ? 1.6 : 0)}%`,
                              background: item.color
                            }}
                          />
                          <span className="admin-penduduk-hbar-pct">
                            {item.pct.toFixed(1).replace('.', ',')}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="admin-penduduk-hbar-xaxis">
                <span>0%</span>
                <span>20%</span>
                <span>40%</span>
                <span>60%</span>
                <span>80%</span>
                <span>100%</span>
              </div>

              <div className={`admin-penduduk-agama-inspector${activeAgamaObj ? ' is-visible' : ''}`}>
                {activeAgamaObj ? (
                  <>
                    <span
                      className="admin-penduduk-inspector-dot"
                      style={{ backgroundColor: activeAgamaObj.color }}
                    />
                    <strong>{activeAgamaObj.agama}</strong>
                    <span>•</span>
                    <span>{activeAgamaObj.jumlah.toLocaleString('id-ID')} jiwa</span>
                    <span
                      className="admin-penduduk-inspector-pct"
                      style={{ color: activeAgamaObj.color, backgroundColor: `${activeAgamaObj.color}16` }}
                    >
                      {activeAgamaObj.pct.toFixed(2).replace('.', ',')}%
                    </span>
                    {pinnedAgama === activeAgamaObj.agama && (
                      <button
                        type="button"
                        className="admin-penduduk-inspector-reset"
                        onClick={() => setPinnedAgama(null)}
                      >
                        Reset
                      </button>
                    )}
                  </>
                ) : (
                  <span className="admin-penduduk-inspector-hint">
                    Arahkan kursor atau klik batang agama untuk melihat jumlah jiwa & menyinkronkan sorotan.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <TrendingUp size={18} color="#064E3B" />
              <span>
                {pendudukChartMode === 'wilayah'
                  ? `Penduduk per Wilayah (${effectiveYear})`
                  : activeAgamaName
                    ? `Tren Penduduk ${activeAgamaName}`
                    : 'Perkembangan Penduduk per Tahun'}
              </span>
            </div>
            <div className="admin-dash-header-actions">
              <div className="admin-map-metric-toggle">
                <button
                  type="button"
                  className={pendudukChartMode === 'tren' ? 'active' : ''}
                  onClick={() => setPendudukChartMode('tren')}
                >
                  Tren
                </button>
                <button
                  type="button"
                  className={pendudukChartMode === 'wilayah' ? 'active' : ''}
                  onClick={() => setPendudukChartMode('wilayah')}
                >
                  Wilayah
                </button>
              </div>
            </div>
          </div>

          <div className="admin-exec-card-body">
            {pendudukChartMode === 'wilayah' ? (
              pendudukRegionRows.length === 0 ? (
                <div className="admin-penduduk-empty-chart">
                  {analyticsLoading ? 'Memuat data wilayah...' : 'Belum ada data wilayah.'}
                </div>
              ) : (
                <div className="admin-rumah-hbar-wrap">
                  <div className="admin-rumah-hbar-grid">
                    {[0, 20, 40, 60, 80, 100].map((tick) => (
                      <div
                        key={tick}
                        className="admin-penduduk-hbar-gridline"
                        style={{ left: `${tick}%` }}
                      />
                    ))}
                    <div className="admin-penduduk-hbar-rows">
                      {pendudukRegionRows.map((row, idx) => (
                        <div
                          key={row.wilayah}
                          className="admin-rumah-hbar-row"
                          style={{ '--hbar-idx': idx }}
                          title={`${row.wilayah}: ${row.penduduk.toLocaleString('id-ID')} jiwa (${row.sharePct.toFixed(1).replace('.', ',')}%)`}
                        >
                          <span className="admin-rumah-hbar-label" title={row.wilayah}>
                            {row.wilayah}
                          </span>
                          <div className="admin-penduduk-hbar-track">
                            <div
                              className="admin-penduduk-hbar-fill"
                              style={{ width: `${row.pctOfMax}%`, background: '#064E3B' }}
                            />
                            <span className="admin-penduduk-hbar-pct">
                              {formatCompactMillions(row.penduduk)} ({row.sharePct.toFixed(1).replace('.', ',')}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            ) : (
              <AdminTrendAreaChart
                data={trendSeries}
                valueKey={activeAgamaName || 'total'}
                unitLabel="jiwa"
                lineColor={activeAgamaName ? (AGAMA_COLORS[activeAgamaName] || '#064E3B') : '#064E3B'}
                areaColor={activeAgamaName ? (AGAMA_COLORS[activeAgamaName] || '#10B981') : '#10B981'}
                activeYear={effectiveYear}
                onPointClick={(yr) => setSelectedTahun(String(yr))}
                emptyText={analyticsLoading ? 'Memuat tren penduduk...' : 'Belum ada data tahunan.'}
              />
            )}
          </div>
        </div>
      </section>

      {/* Row 3: Top 5 Provinsi + Komposisi Agama + Highlight Card */}
      <section className="admin-penduduk-bottom-grid">
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <Award size={18} color="#064E3B" />
              <span>Top 5 Provinsi dengan Penduduk Terbanyak</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {selectedProvinceObj && (
                <button
                  type="button"
                  onClick={() => setSelectedKodeWilayah('')}
                  className="admin-map-reset-chip"
                  title="Kembali ke seluruh Indonesia"
                >
                  <span>{wilayahDisplayName}</span>
                  <X size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAllProvModal(true)}
                className="admin-card-see-all"
              >
                Lihat Semua <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div className="admin-exec-card-body">
            <div className="admin-penduduk-top5-wrap">
              <table className="admin-penduduk-top5-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Provinsi</th>
                    <th className="text-right">Jumlah Penduduk</th>
                    <th className="text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {top5Provinces.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center text-muted py-4">
                        {analyticsLoading ? 'Memuat peringkat provinsi...' : 'Belum ada data provinsi.'}
                      </td>
                    </tr>
                  ) : (
                    top5Provinces.map((p, idx) => {
                      const isFocused = String(selectedKodeWilayah) === String(p.kode_wilayah);
                      const isHovered = hoveredTopProv?.kode_wilayah === p.kode_wilayah;
                      const maxShare = top5Provinces[0]?.sharePct || 1;
                      const barRelPct = Math.min(100, Math.max(8, (p.sharePct / maxShare) * 100));
                      return (
                        <tr
                          key={p.kode_wilayah}
                          style={{ '--admin-row-idx': idx }}
                          className={`${isFocused ? 'is-focused' : ''} ${isHovered ? 'is-hovered' : ''}`}
                          onMouseEnter={() => setHoveredTopProv(p)}
                          onMouseLeave={() => setHoveredTopProv(null)}
                          onClick={() => setSelectedKodeWilayah(prev => String(prev) === String(p.kode_wilayah) ? '' : String(p.kode_wilayah))}
                          title={isFocused ? 'Klik untuk hapus filter provinsi' : `Klik untuk memfilter data ${p.provinsi}`}
                        >
                          <td className="font-mono">
                            <span className={`admin-penduduk-rank-pill rank-${p.rank}`}>
                              {p.rank}
                            </span>
                          </td>
                          <td className="font-semibold">
                            <div className="admin-penduduk-top5-prov-cell">
                              <span>{p.provinsi}</span>
                              {(isFocused || isHovered) && (
                                <span className={`admin-penduduk-top5-tag ${isFocused ? 'is-active' : ''}`}>
                                  {isFocused ? 'Aktif' : 'Filter'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="text-right font-mono">{p.totalPenduduk.toLocaleString('id-ID')}</td>
                          <td className="text-right font-mono font-semibold">
                            <div className="admin-penduduk-top5-pct-cell">
                              <span>{p.sharePct.toFixed(2).replace('.', ',')}%</span>
                              <div className="admin-penduduk-top5-mini-track" aria-hidden="true">
                                <div
                                  className="admin-penduduk-top5-mini-fill"
                                  style={{ width: `${barRelPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="admin-penduduk-row3-hint">
              {hoveredTopProv
                ? `${hoveredTopProv.provinsi} (#${hoveredTopProv.rank}) • ${hoveredTopProv.totalPenduduk.toLocaleString('id-ID')} jiwa — Klik untuk filter provinsi`
                : 'Arahkan kursor pada provinsi untuk pratinjau langsung, atau klik untuk memfilter.'}
            </div>
          </div>
        </div>

        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <PieChart size={18} color="#064E3B" />
              <span>Komposisi Penduduk Berdasarkan Agama</span>
            </div>
            <button
              type="button"
              onClick={() => setShowAgamaDetailModal(true)}
              className="admin-card-see-all"
            >
              Rincian <ArrowRight size={13} />
            </button>
          </div>

          <div className="admin-exec-card-body">
            <div className="admin-penduduk-comp-list">
              {normalizedReligions.items.map((item, idx) => {
                const isActive = activeAgamaName === item.agama;
                const isDimmed = Boolean(activeAgamaName) && !isActive;
                return (
                  <div
                    key={item.agama}
                    role="button"
                    tabIndex={0}
                    style={{ '--hbar-idx': idx, '--comp-color': item.color }}
                    className={`admin-penduduk-comp-row${isActive ? ' is-active' : ''}${isDimmed ? ' is-dimmed' : ''}`}
                    title={`${item.agama}: ${item.jumlah.toLocaleString('id-ID')} jiwa — Klik untuk sorot`}
                    onMouseEnter={() => setHoveredAgama(item.agama)}
                    onMouseLeave={() => setHoveredAgama(null)}
                    onClick={() => togglePinnedAgama(item.agama)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePinnedAgama(item.agama);
                      }
                    }}
                  >
                    <span className="admin-penduduk-comp-name">
                      <span
                        className="admin-penduduk-comp-dot"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.agama}</span>
                    </span>
                    <div className="admin-penduduk-comp-track">
                      <div
                        className="admin-penduduk-comp-fill"
                        style={{
                          width: `${Math.max(item.pct, item.jumlah > 0 ? 1.8 : 0)}%`,
                          background: item.color
                        }}
                      />
                    </div>
                    <span className="admin-penduduk-comp-pct">
                      {item.pct.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>
                );
              })}
            </div>

            <div className={`admin-penduduk-agama-inspector${activeAgamaObj ? ' is-visible' : ''}`} style={{ marginTop: '14px' }}>
              {activeAgamaObj ? (
                <>
                  <span
                    className="admin-penduduk-inspector-dot"
                    style={{ backgroundColor: activeAgamaObj.color }}
                  />
                  <strong>{activeAgamaObj.agama}</strong>
                  <span>•</span>
                  <span>{activeAgamaObj.jumlah.toLocaleString('id-ID')} jiwa</span>
                  {pinnedAgama === activeAgamaObj.agama && (
                    <button
                      type="button"
                      className="admin-penduduk-inspector-reset"
                      onClick={() => setPinnedAgama(null)}
                    >
                      Reset
                    </button>
                  )}
                </>
              ) : (
                <span className="admin-penduduk-inspector-hint">
                  Hover / klik agama untuk detail jumlah pemeluk secara langsung.
                </span>
              )}
            </div>
          </div>
        </div>

        {(() => {
          const previewVal = hoveredTopProv
            ? hoveredTopProv.totalPenduduk
            : activeAgamaObj
              ? activeAgamaObj.jumlah
              : (analyticsStats?.totalPenduduk || 0);
          const previewTitle = hoveredTopProv
            ? `Populasi ${hoveredTopProv.provinsi}`
            : activeAgamaObj
              ? `Pemeluk Agama ${activeAgamaObj.agama}`
              : `Total Penduduk ${wilayahDisplayName}`;
          const previewNote = hoveredTopProv
            ? `Peringkat #${hoveredTopProv.rank} nasional (${hoveredTopProv.sharePct.toFixed(2).replace('.', ',')}% dari populasi Indonesia tahun ${effectiveYear}).`
            : activeAgamaObj
              ? `Mencakup ${activeAgamaObj.pct.toFixed(2).replace('.', ',')}% dari total penduduk ${wilayahDisplayName} pada tahun ${effectiveYear}.`
              : 'Data kependudukan Indonesia menunjukkan keberagaman yang menjadi kekuatan bangsa.';
          const previewAccent = hoveredTopProv
            ? '#064E3B'
            : activeAgamaObj
              ? activeAgamaObj.color
              : '#064E3B';
          const badgeModeText = hoveredTopProv
            ? `Pratinjau Provinsi #${hoveredTopProv.rank}`
            : activeAgamaObj
              ? `Pratinjau ${activeAgamaObj.agama}`
              : (highlightFullMode ? 'Mode Angka Penuh' : 'Ringkasan Nasional');

          return (
            <div
              ref={highlightCardRef}
              role="button"
              tabIndex={0}
              className={`admin-penduduk-highlight-card is-interactive${(hoveredTopProv || activeAgamaObj) ? ' is-previewing' : ''}`}
              style={{ '--hl-accent': previewAccent }}
              title="Klik untuk beralih tampilan ringkas (Juta) atau angka penuh"
              onClick={() => {
                setHighlightFullMode(m => !m);
                setHighlightReplayTick(t => t + 1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setHighlightFullMode(m => !m);
                  setHighlightReplayTick(t => t + 1);
                }
              }}
              onMouseEnter={() => {
                const now = Date.now();
                if (now - lastHighlightHoverRef.current > 450) {
                  lastHighlightHoverRef.current = now;
                  setHighlightReplayTick(t => t + 1);
                }
              }}
              onMouseMove={(e) => {
                const el = highlightCardRef.current;
                if (!el) return;
                const rect = el.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const px = rect.width > 0 ? x / rect.width : 0.5;
                const py = rect.height > 0 ? y / rect.height : 0.5;
                el.style.setProperty('--kpi-mx', `${x.toFixed(1)}px`);
                el.style.setProperty('--kpi-my', `${y.toFixed(1)}px`);
                el.style.setProperty('--kpi-rx', `${((0.5 - py) * 6).toFixed(2)}deg`);
                el.style.setProperty('--kpi-ry', `${((px - 0.5) * 6).toFixed(2)}deg`);
              }}
              onMouseLeave={() => {
                const el = highlightCardRef.current;
                if (!el) return;
                el.style.setProperty('--kpi-rx', '0deg');
                el.style.setProperty('--kpi-ry', '0deg');
              }}
            >
              <span className="admin-kpi-spotlight" aria-hidden="true" />
              <span
                className="admin-penduduk-highlight-pill"
                style={{ color: previewAccent, borderColor: `${previewAccent}35`, backgroundColor: `${previewAccent}12` }}
              >
                {badgeModeText}
              </span>
              <div
                className="admin-penduduk-highlight-icon"
                style={{ backgroundColor: previewAccent }}
              >
                <Users size={26} color="#FFFFFF" />
              </div>
              <div
                className="admin-penduduk-highlight-number"
                style={{ color: previewAccent }}
              >
                <AdminAnimatedNumber
                  value={previewVal}
                  isReady={Boolean(analyticsStats)}
                  fallback="..."
                  replayKey={highlightReplayTick}
                  duration={650}
                  formatter={(v) =>
                    highlightFullMode
                      ? Math.round(v).toLocaleString('id-ID')
                      : formatCompactMillionsFull(v)
                  }
                />
              </div>
              <div className="admin-penduduk-highlight-sub">
                {previewTitle}
              </div>
              <div className="admin-penduduk-highlight-note">
                {previewNote}
              </div>
              <span className="admin-penduduk-highlight-tap-hint">
                {highlightFullMode ? 'Klik untuk mode ringkas' : 'Klik untuk lihat angka penuh'}
              </span>
              <svg
                className="admin-penduduk-highlight-skyline"
                viewBox="0 0 320 90"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0,90 L0,72 L24,72 L24,62 L32,62 L32,48 L36,42 L40,48 L40,62 L48,62 L48,72 L76,72 L76,56 C76,42 96,30 112,30 C128,30 148,42 148,56 L148,72 L175,72 L175,58 L195,58 L195,72 L242,72 L242,54 L250,54 L253,16 L256,8 L259,16 L262,54 L270,54 L270,72 L320,72 L320,90 Z"
                  fill={previewAccent}
                  fillOpacity="0.14"
                />
              </svg>
            </div>
          );
        })()}
      </section>

      {/* Row 4: Data Penduduk Terbaru (Langsung terlihat setelah Admin menambah/mengubah data) */}
      <section ref={recentSectionRef} className="admin-exec-card admin-penduduk-recent-card">
        <div className="admin-exec-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Database size={17} color="#064e3b" />
            <h3 className="admin-exec-card-title" style={{ margin: 0 }}>
              Data Penduduk Terbaru
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowCrudModal(true)}
              className="admin-card-link"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            >
              Kelola Semua <ArrowRight size={14} />
            </button>
          </div>
        </div>

        <div className="admin-exec-card-body" style={{ padding: 0 }}>
          <div className="table-responsive">
            <table className="admin-data-table admin-penduduk-recent-table">
              <thead>
                <tr>
                  <th style={{ width: '74px' }}>ID</th>
                  <th style={{ width: '80px' }}>Tahun</th>
                  <th style={{ width: '74px' }}>Kode</th>
                  <th>Provinsi</th>
                  <th>Agama</th>
                  <th style={{ textAlign: 'right' }}>Jumlah Penduduk</th>
                  <th style={{ width: '175px' }}>Status</th>
                  <th style={{ width: '106px', textAlign: 'center' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {recentLoading && displayedRecentRows.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="td-empty" style={{ padding: '28px 16px' }}>
                      <p style={{ margin: 0 }}>Memuat rekaman data terbaru...</p>
                    </td>
                  </tr>
                ) : displayedRecentRows.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="td-empty" style={{ padding: '28px 16px' }}>
                      <p style={{ margin: 0 }}>Belum ada rekaman data penduduk di MySQL.</p>
                    </td>
                  </tr>
                ) : (
                  displayedRecentRows.map((row) => {
                    const isHighlighted = Number(highlightedId) === Number(row.id);
                    const hasSessionTag = Boolean(row._recentTag);
                    return (
                      <tr
                        key={`recent-${row.id}`}
                        className={`admin-penduduk-recent-row${isHighlighted ? ' is-highlighted' : ''}${hasSessionTag ? ' is-session-op' : ''}`}
                      >
                        <td><span className="id-badge">#{row.id}</span></td>
                        <td><strong>{row.tahun}</strong></td>
                        <td><code>{row.kode_wilayah}</code></td>
                        <td className="font-semibold">
                          <div>{row.provinsi}</div>
                          {row.gugus_wilayah && row.gugus_wilayah !== '-' && (
                            <span className="admin-penduduk-recent-sub">{row.gugus_wilayah}</span>
                          )}
                        </td>
                        <td>
                          <span className="agama-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '999px',
                                backgroundColor: AGAMA_COLORS[row.agama] || '#064e3b',
                                flexShrink: 0
                              }}
                            />
                            {row.agama}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {Number(row.jumlah).toLocaleString('id-ID')}
                        </td>
                        <td>
                          {row._recentTag ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span
                                className={`admin-recent-badge ${
                                  row._recentTag === '+Akumulasi'
                                    ? 'is-merge'
                                    : row._recentTag === 'Diperbarui' || row._recentTag === 'Diedit'
                                      ? 'is-edit'
                                      : 'is-new'
                                }`}
                              >
                                {row._recentTag}
                              </span>
                              {row._recentDelta != null && (
                                <span className="admin-recent-delta">
                                  (+{Number(row._recentDelta).toLocaleString('id-ID')})
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="admin-recent-badge is-db">Tersimpan</span>
                          )}
                        </td>
                        <td>
                          <div className="actions-cell">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(row)}
                              className="btn-action-icon edit"
                              title="Ubah Data"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteItem(row)}
                              className="btn-action-icon delete"
                              title="Hapus Data"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Analytics Detail Modal 1: Rincian Penduduk Berdasarkan Agama */}
      {showAgamaDetailModal && (
        <div className="admin-modal-overlay" onClick={() => setShowAgamaDetailModal(false)}>
          <div className="admin-modal-container" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Rincian Penduduk Berdasarkan Agama ({effectiveYear})</h3>
              <button type="button" onClick={() => setShowAgamaDetailModal(false)} className="modal-close-btn">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-padding" style={{ maxHeight: '62vh', overflowY: 'auto' }}>
              <p className="text-muted" style={{ fontSize: '0.85rem', marginBottom: '4px', flexShrink: 0 }}>
                Wilayah: <strong>{wilayahDisplayName}</strong> &middot; Total:{' '}
                <strong>{normalizedReligions.totalPop.toLocaleString('id-ID')}</strong> jiwa
              </p>
              <div style={{ maxHeight: '280px', overflowY: 'auto', overflowX: 'auto' }}>
                <table className="admin-penduduk-top5-table">
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th>No</th>
                      <th>Agama</th>
                      <th className="text-right">Jumlah Penduduk</th>
                      <th className="text-right">Persentase</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normalizedReligions.modalItems.map((item, idx) => (
                      <tr key={item.agama}>
                        <td className="font-mono">{idx + 1}</td>
                        <td className="font-semibold">{item.agama}</td>
                        <td className="text-right font-mono">{item.jumlah.toLocaleString('id-ID')}</td>
                        <td className="text-right font-mono font-semibold">
                          {item.pct.toFixed(2).replace('.', ',')}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="admin-modal-footer">
              <button
                type="button"
                onClick={() => setShowAgamaDetailModal(false)}
                className="btn-admin-primary"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Analytics Detail Modal 2: Peringkat 34 Provinsi (MySQL) */}
      {showAllProvModal && (
        <div className="admin-modal-overlay" onClick={() => setShowAllProvModal(false)}>
          <div className="admin-modal-container admin-penduduk-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Peringkat Populasi 34 Provinsi ({effectiveYear})</h3>
              <button type="button" onClick={() => setShowAllProvModal(false)} className="modal-close-btn">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-padding" style={{ maxHeight: '62vh', overflowY: 'auto' }}>
              <table className="admin-penduduk-top5-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Provinsi</th>
                    <th>Gugus Wilayah</th>
                    <th className="text-right">Jumlah Penduduk</th>
                    <th className="text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAllProvinces.map(p => (
                    <tr
                      key={p.kode_wilayah}
                      onClick={() => {
                        setSelectedKodeWilayah(String(p.kode_wilayah));
                        setShowAllProvModal(false);
                      }}
                      title="Klik untuk memfilter halaman ke provinsi ini"
                    >
                      <td className="font-mono">{p.rank}</td>
                      <td className="font-semibold">{p.provinsi}</td>
                      <td>{p.gugus_wilayah}</td>
                      <td className="text-right font-mono">{p.totalPenduduk.toLocaleString('id-ID')}</td>
                      <td className="text-right font-mono font-semibold">
                        {p.sharePct.toFixed(2).replace('.', ',')}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-modal-footer">
              <button
                type="button"
                onClick={() => setShowAllProvModal(false)}
                className="btn-admin-primary"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CRUD Management & Search Modal (Triggered by "Cari" or "Kelola Tabel Data") */}
      {showCrudModal && (
        <div className="admin-modal-overlay" onClick={() => setShowCrudModal(false)}>
          <div className="admin-modal-container admin-penduduk-modal-xl" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Cari &amp; Kelola Data Penduduk</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Perubahan di sini otomatis memperbarui grafik Admin, Pimpinan, dan Web Publik.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button type="button" onClick={handleOpenCreate} className="btn-admin-primary btn-icon-text">
                  <Plus size={15} /> Tambah Data
                </button>
                <button type="button" onClick={() => setShowCrudModal(false)} className="modal-close-btn">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="modal-body-padding">
              {/* Filter & Search Bar */}
              <div className="admin-filter-bar" style={{ marginBottom: '14px' }}>
                <form onSubmit={handleSearchSubmit} className="search-box-admin">
                  <Search size={16} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Cari provinsi, kode, atau agama..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ paddingRight: search ? '30px' : '12px' }}
                  />
                  {search && (
                    <button
                      type="button"
                      className="search-clear-admin"
                      onClick={() => {
                        setSearch('');
                        setAppliedSearch('');
                      }}
                      title="Hapus kata kunci"
                      aria-label="Hapus kata kunci"
                    >
                      <X size={14} />
                    </button>
                  )}
                  <button type="submit" className="btn-search-admin">Cari</button>
                </form>

                <div className="filter-selects-row">
                  <select
                    value={selectedTahun}
                    onChange={(e) => setSelectedTahun(e.target.value)}
                    className="select-admin"
                  >
                    <option value="">Semua Tahun</option>
                    {years.map(y => (
                      <option key={y} value={String(y)}>{y}</option>
                    ))}
                  </select>

                  <select
                    value={selectedKodeWilayah}
                    onChange={(e) => setSelectedKodeWilayah(e.target.value)}
                    className="select-admin"
                  >
                    <option value="">Semua Provinsi</option>
                    {orderedProvinces.map(p => (
                      <option key={p.kode_wilayah} value={p.kode_wilayah}>
                        {p.kode_wilayah} - {p.nama}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedAgama}
                    onChange={(e) => setSelectedAgama(e.target.value)}
                    className="select-admin"
                  >
                    <option value="">Semua Agama</option>
                    {agamas.map(a => (
                      <option key={a.id || a.nama} value={a.nama}>{a.nama}</option>
                    ))}
                  </select>

                  {(search || appliedSearch || selectedTahun || selectedKodeWilayah || selectedAgama) && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="btn-admin-secondary btn-icon-text"
                      title="Reset Filter"
                    >
                      <RotateCcw size={14} /> Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Table Card */}
              <div className="admin-table-card">
                <div className="table-responsive">
                  <table className="admin-data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '60px' }}>ID</th>
                        <th style={{ width: '80px' }}>Tahun</th>
                        <th style={{ width: '70px' }}>Kode</th>
                        <th>Provinsi</th>
                        <th>Gugus Wilayah</th>
                        <th>Agama</th>
                        <th style={{ textAlign: 'right' }}>Jumlah Penduduk</th>
                        <th style={{ width: '110px', textAlign: 'center' }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading ? (
                        <tr>
                          <td colSpan="8" className="td-empty">
                            <div className="spinner-green" />
                            <p>Memuat data...</p>
                          </td>
                        </tr>
                      ) : data.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="td-empty">
                            <p>Tidak ada data penduduk yang sesuai dengan kriteria pencarian.</p>
                          </td>
                        </tr>
                      ) : (
                        data.map((row) => (
                          <tr key={row.id}>
                            <td><span className="id-badge">#{row.id}</span></td>
                            <td><strong>{row.tahun}</strong></td>
                            <td><code>{row.kode_wilayah}</code></td>
                            <td className="font-semibold">{row.provinsi}</td>
                            <td><span className="gugus-tag">{row.gugus_wilayah || '-'}</span></td>
                            <td><span className="agama-pill">{row.agama}</span></td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>
                              {Number(row.jumlah).toLocaleString('id-ID')}
                            </td>
                            <td>
                              <div className="actions-cell">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(row)}
                                  className="btn-action-icon edit"
                                  title="Ubah Data"
                                >
                                  <Edit2 size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteItem(row)}
                                  className="btn-action-icon delete"
                                  title="Hapus Data"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Table Footer with Pagination */}
                <div className="admin-table-footer">
                  <div className="footer-info">
                    Menampilkan <strong>{data.length}</strong> dari <strong>{total.toLocaleString('id-ID')}</strong> rekaman data
                  </div>

                  <div className="pagination-controls">
                    <div className="limit-selector">
                      <span>Baris per halaman:</span>
                      <select
                        value={limit}
                        onChange={(e) => setLimit(Number(e.target.value))}
                        className="select-limit"
                      >
                        <option value="5">5</option>
                        <option value="10">10</option>
                        <option value="15">15</option>
                        <option value="20">20</option>
                        <option value="25">25</option>
                        <option value="50">50</option>
                      </select>
                    </div>

                    <div className="page-buttons">
                      <button
                        type="button"
                        disabled={page <= 1 || isLoading}
                        onClick={() => loadData(page - 1)}
                        className="btn-page"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <span className="page-indicator">
                        Halaman <strong>{page}</strong> dari <strong>{totalPages || 1}</strong>
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages || isLoading}
                        onClick={() => loadData(page + 1)}
                        className="btn-page"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="admin-modal-overlay is-nested" onClick={() => setIsModalOpen(false)}>
          <div className="admin-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>{modalMode === 'create' ? 'Tambah Data Penduduk' : `Ubah Data Penduduk ID #${editItem?.id}`}</h3>
              <button type="button" className="modal-close-btn" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="admin-alert alert-danger" style={{ margin: '16px 20px 0' }}>
                <AlertCircle size={18} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="admin-modal-form">
              <div className="form-group-admin">
                <label>Tahun Periode *</label>
                <input
                  type="number"
                  min="1990"
                  max="2050"
                  placeholder="Contoh: 2025, 2026..."
                  value={formTahun}
                  onChange={(e) => setFormTahun(e.target.value)}
                  disabled={formSubmitting}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                  Data tersimpan ke MySQL dan otomatis diperbarui di Web Publik (khusus tahun baru, pastikan data Rumah Ibadah tahun tersebut juga tersedia).
                </span>
              </div>

              <div className="form-group-admin">
                <label>Provinsi</label>
                <select
                  value={formKodeWilayah}
                  onChange={(e) => setFormKodeWilayah(e.target.value)}
                  disabled={formSubmitting}
                  required
                >
                  {provinces.map(p => (
                    <option key={p.kode_wilayah} value={p.kode_wilayah}>
                      {p.kode_wilayah} - {p.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group-admin">
                <label>Agama</label>
                <select
                  value={formAgama}
                  onChange={(e) => setFormAgama(e.target.value)}
                  disabled={formSubmitting}
                  required
                >
                  {agamas.map(a => (
                    <option key={a.id || a.nama} value={a.nama}>{a.nama}</option>
                  ))}
                </select>
              </div>

              <div className="form-group-admin">
                <label>Jumlah Pemeluk (Jiwa)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Contoh: 154200"
                  value={formJumlah}
                  onChange={(e) => setFormJumlah(e.target.value)}
                  disabled={formSubmitting}
                  required
                />
                {modalMode === 'create' ? (
                  <span className="field-hint">
                    Jika kombinasi data sudah ada, jumlah akan diproses sesuai mode di bawah.
                  </span>
                ) : (
                  <span className="field-hint">
                    Sistem otomatis menolak data ganda jika kombinasi Tahun, Provinsi, dan Agama sudah ada.
                  </span>
                )}
              </div>

              {modalMode === 'create' && (
                <div className="form-group-admin">
                  <label>Jika kombinasi Tahun, Provinsi &amp; Agama sudah ada</label>
                  <select
                    value={formDuplicateMode}
                    onChange={(e) => setFormDuplicateMode(e.target.value)}
                    disabled={formSubmitting}
                  >
                    <option value="add">Tambahkan ke jumlah yang ada (+Akumulasi)</option>
                    <option value="replace">Timpa dengan jumlah baru</option>
                    <option value="reject">Tolak sebagai data ganda</option>
                  </select>
                </div>
              )}

              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="btn-admin-secondary"
                  onClick={() => setIsModalOpen(false)}
                  disabled={formSubmitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-admin-primary"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteItem && (
        <div className="admin-modal-overlay is-nested" onClick={() => setDeleteItem(null)}>
          <div className="admin-modal-container modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header header-danger">
              <div className="modal-title-flex">
                <AlertCircle size={20} color="#dc2626" />
                <h3>Konfirmasi Hapus Data</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setDeleteItem(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="modal-body-padding">
              <p>Apakah Anda yakin ingin menghapus data penduduk berikut?</p>
              <div className="delete-summary-box">
                <div><strong>ID:</strong> #{deleteItem.id}</div>
                <div><strong>Tahun:</strong> {deleteItem.tahun}</div>
                <div><strong>Provinsi:</strong> {deleteItem.provinsi} ({deleteItem.kode_wilayah})</div>
                <div><strong>Agama:</strong> {deleteItem.agama}</div>
                <div><strong>Jumlah:</strong> {Number(deleteItem.jumlah).toLocaleString('id-ID')} jiwa</div>
              </div>
              <p className="danger-subtext">Tindakan ini tidak dapat dibatalkan dan akan dicatat pada Log Aktivitas.</p>
            </div>

            <div className="admin-modal-footer">
              <button
                type="button"
                className="btn-admin-secondary"
                onClick={() => setDeleteItem(null)}
                disabled={deleteSubmitting}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn-admin-danger"
                onClick={handleDelete}
                disabled={deleteSubmitting}
              >
                {deleteSubmitting ? 'Menghapus...' : 'Ya, Hapus Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

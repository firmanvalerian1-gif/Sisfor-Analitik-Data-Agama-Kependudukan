// src/pages/admin/AdminRumahIbadahView.jsx
import { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import { PimpinanLeafletMap } from './PimpinanCharts';
import {
  Search, Plus, Edit2, Trash2, ChevronLeft, ChevronRight,
  X, AlertCircle, CheckCircle2, RotateCcw, Building2, LayoutGrid,
  MapPin, Database, BarChart2, PieChart, Award, ArrowRight,
  Calendar, ArrowUpDown
} from 'lucide-react';
import {
  AdminAnimatedNumber,
  AdminInteractiveKpiCard
} from './AdminDashboardView';
import { AGAMA_COLORS } from '../../data/agamaColors';
import AdminCrudToast from '../../components/AdminCrudToast';

const CANONICAL_RELIGIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
const RECENT_RUMAH_STORAGE_KEY = 'kemenag_rumah_ibadah_recent_ops';

function loadStoredRecentRumahOps() {
  try {
    const raw = sessionStorage.getItem(RECENT_RUMAH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeAgamaName(name) {
  const s = String(name || '').trim();
  return s === 'Kristen Katolik' ? 'Katolik' : s;
}

function formatCompactUnits(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace('.', ',')} Jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.', ',')} Rb`;
  return n.toLocaleString('id-ID');
}

export default function AdminRumahIbadahView({ defaultLimit = 15 }) {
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

  // Shared Filters
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedTahun, setSelectedTahun] = useState('');
  const [selectedKodeWilayah, setSelectedKodeWilayah] = useState('');
  const [selectedAgama, setSelectedAgama] = useState('');
  const [selectedJenis, setSelectedJenis] = useState('');

  // Analytics state synchronized with MySQL (Dashboard Admin, Pimpinan & Publik)
  const [analyticsStats, setAnalyticsStats] = useState(null);
  const [availableYears, setAvailableYears] = useState([2026, 2025, 2024, 2023, 2022, 2021]);
  const [defaultYear, setDefaultYear] = useState(2025);
  const [rumahDistribution, setRumahDistribution] = useState([]);
  const [rumahByJenis, setRumahByJenis] = useState([]);
  const [allMapProvinces, setAllMapProvinces] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsRefreshTick, setAnalyticsRefreshTick] = useState(0);
  const [topProvSortDesc, setTopProvSortDesc] = useState(true);

  // Analytics & CRUD modals
  const [showJenisDetailModal, setShowJenisDetailModal] = useState(false);
  const [showAllProvModal, setShowAllProvModal] = useState(false);
  const [showCrudModal, setShowCrudModal] = useState(false);

  // Interactive chart hover states (synced across Jenis & Agama charts)
  const [hoveredJenis, setHoveredJenis] = useState(null);
  const [hoveredAgamaCol, setHoveredAgamaCol] = useState(null);

  // Dropdown reference data
  const [provinces, setProvinces] = useState([]);
  const [agamas, setAgamas] = useState([]);
  const [masterJenisList, setMasterJenisList] = useState([]);
  const [years, setYears] = useState([2021, 2022, 2023, 2024, 2025, 2026]);

  // CRUD Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [editItem, setEditItem] = useState(null);

  // Form fields
  const [formTahun, setFormTahun] = useState('2025');
  const [formKodeWilayah, setFormKodeWilayah] = useState('');
  const [formAgama, setFormAgama] = useState('');
  const [formJenis, setFormJenis] = useState('');
  const [formJumlah, setFormJumlah] = useState('');
  const [formDuplicateMode, setFormDuplicateMode] = useState('add');
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Delete modal
  const [deleteItem, setDeleteItem] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Notification Banner / Toast
  const [notice, setNotice] = useState(null);

  // Recent added/updated rumah ibadah records (shown directly at bottom of Data Rumah Ibadah page)
  const [recentDbRows, setRecentDbRows] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentSessionItems, setRecentSessionItems] = useState(loadStoredRecentRumahOps);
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
        sessionStorage.setItem(RECENT_RUMAH_STORAGE_KEY, JSON.stringify(next));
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

  // Load masters
  useEffect(() => {
    async function loadMasters() {
      try {
        const [provRes, agRes, jenisRes, perRes] = await Promise.all([
          adminService.getMaster('provinsi'),
          adminService.getMaster('agama'),
          adminService.getMaster('jenis-rumah-ibadah'),
          adminService.getMaster('periode')
        ]);
        if (provRes.success) setProvinces(provRes.data);
        if (agRes.success) setAgamas(agRes.data);
        if (jenisRes.success) setMasterJenisList(jenisRes.data);
        if (perRes.success && perRes.data.length > 0) {
          const dbYears = perRes.data.map(p => Number(p.tahun));
          setYears(prev => Array.from(new Set([...prev, ...dbYears])).sort((a, b) => a - b));
        }
      } catch (e) {
        console.error('Failed to load masters:', e);
      }
    }
    loadMasters();
  }, []);

  // Load synchronized MySQL analytics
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
          setRumahDistribution(dashRes.rumahDistribution || []);
          setRumahByJenis(dashRes.rumahByJenis || []);
        }

        if (lapRes?.success && lapRes.data) {
          setAllMapProvinces(lapRes.data.allMapProvinces || []);
        }
      } catch (err) {
        console.error('Failed to load rumah ibadah analytics:', err);
      } finally {
        if (active) setAnalyticsLoading(false);
      }
    }
    loadAnalytics();
    return () => { active = false; };
  }, [selectedTahun, selectedKodeWilayah, analyticsRefreshTick]);

  // Fetch paginated data
  const loadData = async (targetPage = page, searchOverride = appliedSearch) => {
    setIsLoading(true);
    try {
      const res = await adminService.getRumahIbadah({
        page: targetPage,
        limit,
        search: String(searchOverride ?? '').trim(),
        tahun: selectedTahun,
        kode_wilayah: selectedKodeWilayah,
        agama: selectedAgama,
        jenis: selectedJenis
      });

      if (res.success) {
        setData(res.data);
        setTotal(res.total);
        setPage(res.page);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      console.error('Failed to fetch rumah ibadah data:', err);
      showNotice('danger', err.message || 'Gagal memuat data rumah ibadah.');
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
  }, [selectedTahun, selectedKodeWilayah, selectedAgama, selectedJenis, appliedSearch, limit]);

  const loadDataRef = useRef(loadData);
  const pageRef = useRef(page);

  useEffect(() => {
    loadDataRef.current = loadData;
    pageRef.current = page;
  });

  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      setAnalyticsRefreshTick((t) => t + 1);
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

  // Fetch newest rows directly from MySQL (ORDER BY id DESC) for "Data Rumah Ibadah Terbaru"
  useEffect(() => {
    let active = true;
    async function loadRecentDb() {
      setRecentLoading(true);
      try {
        const res = await adminService.getRumahIbadah({
          page: 1,
          limit: 8,
          sortBy: 'id',
          sortOrder: 'DESC'
        });
        if (active && res.success) {
          setRecentDbRows(Array.isArray(res.data) ? res.data : []);
        }
      } catch (err) {
        console.error('Failed to fetch recent rumah ibadah rows:', err);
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

  const handleModalSearchSubmit = (e) => {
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
    setSelectedJenis('');
  };

  // Filtered jenis options based on selected agama in form
  const availableJenisForForm = masterJenisList.filter(
    j => !formAgama || j.agama.toLowerCase() === formAgama.toLowerCase()
  );

  // Filtered jenis options for top filter
  const availableJenisForFilter = masterJenisList.filter(
    j => !selectedAgama || j.agama.toLowerCase() === selectedAgama.toLowerCase()
  );

  // Open Create
  const handleOpenCreate = () => {
    setModalMode('create');
    setEditItem(null);
    const defaultAgama = selectedAgama || agamas[0]?.nama || 'Islam';
    const firstJenis = selectedJenis || masterJenisList.find(j => j.agama.toLowerCase() === defaultAgama.toLowerCase())?.jenis || 'Masjid Jami';

    const defaultTahun = selectedTahun || String(defaultYear || years[years.length - 1] || '2025');
    setFormTahun(defaultTahun);
    setFormKodeWilayah(selectedKodeWilayah || provinces[0]?.kode_wilayah || '11');
    setFormAgama(defaultAgama);
    setFormJenis(firstJenis);
    setFormJumlah('');
    setFormDuplicateMode('add');
    setFormError('');
    setIsModalOpen(true);
  };

  // Open Edit
  const handleOpenEdit = (item) => {
    setModalMode('edit');
    setEditItem(item);
    setFormTahun(String(item.tahun));
    setFormKodeWilayah(String(item.kode_wilayah || ''));
    setFormAgama(item.agama || '');
    setFormJenis(item.jenis || '');
    setFormJumlah(String(item.jumlah ?? ''));
    setFormError('');
    setIsModalOpen(true);
  };

  // When form agama changes, pick first matching jenis (or clear if none exists)
  const handleAgamaChangeInForm = (newAgama) => {
    setFormAgama(newAgama);
    const matching = masterJenisList.find(j => j.agama.toLowerCase() === newAgama.toLowerCase());
    setFormJenis(matching ? matching.jenis : '');
  };

  // Save Add/Edit
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formTahun || !formKodeWilayah || !formAgama || !formJenis || formJumlah === '') {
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
      setFormError('Jumlah rumah ibadah harus berupa angka bulat positif.');
      return;
    }

    setFormSubmitting(true);
    try {
      const payload = {
        tahun: Number(formTahun),
        kode_wilayah: formKodeWilayah,
        agama: formAgama,
        jenis: formJenis,
        jumlah: jml
      };

      if (modalMode === 'create') {
        const res = await adminService.createRumahIbadah({
          ...payload,
          duplicateMode: formDuplicateMode
        });
        if (res.success) {
          showNotice(
            'success',
            res.message || `Data rumah ibadah tahun ${payload.tahun} berhasil ditambahkan.`,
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
        const res = await adminService.updateRumahIbadah(editItem.id, payload);
        if (res.success) {
          showNotice(
            'success',
            res.message || `Data rumah ibadah ID #${editItem.id} berhasil diperbarui.`,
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
      const res = await adminService.deleteRumahIbadah(deleteItem.id);
      if (res.success) {
        const deletedId = Number(deleteItem.id);
        showNotice('success', `Data rumah ibadah ID #${deleteItem.id} berhasil dihapus.`);
        setRecentSessionItems(prev => {
          const next = prev.filter(item => Number(item.id) !== deletedId);
          try {
            sessionStorage.setItem(RECENT_RUMAH_STORAGE_KEY, JSON.stringify(next));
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

  // Derived MySQL analytics computations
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
  const normalizedSelectedAgama = normalizeAgamaName(selectedAgama);

  // Filtered Jenis Breakdown (from MySQL rumahByJenis)
  const filteredJenisBreakdown = useMemo(() => {
    const filtered = (rumahByJenis || []).filter(item => {
      if (selectedAgama && normalizeAgamaName(item.agama) !== normalizedSelectedAgama) return false;
      if (selectedJenis && item.jenis !== selectedJenis) return false;
      return true;
    });
    const sumFiltered = filtered.reduce((acc, item) => acc + Number(item.total || 0), 0);
    return {
      items: filtered.map((item) => {
        const normAgama = normalizeAgamaName(item.agama);
        return {
          ...item,
          normAgama,
          total: Number(item.total || 0),
          pct: sumFiltered > 0 ? (Number(item.total || 0) / sumFiltered) * 100 : 0,
          color: AGAMA_COLORS[normAgama] || '#065F46'
        };
      }),
      totalUnits: sumFiltered
    };
  }, [rumahByJenis, selectedAgama, normalizedSelectedAgama, selectedJenis]);

  const top5Jenis = useMemo(
    () => filteredJenisBreakdown.items.slice(0, 5),
    [filteredJenisBreakdown]
  );

  const jenisAxisMeta = useMemo(() => {
    const maxVal = top5Jenis.reduce((m, r) => Math.max(m, r.total), 0);
    let step = 50_000;
    if (maxVal <= 500) step = 100;
    else if (maxVal <= 5_000) step = 1_000;
    else if (maxVal <= 25_000) step = 5_000;
    else if (maxVal <= 100_000) step = 20_000;
    const xMax = Math.max(step * 5, Math.ceil((maxVal * 1.12) / step) * step);
    const ticks = Array.from({ length: 6 }, (_, i) => Math.round((xMax / 5) * i));
    return { xMax, ticks };
  }, [top5Jenis]);

  // Agama vertical column chart from MySQL rumahDistribution
  const religionBarMeta = useMemo(() => {
    const byName = new Map();
    (rumahDistribution || []).forEach(item => {
      byName.set(normalizeAgamaName(item.agama), Number(item.total ?? 0));
    });
    const rawRows = CANONICAL_RELIGIONS.map((name) => {
      const matchedDbAgama = agamas.find(
        (a) => normalizeAgamaName(a.nama) === name
      )?.nama;
      return {
        agama: name,
        dbAgamaValue: matchedDbAgama || (name === 'Katolik' ? 'Kristen Katolik' : name),
        total: byName.get(name) || 0,
        color: AGAMA_COLORS[name] || '#64748B'
      };
    });
    const sumTotal = rawRows.reduce((s, r) => s + r.total, 0);
    const rows = rawRows.map((r) => ({
      ...r,
      pct: sumTotal > 0 ? (r.total / sumTotal) * 100 : 0
    }));
    const maxVal = rows.reduce((m, r) => Math.max(m, r.total), 0);
    let step = 100_000;
    if (maxVal <= 500) step = 100;
    else if (maxVal <= 5_000) step = 1_000;
    else if (maxVal <= 25_000) step = 5_000;
    else if (maxVal <= 100_000) step = 25_000;
    else if (maxVal <= 350_000) step = 75_000;
    const yMax = Math.max(step * 4, Math.ceil((maxVal * 1.12) / step) * step);
    const ticks = Array.from({ length: 5 }, (_, i) => Math.round((yMax / 4) * (4 - i)));
    return { rows, yMax, ticks };
  }, [rumahDistribution]);

  // Top Provinces ranking (handles optional active Agama filter via p.agamaRumah)
  const rankedProvinces = useMemo(() => {
    const getProvVal = (p) => {
      if (selectedAgama && p.agamaRumah) {
        return Number(p.agamaRumah[normalizedSelectedAgama] || 0);
      }
      return Number(p.totalRumahIbadah || 0);
    };
    const nationalSum = (allMapProvinces || []).reduce((s, p) => s + getProvVal(p), 0);
    const sorted = [...(allMapProvinces || [])]
      .map(p => ({
        ...p,
        metricVal: getProvVal(p),
        sharePct: nationalSum > 0 ? (getProvVal(p) / nationalSum) * 100 : 0
      }))
      .sort((a, b) => (topProvSortDesc ? b.metricVal - a.metricVal : a.metricVal - b.metricVal));
    return sorted.map((p, idx) => ({
      ...p,
      rank: idx + 1
    }));
  }, [allMapProvinces, selectedAgama, normalizedSelectedAgama, topProvSortDesc]);

  const top5Provinces = useMemo(() => rankedProvinces.slice(0, 5), [rankedProvinces]);

  // Effective Total Rumah Ibadah KPI (matches national/province + active religion/jenis filters)
  const displayedTotalUnits = useMemo(() => {
    if (selectedAgama || selectedJenis) {
      return filteredJenisBreakdown.totalUnits;
    }
    return Number(analyticsStats?.totalRumahIbadah || 0);
  }, [selectedAgama, selectedJenis, filteredJenisBreakdown, analyticsStats]);

  const formatAxisLabel = (val) => {
    if (val === 0) return '0';
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
    if (val >= 1_000) return `${Math.round(val / 1_000)} Rb`;
    return String(val);
  };

  const activeHighlightAgama =
    hoveredJenis?.normAgama || hoveredAgamaCol?.agama || normalizedSelectedAgama || '';

  return (
    <div className="admin-view-content admin-exec-dashboard admin-rumah-page">
      {/* Header Banner */}
      <section className="admin-penduduk-hero">
        <div className="admin-penduduk-hero-left">
          <div className="admin-penduduk-hero-icon" aria-hidden="true">
            <Building2 size={24} color="#FFFFFF" />
          </div>
          <div>
            <h1 className="admin-penduduk-hero-title">Data Rumah Ibadah</h1>
            <p className="admin-penduduk-hero-subtitle">
              Kelola dan analisis data rumah ibadah di {wilayahDisplayName}.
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
              aria-label="Filter Tahun"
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
              aria-label="Filter Wilayah"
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
            title="Cari dan kelola data rumah ibadah di MySQL (Agama / Jenis / Tambah / Edit / Hapus)"
          >
            <Search size={15} color="#064E3B" />
            <span>Cari</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="btn-admin-primary btn-icon-text"
            title="Tambah data rumah ibadah baru ke database MySQL"
          >
            <Plus size={16} /> Tambah Data Rumah Ibadah
          </button>
        </div>
      </section>

      {/* Notice Banner & Floating Toast */}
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
          icon={<Building2 size={22} color="#FFFFFF" />}
          label="Total Rumah Ibadah"
          value={(tick) => (
            <AdminAnimatedNumber
              value={displayedTotalUnits}
              isReady={Boolean(analyticsStats)}
              fallback="..."
              replayKey={tick}
            />
          )}
          isGrowth
          subText={
            !selectedAgama && !selectedJenis && analyticsStats?.rumahGrowth !== null && analyticsStats?.rumahGrowth !== undefined
              ? `↑ ${analyticsStats.rumahGrowth > 0 ? '+' : ''}${analyticsStats.rumahGrowth.toFixed(2).replace('.', ',')}% dari tahun sebelumnya`
              : `Data MySQL tahun ${effectiveYear}`
          }
          actionLabel="Rincian"
          tooltip="Klik untuk melihat seluruh jenis rumah ibadah"
          onClick={() => setShowJenisDetailModal(true)}
        />

        <AdminInteractiveKpiCard
          icon={<LayoutGrid size={22} color="#FFFFFF" />}
          label="Jumlah Jenis Rumah Ibadah"
          value={(tick) => (
            <AdminAnimatedNumber
              value={selectedAgama ? availableJenisForFilter.length : (analyticsStats?.totalJenisMaster || masterJenisList.length || 24)}
              formatter={(v) => String(Math.round(v))}
              replayKey={tick}
            />
          )}
          isGrowth
          subText={selectedAgama ? `Jenis pada agama ${normalizedSelectedAgama}` : 'Terdaftar pada 6 agama resmi'}
          actionLabel="Jenis"
          tooltip="Klik untuk melihat daftar jenis rumah ibadah"
          onClick={() => setShowJenisDetailModal(true)}
        />

        <AdminInteractiveKpiCard
          icon={<MapPin size={22} color="#FFFFFF" />}
          label="Cakupan Provinsi"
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
          tooltip="Klik untuk melihat peringkat 34 provinsi"
          onClick={() => setShowAllProvModal(true)}
        />

        <AdminInteractiveKpiCard
          icon={<Database size={22} color="#FFFFFF" />}
          label="Total Rekaman Data"
          value={(tick) => (
            <AdminAnimatedNumber
              value={analyticsStats?.countRumahRows ?? 0}
              isReady={Boolean(analyticsStats)}
              replayKey={tick}
            />
          )}
          isGrowth
          subText={`${Number(total || 0).toLocaleString('id-ID')} baris aktif • Kelola Data →`}
          actionLabel="Kelola"
          tooltip="Klik untuk membuka tabel kelola data rumah ibadah MySQL"
          onClick={() => setShowCrudModal(true)}
        />
      </section>

      {/* Row 2: Horizontal Bar (Berdasarkan Jenis) + Vertical Column Chart (Komposisi Berdasarkan Agama) */}
      <section className="admin-rumah-two-grid">
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <BarChart2 size={18} color="#064E3B" />
              <span>Jumlah Rumah Ibadah Berdasarkan Jenis ({effectiveYear})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {selectedJenis && (
                <button
                  type="button"
                  onClick={() => setSelectedJenis('')}
                  className="admin-map-reset-chip"
                  title="Hapus filter jenis"
                >
                  <span>{selectedJenis}</span>
                  <X size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowJenisDetailModal(true)}
                className="admin-card-see-all"
              >
                Lihat Detail <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div className="admin-exec-card-body">
            {top5Jenis.length === 0 ? (
              <p className="empty-text">
                {analyticsLoading ? 'Memuat data jenis rumah ibadah...' : 'Belum ada data untuk filter ini.'}
              </p>
            ) : (
              <div className="admin-rumah-hbar-wrap">
                <div className="admin-rumah-hbar-grid">
                  {jenisAxisMeta.ticks.map((_, idx) => (
                    <div
                      key={idx}
                      className="admin-penduduk-hbar-gridline"
                      style={{ left: `${(idx / 5) * 100}%` }}
                    />
                  ))}

                  <div
                    key={`rhbar-${effectiveYear}-${selectedKodeWilayah || 'all'}-${selectedAgama || 'all'}-${analyticsRefreshTick}`}
                    className="admin-penduduk-hbar-rows"
                  >
                    {top5Jenis.map((item, idx) => {
                      const widthPct = jenisAxisMeta.xMax > 0
                        ? Math.min(100, Math.max(item.total > 0 ? 1.8 : 0, (item.total / jenisAxisMeta.xMax) * 100))
                        : 0;
                      const isRowActive =
                        hoveredJenis?.jenis === item.jenis ||
                        selectedJenis === item.jenis ||
                        (Boolean(activeHighlightAgama) && item.normAgama === activeHighlightAgama);
                      const isRowDimmed =
                        (Boolean(hoveredJenis) && hoveredJenis.jenis !== item.jenis) ||
                        (!hoveredJenis && Boolean(activeHighlightAgama) && item.normAgama !== activeHighlightAgama);
                      return (
                        <div
                          key={`${item.jenis}-${item.agama}`}
                          role="button"
                          tabIndex={0}
                          style={{ '--hbar-idx': idx }}
                          className={`admin-rumah-hbar-row${isRowActive ? ' is-active' : ''}${isRowDimmed ? ' is-dimmed' : ''}`}
                          onMouseEnter={() => setHoveredJenis(item)}
                          onMouseLeave={() => setHoveredJenis(null)}
                          onClick={() => setSelectedJenis(prev => prev === item.jenis ? '' : item.jenis)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedJenis(prev => prev === item.jenis ? '' : item.jenis);
                            }
                          }}
                          title={`${item.jenis} (${item.agama}): ${item.total.toLocaleString('id-ID')} unit (${item.pct.toFixed(1).replace('.', ',')}%) — Klik untuk filter`}
                        >
                          <span className="admin-rumah-hbar-label" title={item.jenis}>
                            {item.jenis}
                          </span>
                          <div className="admin-penduduk-hbar-track">
                            <div
                              className="admin-penduduk-hbar-fill"
                              style={{ width: `${widthPct}%`, background: item.color }}
                            />
                            <span className="admin-penduduk-hbar-pct">
                              {item.total.toLocaleString('id-ID')}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="admin-rumah-hbar-xaxis">
                  {jenisAxisMeta.ticks.map((t, idx) => (
                    <span key={idx}>{formatAxisLabel(t)}</span>
                  ))}
                </div>

                <div className={`admin-penduduk-agama-inspector${hoveredJenis ? ' is-visible' : ''}`}>
                  {hoveredJenis ? (
                    <>
                      <span
                        className="admin-penduduk-inspector-dot"
                        style={{ backgroundColor: hoveredJenis.color }}
                      />
                      <strong>{hoveredJenis.jenis}</strong>
                      <span>({hoveredJenis.normAgama})</span>
                      <span>•</span>
                      <span>{hoveredJenis.total.toLocaleString('id-ID')} unit</span>
                      <span
                        className="admin-penduduk-inspector-pct"
                        style={{ color: hoveredJenis.color, backgroundColor: `${hoveredJenis.color}16` }}
                      >
                        {hoveredJenis.pct.toFixed(1).replace('.', ',')}%
                      </span>
                    </>
                  ) : (
                    <span className="admin-penduduk-inspector-hint">
                      Hover batang untuk melihat rincian unit &amp; menyinkronkan agama di kanan, atau klik untuk filter.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <PieChart size={18} color="#064E3B" />
              <span>Komposisi Rumah Ibadah Berdasarkan Agama ({effectiveYear})</span>
            </div>
            {selectedAgama && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAgama('');
                  setSelectedJenis('');
                }}
                className="admin-map-reset-chip"
                title="Tampilkan semua agama"
              >
                <span>{normalizedSelectedAgama}</span>
                <X size={11} />
              </button>
            )}
          </div>

          <div className="admin-exec-card-body">
            <div className="admin-rumah-agama-legend">
              {religionBarMeta.rows.map(r => {
                const isLegendActive = activeHighlightAgama === r.agama;
                const isLegendDimmed = Boolean(activeHighlightAgama) && !isLegendActive;
                return (
                  <button
                    key={r.agama}
                    type="button"
                    onMouseEnter={() => setHoveredAgamaCol(r)}
                    onMouseLeave={() => setHoveredAgamaCol(null)}
                    onClick={() => {
                      setSelectedAgama(prev => normalizeAgamaName(prev) === r.agama ? '' : r.dbAgamaValue);
                      setSelectedJenis('');
                    }}
                    className={`admin-rumah-legend-item ${isLegendActive ? 'active' : ''}${isLegendDimmed ? ' is-dimmed' : ''}`}
                    style={{ '--legend-color': r.color }}
                    title={`Filter agama ${r.agama}`}
                  >
                    <span className="admin-rumah-legend-dot" style={{ background: r.color }} />
                    <span>{r.agama}</span>
                  </button>
                );
              })}
            </div>

            <div className="admin-rumah-vbar-wrap">
              <div className="admin-rumah-vbar-yaxis">
                {religionBarMeta.ticks.map((t, idx) => (
                  <span key={idx}>{formatAxisLabel(t)}</span>
                ))}
              </div>

              <div className="admin-rumah-vbar-plot">
                <div className="admin-rumah-vbar-gridlines" aria-hidden="true">
                  {religionBarMeta.ticks.map((_, idx) => (
                    <div key={idx} className="admin-penduduk-vbar-gridline" />
                  ))}
                </div>

                <div
                  key={`rvbar-${effectiveYear}-${selectedKodeWilayah || 'all'}-${analyticsRefreshTick}`}
                  className="admin-rumah-vbar-columns"
                >
                  {religionBarMeta.rows.map((row, idx) => {
                    const heightPct = religionBarMeta.yMax > 0
                      ? Math.min(100, Math.max(row.total > 0 ? 3.5 : 0, (row.total / religionBarMeta.yMax) * 100))
                      : 0;
                    const isActive = activeHighlightAgama === row.agama;
                    const isDimmed = Boolean(activeHighlightAgama) && !isActive;
                    const isHoveredCol = hoveredAgamaCol?.agama === row.agama;
                    return (
                      <button
                        key={row.agama}
                        type="button"
                        style={{ '--vbar-idx': idx, '--bar-color': row.color }}
                        onMouseEnter={() => setHoveredAgamaCol(row)}
                        onMouseLeave={() => setHoveredAgamaCol(null)}
                        onClick={() => {
                          setSelectedAgama(prev => normalizeAgamaName(prev) === row.agama ? '' : row.dbAgamaValue);
                          setSelectedJenis('');
                        }}
                        className={`admin-rumah-vbar-col-btn ${isActive ? 'active' : ''}${isDimmed ? ' is-dimmed' : ''}`}
                        title={`${row.agama}: ${row.total.toLocaleString('id-ID')} unit (${row.pct.toFixed(2).replace('.', ',')}%) — Klik untuk filter agama`}
                      >
                        <div className="admin-rumah-vbar-bar-track">
                          {isHoveredCol && (
                            <span
                              className="admin-penduduk-vbar-tooltip admin-rumah-vbar-tooltip"
                              style={{ bottom: `calc(${heightPct}% + 22px)` }}
                              role="status"
                            >
                              <strong>{row.total.toLocaleString('id-ID')} unit</strong>
                              <em style={{ color: '#6EE7B7' }}>
                                {row.pct.toFixed(2).replace('.', ',')}% pangsa
                              </em>
                            </span>
                          )}
                          <span
                            className="admin-rumah-vbar-val"
                            style={{ bottom: `calc(${heightPct}% + 4px)` }}
                          >
                            {formatCompactUnits(row.total)}
                          </span>
                          <div
                            className="admin-penduduk-vbar-bar"
                            style={{ height: `${heightPct}%`, background: row.color }}
                          >
                            <div className="admin-penduduk-vbar-cap" />
                          </div>
                        </div>
                        <span className="admin-penduduk-vbar-year">{row.agama}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Map Left + Top 5 Provinces Right */}
      <section className="admin-rumah-bottom-grid">
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <MapPin size={18} color="#064E3B" />
              <span>Peta Persebaran Rumah Ibadah di Indonesia ({effectiveYear})</span>
            </div>
          </div>

          <div className="admin-exec-card-body">
            <PimpinanLeafletMap
              provincesData={allMapProvinces}
              mode="rumahIbadah"
              colorPalette="forest"
              selectedProvinsi={selectedProvinceObj ? (selectedProvinceObj.nama || selectedProvinceObj.provinsi) : ''}
              year={effectiveYear}
              height={280}
              showRegionPills={false}
              modalTitle={`Peta Persebaran Rumah Ibadah di Indonesia (Tahun ${effectiveYear})`}
              onSelectProvince={(pStats) => {
                if (!pStats?.kode_wilayah) return;
                setSelectedKodeWilayah(prev =>
                  String(prev) === String(pStats.kode_wilayah) ? '' : String(pStats.kode_wilayah)
                );
              }}
            />
          </div>
        </div>

        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <Award size={18} color="#064E3B" />
              <span>Top 5 Provinsi dengan Rumah Ibadah Terbanyak</span>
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
                    <th
                      className="text-right admin-rumah-sortable-th"
                      onClick={() => setTopProvSortDesc(v => !v)}
                      title="Klik untuk mengurutkan terbanyak/tersedikit"
                    >
                      <span className="admin-rumah-th-sort-wrap">
                        Jumlah Rumah Ibadah <ArrowUpDown size={13} />
                      </span>
                    </th>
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
                      const maxShare = Math.max(...top5Provinces.map(x => x.sharePct), 1);
                      const barRelPct = Math.min(100, Math.max(8, (p.sharePct / maxShare) * 100));
                      return (
                        <tr
                          key={p.kode_wilayah}
                          style={{ '--admin-row-idx': idx }}
                          className={isFocused ? 'is-focused' : ''}
                          onClick={() =>
                            setSelectedKodeWilayah(prev =>
                              String(prev) === String(p.kode_wilayah) ? '' : String(p.kode_wilayah)
                            )
                          }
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
                              {isFocused && (
                                <span className="admin-penduduk-top5-tag is-active">Aktif</span>
                              )}
                            </div>
                          </td>
                          <td className="text-right font-mono">{p.metricVal.toLocaleString('id-ID')}</td>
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
          </div>
        </div>
      </section>

      {/* Row 4: Data Rumah Ibadah Terbaru (Langsung terlihat setelah Admin menambah/mengubah data) */}
      <section ref={recentSectionRef} className="admin-exec-card admin-penduduk-recent-card">
        <div className="admin-exec-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Database size={17} color="#064e3b" />
            <h3 className="admin-exec-card-title" style={{ margin: 0 }}>
              Data Rumah Ibadah Terbaru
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
                  <th>Jenis Rumah Ibadah</th>
                  <th style={{ textAlign: 'right' }}>Jumlah Unit</th>
                  <th style={{ width: '175px' }}>Status</th>
                  <th style={{ width: '106px', textAlign: 'center' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {recentLoading && displayedRecentRows.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="td-empty" style={{ padding: '28px 16px' }}>
                      <p style={{ margin: 0 }}>Memuat rekaman data terbaru...</p>
                    </td>
                  </tr>
                ) : displayedRecentRows.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="td-empty" style={{ padding: '28px 16px' }}>
                      <p style={{ margin: 0 }}>Belum ada rekaman data rumah ibadah di MySQL.</p>
                    </td>
                  </tr>
                ) : (
                  displayedRecentRows.map((row) => {
                    const isHighlighted = Number(highlightedId) === Number(row.id);
                    const hasSessionTag = Boolean(row._recentTag);
                    const normAg = normalizeAgamaName(row.agama);
                    return (
                      <tr
                        key={`recent-ri-${row.id}`}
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
                                backgroundColor: AGAMA_COLORS[normAg] || '#064e3b',
                                flexShrink: 0
                              }}
                            />
                            {row.agama}
                          </span>
                        </td>
                        <td><span className="jenis-badge">{row.jenis}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {Number(row.jumlah).toLocaleString('id-ID')} unit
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

      {/* Analytics Detail Modal 1: Rincian Seluruh Jenis Rumah Ibadah */}
      {showJenisDetailModal && (
        <div className="admin-modal-overlay" onClick={() => setShowJenisDetailModal(false)}>
          <div className="admin-modal-container admin-penduduk-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Rincian Rumah Ibadah Berdasarkan Jenis ({effectiveYear})</h3>
              <button type="button" onClick={() => setShowJenisDetailModal(false)} className="modal-close-btn">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-padding" style={{ maxHeight: '62vh', overflowY: 'auto' }}>
              <p className="text-muted" style={{ fontSize: '0.85rem', marginBottom: '12px' }}>
                Wilayah: <strong>{wilayahDisplayName}</strong> &middot; Total:{' '}
                <strong>{filteredJenisBreakdown.totalUnits.toLocaleString('id-ID')}</strong> unit
              </p>
              <table className="admin-penduduk-top5-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Jenis Rumah Ibadah</th>
                    <th>Agama</th>
                    <th className="text-right">Jumlah Unit</th>
                    <th className="text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredJenisBreakdown.items.map((item, idx) => (
                    <tr
                      key={`${item.jenis}-${item.agama}`}
                      onClick={() => {
                        setSelectedJenis(item.jenis);
                        setShowJenisDetailModal(false);
                      }}
                      title="Klik untuk memfilter jenis ini"
                    >
                      <td className="font-mono">{idx + 1}</td>
                      <td className="font-semibold">{item.jenis}</td>
                      <td>{item.agama}</td>
                      <td className="text-right font-mono">{item.total.toLocaleString('id-ID')}</td>
                      <td className="text-right font-mono font-semibold">
                        {item.pct.toFixed(2).replace('.', ',')}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-modal-footer">
              <button
                type="button"
                onClick={() => setShowJenisDetailModal(false)}
                className="btn-admin-primary"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Analytics Detail Modal 2: Peringkat 34 Provinsi */}
      {showAllProvModal && (
        <div className="admin-modal-overlay" onClick={() => setShowAllProvModal(false)}>
          <div className="admin-modal-container admin-penduduk-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Peringkat Rumah Ibadah 34 Provinsi ({effectiveYear})</h3>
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
                    <th className="text-right">Jumlah Rumah Ibadah</th>
                    <th className="text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedProvinces.map(p => (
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
                      <td className="text-right font-mono">{p.metricVal.toLocaleString('id-ID')}</td>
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

      {/* CRUD Management & Search Modal (Triggered by "Cari" or "Kelola & Cari Tabel Data") */}
      {showCrudModal && (
        <div className="admin-modal-overlay" onClick={() => setShowCrudModal(false)}>
          <div className="admin-modal-container admin-penduduk-modal-xl" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Cari &amp; Kelola Data Rumah Ibadah</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Perubahan di sini otomatis memperbarui grafik, peta, Pimpinan, dan Web Publik.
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
              {/* Filter Bar */}
              <div className="admin-filter-bar" style={{ marginBottom: '14px' }}>
                <form onSubmit={handleModalSearchSubmit} className="search-box-admin">
                  <Search size={16} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Cari provinsi, jenis, atau agama..."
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
                    onChange={(e) => {
                      setSelectedAgama(e.target.value);
                      setSelectedJenis('');
                    }}
                    className="select-admin"
                  >
                    <option value="">Semua Agama</option>
                    {agamas.map(a => (
                      <option key={a.id || a.nama} value={a.nama}>{a.nama}</option>
                    ))}
                  </select>

                  <select
                    value={selectedJenis}
                    onChange={(e) => setSelectedJenis(e.target.value)}
                    className="select-admin"
                  >
                    <option value="">Semua Jenis</option>
                    {availableJenisForFilter.map(j => (
                      <option key={j.id || j.jenis} value={j.jenis}>{j.jenis}</option>
                    ))}
                  </select>

                  {(search || appliedSearch || selectedTahun || selectedKodeWilayah || selectedAgama || selectedJenis) && (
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
                        <th>Agama</th>
                        <th>Jenis Rumah Ibadah</th>
                        <th style={{ textAlign: 'right' }}>Jumlah Unit</th>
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
                            <p>Tidak ada data rumah ibadah yang sesuai kriteria pencarian.</p>
                          </td>
                        </tr>
                      ) : (
                        data.map((row) => (
                          <tr key={row.id}>
                            <td><span className="id-badge">#{row.id}</span></td>
                            <td><strong>{row.tahun}</strong></td>
                            <td><code>{row.kode_wilayah}</code></td>
                            <td className="font-semibold">{row.provinsi}</td>
                            <td><span className="agama-pill">{row.agama}</span></td>
                            <td><span className="jenis-badge">{row.jenis}</span></td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>
                              {Number(row.jumlah).toLocaleString('id-ID')} unit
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

                {/* Footer & Pagination */}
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
              <h3>{modalMode === 'create' ? 'Tambah Data Rumah Ibadah' : `Ubah Data Rumah Ibadah ID #${editItem?.id}`}</h3>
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
                  Data tersimpan ke MySQL dan otomatis diperbarui di Web Publik (khusus tahun baru, pastikan data Penduduk tahun tersebut juga tersedia).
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
                  onChange={(e) => handleAgamaChangeInForm(e.target.value)}
                  disabled={formSubmitting}
                  required
                >
                  {agamas.map(a => (
                    <option key={a.id || a.nama} value={a.nama}>{a.nama}</option>
                  ))}
                </select>
              </div>

              <div className="form-group-admin">
                <label>Jenis Rumah Ibadah</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select
                    value={formJenis}
                    onChange={(e) => setFormJenis(e.target.value)}
                    disabled={formSubmitting}
                    style={{ flex: 1 }}
                    required
                  >
                    {availableJenisForForm.map(j => (
                      <option key={j.id || j.jenis} value={j.jenis}>{j.jenis}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group-admin">
                <label>Jumlah Unit</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Contoh: 1250"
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
                    Sistem otomatis menolak duplikat untuk Tahun, Provinsi, Agama, dan Jenis yang sama.
                  </span>
                )}
              </div>

              {modalMode === 'create' && (
                <div className="form-group-admin">
                  <label>Jika kombinasi Tahun, Provinsi, Agama &amp; Jenis sudah ada</label>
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
              <p>Apakah Anda yakin ingin menghapus data rumah ibadah berikut?</p>
              <div className="delete-summary-box">
                <div><strong>ID:</strong> #{deleteItem.id}</div>
                <div><strong>Tahun:</strong> {deleteItem.tahun}</div>
                <div><strong>Provinsi:</strong> {deleteItem.provinsi} ({deleteItem.kode_wilayah})</div>
                <div><strong>Agama:</strong> {deleteItem.agama}</div>
                <div><strong>Jenis:</strong> {deleteItem.jenis}</div>
                <div><strong>Jumlah:</strong> {Number(deleteItem.jumlah).toLocaleString('id-ID')} unit</div>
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

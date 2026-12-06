// src/pages/dashboard.jsx
import React, { useState, useMemo } from 'react';
import { processRumahIbadahData } from '../utils/dashboardHelper';
import { formatNumber, getMasterData } from '../services/dataService';

const Dashboard = () => {
  const [searchTerm, setSearchTerm] = useState('');

  // Process data directly from dataService
  const data = useMemo(() => {
    return processRumahIbadahData(getMasterData());
  }, []);


  // Filter berdasarkan pencarian provinsi
  const filteredData = useMemo(() => {
    return data.filter((item) =>
      item.provinsi.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [data, searchTerm]);

  // Hitung Total Keseluruhan Nasional
  const nationalSummary = useMemo(() => {
    return data.reduce(
      (acc, item) => ({
        islam: acc.islam + item.totalIslam,
        kristen: acc.kristen + item.totalKristen,
        katolik: acc.katolik + item.totalKatolik,
        hindu: acc.hindu + item.totalHindu,
        buddha: acc.buddha + item.totalBuddha,
        khonghucu: acc.khonghucu + item.totalKhonghucu,
        total: acc.total + item.totalSemua,
      }),
      { islam: 0, kristen: 0, katolik: 0, hindu: 0, buddha: 0, khonghucu: 0, total: 0 }
    );
  }, [data]);

  return (
    <div style={{ padding: '32px 0 50px' }}>
      <div className="container">
        <div style={{ marginBottom: '28px' }}>
          <div className="section-label-kemenag">DATA PERIBADATAN NASIONAL</div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '6px' }}>
            Dashboard Ringkasan Rumah Ibadah
          </h2>
          <p style={{ color: 'var(--text-subtle)', marginTop: '4px' }}>
            Rekapitulasi fasilitas peribadatan 34 provinsi di Indonesia berdasarkan data resmi Kemenag RI
          </p>
        </div>

        {/* 1. Metric Cards Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '28px' }}>
          <Card title="Islam" count={nationalSummary.islam} color="#059669" bg="#ecfdf5" />
          <Card title="Kristen" count={nationalSummary.kristen} color="#2563eb" bg="#eff6ff" />
          <Card title="Katolik" count={nationalSummary.katolik} color="#7c3aed" bg="#f5f3ff" />
          <Card title="Hindu" count={nationalSummary.hindu} color="#ea580c" bg="#fff7ed" />
          <Card title="Buddha" count={nationalSummary.buddha} color="#0d9488" bg="#f0fdfa" />
          <Card title="Khonghucu" count={nationalSummary.khonghucu} color="#dc2626" bg="#fef2f2" />
        </div>

        {/* 2. Filter & Table Section */}
        <div className="card-kemenag">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>Data Fasilitas Per Provinsi</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>Daftar komparasi jumlah rumah ibadah per provinsi</p>
            </div>
            <input
              type="text"
              placeholder="Cari nama provinsi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-search-kemenag"
              style={{ minWidth: '240px' }}
            />
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="table-kemenag">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Provinsi</th>
                  <th>Islam</th>
                  <th>Kristen</th>
                  <th>Katolik</th>
                  <th>Hindu</th>
                  <th>Buddha</th>
                  <th>Khonghucu</th>
                  <th style={{ textAlign: 'right' }}>Total Fasilitas</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, idx) => (
                  <tr key={row.provinsi || idx}>
                    <td style={{ color: '#94a3b8', fontWeight: 600 }}>{idx + 1}</td>
                    <td style={{ fontWeight: 800, color: '#0f172a' }}>{row.provinsi}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(row.totalIslam)}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(row.totalKristen)}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(row.totalKatolik)}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(row.totalHindu)}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(row.totalBuddha)}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(row.totalKhonghucu)}</td>
                    <td style={{ fontWeight: 800, textAlign: 'right', color: '#059669' }}>
                      {formatNumber(row.totalSemua)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

// Sub-component Card
const Card = ({ title, count, color }) => (
  <div
    style={{
      backgroundColor: '#fff',
      borderLeft: `5px solid ${color}`,
      padding: '18px 20px',
      borderRadius: '12px',
      boxShadow: 'var(--shadow-sm)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between'
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontSize: '0.78rem', color: color, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {title}
      </span>
      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color }} />
    </div>
    <div style={{ margin: '10px 0 0 0', color: '#0f172a', fontSize: '1.65rem', fontWeight: 900, fontFamily: 'var(--font-display)' }}>
      {formatNumber(count)}
    </div>
    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Fasilitas Terdata</span>
  </div>
);

export default Dashboard;
// src/components/RegionalConcentration.jsx
import React from 'react';
import { formatNumber, formatCompact } from '../services/dataService';

const RegionalConcentration = ({
  regionalData,
  selectedWilayah = 'Semua',
  onSelectWilayah
}) => {
  if (!regionalData || !regionalData.regions) return null;

  return (
    <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <h4 style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Konsentrasi Rumah Ibadah
          </h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
            Sebaran per 5 Kelompok Wilayah Kepulauan (Tahun {regionalData.year})
          </p>
        </div>

        {selectedWilayah !== 'Semua' && (
          <button
            onClick={() => onSelectWilayah('Semua')}
            type="button"
            style={{
              fontSize: '0.75rem',
              color: 'var(--color-primary-700)',
              background: 'var(--color-primary-50)',
              border: '1px solid var(--color-primary-100)',
              padding: '3px 8px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Reset Wilayah
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1, justifyContent: 'center' }}>
        {regionalData.regions.map((reg) => {
          const isSelected = selectedWilayah === reg.wilayah;

          return (
            <div
              key={reg.wilayah}
              onClick={() => onSelectWilayah(isSelected ? 'Semua' : reg.wilayah)}
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: isSelected ? 'var(--color-primary-50)' : '#ffffff',
                border: `1.5px solid ${isSelected ? 'var(--color-primary-500)' : '#f1f5f9'}`,
                cursor: 'pointer',
                transition: 'all 150ms ease'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: isSelected ? '#059669' : '#94a3b8'
                    }}
                  />
                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {reg.wilayah}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                    ({reg.provinceCount} Prov)
                  </span>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>
                    {formatNumber(reg.rumahIbadah)}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-primary-700)', marginLeft: '6px' }}>
                    {reg.percentage.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div
                style={{
                  width: '100%',
                  height: '8px',
                  background: '#e2e8f0',
                  borderRadius: '9999px',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    width: `${reg.percentage}%`,
                    height: '100%',
                    background: isSelected
                      ? 'linear-gradient(90deg, #059669, #10b981)'
                      : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                    borderRadius: '9999px',
                    transition: 'width 300ms ease'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                <span>Penduduk: {formatCompact(reg.pemeluk)}</span>
                <span>{isSelected ? 'Klik untuk batal filter' : 'Klik untuk sorot peta'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RegionalConcentration;

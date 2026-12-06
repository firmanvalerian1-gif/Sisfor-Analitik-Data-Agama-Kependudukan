// src/components/CsvExportButton.jsx
import React, { useState } from 'react';
import { IconDownload, IconCheck } from './Icons';
import { exportToCsv } from '../services/dataService';

const CsvExportButton = ({
  filename = 'data-rumah-ibadah',
  headers = [],
  rows = [],
  buttonText = 'Ekspor CSV',
  className = ''
}) => {
  const [downloaded, setDownloaded] = useState(false);

  const handleExport = () => {
    if (!rows || rows.length === 0) return;
    exportToCsv(filename, headers, rows);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  return (
    <button
      onClick={handleExport}
      type="button"
      className={`btn-secondary ${className}`}
      style={{
        padding: '9px 18px',
        fontSize: '0.85rem',
        borderRadius: '8px',
        border: '1.5px solid #cbd5e1',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        cursor: 'pointer',
        background: downloaded ? 'var(--color-primary-50)' : '#ffffff',
        color: downloaded ? 'var(--color-primary-800)' : 'var(--text-main)',
        borderColor: downloaded ? 'var(--color-primary-500)' : '#cbd5e1',
        transition: 'all 200ms ease'
      }}
      title="Unduh data tabel dalam format spreadsheet (.csv)"
      id="btn-ekspor-csv"
    >
      {downloaded ? <IconCheck size={16} /> : <IconDownload size={16} />}
      <span>{downloaded ? 'Berhasil Diunduh!' : buttonText}</span>
    </button>
  );
};

export default CsvExportButton;

// src/components/RumahIbadahChart.jsx
import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

const RumahIbadahChart = ({ data }) => {
  return (
    <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)', marginBottom: '24px' }}>
      <h3 style={{ marginBottom: '16px' }}>Visualisasi Jumlah Rumah Ibadah per Provinsi</h3>
      <div style={{ width: '100%', height: 400 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="provinsi" angle={-45} textAnchor="end" interval={0} height={70} />
            <YAxis />
            <Tooltip formatter={(value) => value.toLocaleString()} />
            <Legend verticalAlign="top" height={36} />
            <Bar dataKey="totalIslam" name="Islam" fill="#2e7d32" />
            <Bar dataKey="totalKristen" name="Kristen" fill="#1565c0" />
            <Bar dataKey="totalKatolik" name="Katolik" fill="#0288d1" />
            <Bar dataKey="totalHindu" name="Hindu" fill="#ed6c02" />
            <Bar dataKey="totalBuddha" name="Buddha" fill="#9c27b0" />
            <Bar dataKey="totalKhonghucu" name="Khonghucu" fill="#d32f2f" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default RumahIbadahChart;
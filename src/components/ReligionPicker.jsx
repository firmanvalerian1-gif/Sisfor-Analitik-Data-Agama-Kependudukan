// src/components/ReligionPicker.jsx
import React from 'react';
import { RELIGIONS } from '../data/religionConfig';
import { getReligionIcon, IconCheck, IconLandmark } from './Icons';
import { getReligionImage } from '../utils/religionImages';

const ICON_BG_COLORS = {
  all: '#f1f5f9',
  islam: '#ecfdf5',
  kristen: '#eff6ff',
  katolik: '#f5f3ff',
  hindu: '#fff7ed',
  buddha: '#f0fdfa',
  konghucu: '#fef2f2'
};

const ICON_COLORS = {
  all: '#0f172a',
  islam: '#059669',
  kristen: '#2563eb',
  katolik: '#7c3aed',
  hindu: '#ea580c',
  buddha: '#0d9488',
  konghucu: '#dc2626'
};

const ReligionPicker = ({
  selectedAgama = 'islam',
  onSelect,
  showSubCount = false,
  includeAllOption = true
}) => {
  const items = includeAllOption
    ? [
      {
        id: 'all',
        name: 'Semua Agama',
        shortName: 'Nasional',
        slug: 'all',
        color: '#073b2a'
      },
      ...RELIGIONS
    ]
    : RELIGIONS;

  return (
    <div className="grid-religion-selectors">
      {items.map((rel, idx) => {
        const isSelected = selectedAgama === rel.id;
        const isTerbesar = rel.id === 'islam';
        const isAll = rel.id === 'all';
        const iconBg = ICON_BG_COLORS[rel.id] || '#f1f5f9';
        const iconColor = ICON_COLORS[rel.id] || '#059669';

        return (
          <div
            key={rel.id}
            onClick={() => onSelect(rel.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(rel.id);
              }
            }}
            className={`selector-card-kemenag ${isSelected ? 'active' : ''}`}
            role="button"
            tabIndex={0}
            style={{
              '--picker-idx': idx,
              '--rel-color': rel.color || iconColor,
              borderColor: isSelected ? rel.color || '#059669' : undefined
            }}
          >
            {isTerbesar && !isAll && (
              <span className="badge-terbesar-pill">
                Mayoritas
              </span>
            )}
            {isAll && (
              <span
                className="badge-terbesar-pill"
                style={{ background: '#0f172a' }}
              >
                Nasional
              </span>
            )}

            <div
              className="selector-icon-circle"
              style={{
                background: iconBg,
                color: iconColor,
                overflow: 'hidden',
                padding: 0,
                border: isSelected ? `2px solid ${rel.color || '#059669'}` : '1.5px solid rgba(0,0,0,0.08)'
              }}
            >
              {isAll ? (
                <IconLandmark size={22} color="#0f172a" />
              ) : getReligionImage(rel.id) ? (
                <img
                  src={getReligionImage(rel.id)}
                  alt={rel.name}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block'
                  }}
                />
              ) : (
                getReligionIcon(rel.id, { size: 24, color: iconColor })
              )}
            </div>

            <div className="selector-rel-name">{rel.name}</div>

            <button
              type="button"
              className={`btn-pill-status ${isSelected ? 'selected' : 'unselected'}`}
              style={{
                background: isSelected ? (rel.color || '#073b2a') : undefined
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(rel.id);
              }}
            >
              {isSelected && <IconCheck size={13} color="#ffffff" />}
              <span>{isSelected ? 'Terpilih' : 'Pilih'}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default ReligionPicker;

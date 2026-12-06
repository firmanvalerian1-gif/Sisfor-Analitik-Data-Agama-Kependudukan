const fs = require('fs');
const path = require('path');

const geoPath = path.join(__dirname, '../public/data/indonesia-province-simple.json');
const geo = JSON.parse(fs.readFileSync(geoPath, 'utf8'));

const minX = 95.195, maxX = 141.001, minY = -10.919, maxY = 5.877;
const W = 580, H = 250;

function project([lon, lat]) {
  const x = ((lon - minX) / (maxX - minX)) * (W - 30) + 15;
  const y = ((maxY - lat) / (maxY - minY)) * (H - 40) + 20;
  return x.toFixed(1) + ',' + y.toFixed(1);
}

function ringToPath(ring) {
  if (ring.length === 0) return '';
  return 'M ' + ring.map(project).join(' L ') + ' Z';
}

function geometryToPath(geom) {
  if (geom.type === 'Polygon') {
    return geom.coordinates.map(ringToPath).join(' ');
  } else if (geom.type === 'MultiPolygon') {
    return geom.coordinates.map(poly => poly.map(ringToPath).join(' ')).join(' ');
  }
  return '';
}

// Normalization mapping from GeoJSON Propinsi names to official standard names
const PROV_NAME_MAP = {
  'DI. ACEH': 'Aceh',
  'SUMATERA UTARA': 'Sumatera Utara',
  'SUMATERA BARAT': 'Sumatera Barat',
  'RIAU': 'Riau',
  'JAMBI': 'Jambi',
  'SUMATERA SELATAN': 'Sumatera Selatan',
  'BENGKULU': 'Bengkulu',
  'LAMPUNG': 'Lampung',
  'BANGKA BELITUNG': 'Kep. Bangka Belitung',
  'KEPULAUAN RIAU': 'Kepulauan Riau',
  'DKI JAKARTA': 'DKI Jakarta',
  'JAWA BARAT': 'Jawa Barat',
  'JAWA TENGAH': 'Jawa Tengah',
  'DAERAH ISTIMEWA YOGYAKARTA': 'DI Yogyakarta',
  'JAWA TIMUR': 'Jawa Timur',
  'PROBANTEN': 'Banten',
  'BALI': 'Bali',
  'NUSATENGGARA BARAT': 'Nusa Tenggara Barat',
  'NUSA TENGGARA TIMUR': 'Nusa Tenggara Timur',
  'KALIMANTAN BARAT': 'Kalimantan Barat',
  'KALIMANTAN TENGAH': 'Kalimantan Tengah',
  'KALIMANTAN SELATAN': 'Kalimantan Selatan',
  'KALIMANTAN TIMUR': 'Kalimantan Timur',
  'KALIMANTAN UTARA': 'Kalimantan Utara',
  'SULAWESI UTARA': 'Sulawesi Utara',
  'SULAWESI TENGAH': 'Sulawesi Tengah',
  'SULAWESI SELATAN': 'Sulawesi Selatan',
  'SULAWESI TENGGARA': 'Sulawesi Tenggara',
  'GORONTALO': 'Gorontalo',
  'SULAWESI BARAT': 'Sulawesi Barat',
  'MALUKU': 'Maluku',
  'MALUKU UTARA': 'Maluku Utara',
  'IRIAN JAYA BARAT': 'Papua Barat',
  'IRIAN JAYA TIMUR': 'Papua',
  'IRIAN JAYA TENGAH': 'Papua'
};

const provincePaths = geo.features.map(f => {
  const rawName = f.properties.Propinsi;
  const standardName = PROV_NAME_MAP[rawName] || rawName;
  return {
    id: f.properties.kode || f.properties.ID,
    rawName,
    name: standardName,
    path: geometryToPath(f.geometry)
  };
});

const outPath = path.join(__dirname, '../src/data/indonesiaSvgPaths.json');
fs.writeFileSync(outPath, JSON.stringify(provincePaths, null, 2));
console.log('Successfully generated indonesiaSvgPaths.json with ' + provincePaths.length + ' provinces!');


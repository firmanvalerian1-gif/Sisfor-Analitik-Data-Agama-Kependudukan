// src/utils/religionImages.js
import masjidImg from '../assets/images/masjid.jpg';
import gerejaImg from '../assets/images/gereja.jpg';
import gerejaKatolikImg from '../assets/images/gerejaKatolik.jpg';
import puraImg from '../assets/images/pura.jpg';
import viharaImg from '../assets/images/vihara.jpg';
import kelentengImg from '../assets/images/kelenteng.jpg';

export const RELIGION_IMAGES = {
  islam: masjidImg,
  kristen: gerejaImg,
  katolik: gerejaKatolikImg,
  hindu: puraImg,
  buddha: viharaImg,
  konghucu: kelentengImg
};

export const getReligionImage = (id) => {
  if (!id) return null;
  const key = id.toLowerCase();
  return RELIGION_IMAGES[key] || null;
};

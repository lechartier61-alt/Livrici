import { api } from './api.js';

const DB_NAME = 'livrici-media-db';
const DB_VERSION = 1;
const STORE_NAME = 'media';
const objectUrlCache = new Map();

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB indisponible sur ce navigateur.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Impossible d’ouvrir la base média.'));
  });
}


async function compressImage(file, maxDim = 1200, quality = 0.82) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { naturalWidth: w, naturalHeight: h } = img;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const cw = Math.round(w * scale);
      const ch = Math.round(h * scale);
      const canvas = document.createElement('canvas');
      canvas.width = cw; canvas.height = ch;
      canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
      canvas.toBlob((blob) => resolve(blob || file), 'image/webp', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

export async function saveMediaFile(file, { maxDim = 1200, quality = 0.82 } = {}) {
  if (!file) throw new Error('Aucun fichier sélectionné.');
  const isVideo = file.type.startsWith('video/');
  const processed = isVideo ? file : await compressImage(file, maxDim, quality);
  const ext = isVideo ? (file.name.match(/\.([^.]+)$/) || ['', 'mp4'])[1] : 'webp';
  const name = file.name.replace(/\.[^.]+$/, `.${ext}`) || 'media';
  const normalized = new File([processed], name, { type: processed.type || file.type });
  const formData = new FormData();
  formData.append('file', normalized);
  const uploaded = await api.uploadMedia(formData);
  return {
    id: '',
    url: uploaded.url,
    name,
    type: uploaded.type,
    size: uploaded.size,
    createdAt: new Date().toISOString(),
  };
}

export async function getMediaObjectUrl(id) {
  if (!id) return '';
  if (objectUrlCache.has(id)) return objectUrlCache.get(id);
  const db = await openDatabase();
  const item = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Média introuvable.'));
  });
  db.close();
  if (!item?.blob) return '';
  const url = URL.createObjectURL(item.blob);
  objectUrlCache.set(id, url);
  return url;
}

export function formatFileSize(size = 0) {
  const value = Number(size || 0);
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} Ko`;
  return `${(value / 1024 / 1024).toFixed(1)} Mo`;
}

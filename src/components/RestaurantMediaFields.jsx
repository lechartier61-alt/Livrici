import { useState } from 'react';
import { Field } from './Form.jsx';
import { formatFileSize, saveMediaFile } from '../services/mediaStore.js';
import { isVideoMedia, useMediaSource } from './RestaurantMedia.jsx';

function MediaCard({ value, base, title, help, imageOnly = false, busy, onUpload, onPatch, logo = false }) {
  const mediaId = value[`${base}MediaId`] || '';
  const url = value[`${base}Url`] || '';
  const type = value[`${base}MediaType`] || '';
  const src = useMediaSource(mediaId, url);
  const video = isVideoMedia(type);

  function updateUrl(nextUrl) {
    onPatch({
      [`${base}Url`]: nextUrl,
      [`${base}MediaId`]: '',
      [`${base}MediaType`]: '',
      [`${base}MediaName`]: '',
      [`${base}MediaSize`]: 0,
    });
  }

  function remove() {
    updateUrl('');
  }

  return (
    <div className="media-admin-card">
      <strong>{title}</strong>
      <p className="media-help">{help}</p>
      <div className={`media-preview ${logo ? 'media-preview--logo' : 'media-preview--cover'}`}>
        {src ? (
          video
            ? <video src={src} muted loop playsInline autoPlay />
            : <img loading="lazy" decoding="async" src={src} alt={`Aperçu ${title}`} />
        ) : <span>{logo ? 'Logo' : title}</span>}
      </div>
      <input
        type="file"
        accept={imageOnly ? 'image/*' : 'image/*,video/mp4,video/webm,video/quicktime'}
        onChange={(event) => onUpload(base, event.target.files?.[0], imageOnly, title)}
        disabled={busy === base}
      />
      <Field label="Ou coller une URL d’image">
        <input value={url} onChange={(event) => updateUrl(event.target.value)} placeholder="https://..." />
      </Field>
      {src && <button type="button" className="ghost danger" onClick={remove}>Supprimer ce média</button>}
    </div>
  );
}

export default function RestaurantMediaFields({ value, onPatch }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');

  async function upload(base, file, imageOnly, title) {
    if (!file) return;
    const allowed = imageOnly ? file.type.startsWith('image/') : (file.type.startsWith('image/') || file.type.startsWith('video/'));
    if (!allowed) {
      setMessage(imageOnly ? `${title} doit être une image.` : `${title} doit être une image ou une vidéo.`);
      return;
    }
    setBusy(base);
    setMessage('');
    try {
      const maxDim = base === 'logo' ? 800 : base.toLowerCase().includes('mobile') ? 1600 : 1920;
      const media = await saveMediaFile(file, { maxDim });
      onPatch({
        [`${base}MediaId`]: '',
        [`${base}MediaType`]: media.type,
        [`${base}MediaName`]: media.name,
        [`${base}MediaSize`]: media.size,
        [`${base}Url`]: media.url,
      });
      setMessage(`✓ ${title} ajouté : ${media.name} (${formatFileSize(media.size)})`);
    } catch (error) {
      setMessage(error.message || `Impossible d’ajouter ${title.toLowerCase()}.`);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="media-admin-box">
      <div>
        <h3>Médias responsive du restaurant</h3>
        <p>La version téléphone/tablette est facultative. Si elle est vide, Livrici utilise automatiquement la version PC.</p>
      </div>
      <div className="media-admin-grid media-admin-grid--variants">
        <MediaCard
          value={value} base="logo" title="Logo unique"
          help="Même logo sur PC, téléphone et tablette. Image carrée conseillée."
          imageOnly busy={busy} onUpload={upload} onPatch={onPatch} logo
        />
        <MediaCard
          value={value} base="homeCover" title="Accueil restaurant — PC"
          help="Image des cartes restaurant sur ordinateur. Format conseillé : 1200 × 700 px."
          imageOnly busy={busy} onUpload={upload} onPatch={onPatch}
        />
        <MediaCard
          value={value} base="homeCoverMobile" title="Accueil restaurant — téléphone/tablette"
          help="Image des cartes sur petits écrans. Format conseillé : 900 × 600 px."
          imageOnly busy={busy} onUpload={upload} onPatch={onPatch}
        />
        <MediaCard
          value={value} base="cover" title="Fiche restaurant — PC"
          help="Photo ou vidéo de la grande bannière. Format conseillé : 1600 × 700 px."
          busy={busy} onUpload={upload} onPatch={onPatch}
        />
        <MediaCard
          value={value} base="coverMobile" title="Fiche restaurant — téléphone/tablette"
          help="Photo ou vidéo verticale adaptée aux petits écrans. Format conseillé : 900 × 1200 px."
          busy={busy} onUpload={upload} onPatch={onPatch}
        />
      </div>
      {message && <p className="media-admin-message">{message}</p>}
    </div>
  );
}

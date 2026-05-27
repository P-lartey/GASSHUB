import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Cropper from 'react-easy-crop';

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

async function createImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener('load', () => resolve(img));
    img.addEventListener('error', (e) => reject(e));
    img.setAttribute('crossOrigin', 'anonymous');
    img.src = url;
  });
}

function getRadianAngle(degreeValue) {
  return (degreeValue * Math.PI) / 180;
}

// Returns { blob, fileName }
async function getCroppedBlob({ imageSrc, pixelCrop, rotation = 0, fileName = 'image.jpg' }) {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  const rotRad = getRadianAngle(rotation);
  const sin = Math.abs(Math.sin(rotRad));
  const cos = Math.abs(Math.cos(rotRad));
  const bBoxW = image.width * cos + image.height * sin;
  const bBoxH = image.width * sin + image.height * cos;

  const safeCanvas = document.createElement('canvas');
  safeCanvas.width = Math.ceil(bBoxW);
  safeCanvas.height = Math.ceil(bBoxH);
  const safeCtx = safeCanvas.getContext('2d');
  if (!safeCtx) throw new Error('Canvas not supported');

  safeCtx.translate(safeCanvas.width / 2, safeCanvas.height / 2);
  safeCtx.rotate(rotRad);
  safeCtx.translate(-image.width / 2, -image.height / 2);
  safeCtx.drawImage(image, 0, 0);

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;
  ctx.drawImage(
    safeCanvas,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height
  );

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Failed to export image');

  const base = fileName.replace(/\.[^/.]+$/, '');
  return { blob, fileName: `${base}.jpg` };
}

export default function ImageCropperModal({
  open,
  file,
  aspect = 4 / 3,
  title = 'Edit image',
  circularMask = false,
  onClose,
  onConfirm,
}) {
  const [imageUrl, setImageUrl] = useState('');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open || !file) return;
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setErr('');
    return () => URL.revokeObjectURL(url);
  }, [open, file]);

  const aspectLabel = useMemo(() => {
    const rounded = Math.round(aspect * 100) / 100;
    return Number.isFinite(rounded) ? String(rounded) : '—';
  }, [aspect]);

  const onCropComplete = useCallback((_, croppedAreaPixelsVal) => {
    setCroppedAreaPixels(croppedAreaPixelsVal);
  }, []);

  const handleConfirm = async () => {
    if (!file || !imageUrl || !croppedAreaPixels) return;
    setBusy(true);
    setErr('');
    try {
      const rotationSafe = clamp(Number(rotation) || 0, -180, 180);
      const { blob, fileName } = await getCroppedBlob({
        imageSrc: imageUrl,
        pixelCrop: croppedAreaPixels,
        rotation: rotationSafe,
        fileName: file.name || 'image.jpg',
      });
      onConfirm?.({ blob, fileName, rotation: rotationSafe, crop: croppedAreaPixels, aspect });
    } catch (e) {
      setErr(e?.message || 'Failed to export image');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="ceo-modal-overlay" onClick={onClose}>
      <div className="ceo-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="ceo-modal__head">
          <h3 className="ceo-modal__title">{title}</h3>
          <div className="ceo-modal__sub">
            {circularMask ? 'Circular profile — crop + rotate' : `Crop + rotate (aspect ${aspectLabel})`}
          </div>
        </div>

        {err && <div className="ceo-alert ceo-alert--error">{err}</div>}

        <div className="ceo-cropper">
          {imageUrl ? (
            <Cropper
              image={imageUrl}
              crop={crop}
              zoom={zoom}
              rotation={rotation}
              aspect={aspect}
              cropShape={circularMask ? 'round' : 'rect'}
              showGrid={!circularMask}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onRotationChange={setRotation}
              onCropComplete={onCropComplete}
            />
          ) : (
            <div className="ceo-muted" style={{ padding: 18 }}>
              Loading…
            </div>
          )}
        </div>

        <div className="ceo-cropper__controls">
          <label className="ceo-cropper__control">
            <span>Zoom</span>
            <input
              type="range"
              min="1"
              max="3"
              step="0.01"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </label>
          <label className="ceo-cropper__control">
            <span>Rotate</span>
            <input
              type="range"
              min="-180"
              max="180"
              step="1"
              value={rotation}
              onChange={(e) => setRotation(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="ceo-modal__actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={handleConfirm} disabled={busy || !croppedAreaPixels}>
            {busy ? 'Exporting…' : 'Use image'}
          </button>
        </div>
      </div>
    </div>
  );
}


import React, { useEffect, useState } from 'react';

export function StoredImage({ src, token, fallback, loading = fallback, className, alt }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    async function load() {
      const res = await fetch(src, { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal });
      if (!res.ok) throw new Error('画像を取得できませんでした。');
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }
    load().catch(() => { if (!controller.signal.aborted) setUrl(''); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, token]);
  if (url === null) return loading;
  return url ? <img className={className} src={url} alt={alt} onError={() => setUrl('')} /> : fallback;
}

export function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('画像を読み込めませんでした。'));
    reader.readAsDataURL(file);
  });
}

export function validImageFile(file) {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 2 * 1024 * 1024;
}

export function useImagePreview(file) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return file ? preview : null;
}

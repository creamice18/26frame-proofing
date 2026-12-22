import { CONFIG, isSupabaseConfigured } from "./config.js";
import { fitSize } from "./logic.js";
import { getSupabase } from "./supabase.js";

/**
 * Kecilkan gambar sesuai orientasi EXIF browser (createImageBitmap imageOrientation: from-image)
 * agar foto potret dari HP atau Sony A6000 tidak miring setelah dikecilkan.
 */
export async function resizeImageFile(file, maxDim, quality) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  const { width, height } = fitSize(bitmap.width, bitmap.height, maxDim);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal mengonversi gambar."))),
      "image/jpeg",
      quality
    );
  });
  return { blob, width, height };
}

function uniqueStorageName(originalName) {
  const safe = String(originalName || "foto.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
  const uid = crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Date.now();
  return `${uid}_${safe}`;
}

export async function uploadBatchPhotos({ galleryId, files, onProgress }) {
  const results = { succeeded: [], failed: [] };
  const sb = isSupabaseConfigured() ? await getSupabase() : null;

  for (const file of files) {
    try {
      const preview = await resizeImageFile(file, CONFIG.PREVIEW_MAX_PX, CONFIG.JPEG_QUALITY_PREVIEW);
      const thumb = await resizeImageFile(file, CONFIG.THUMB_MAX_PX, CONFIG.JPEG_QUALITY_THUMB);
      const uniqueName = uniqueStorageName(file.name);

      if (sb) {
        const previewPath = `${galleryId}/preview/${uniqueName}`;
        const thumbPath = `${galleryId}/thumb/${uniqueName}`;

        const up1 = await sb.storage.from(CONFIG.BUCKET_NAME).upload(previewPath, preview.blob, {
          contentType: "image/jpeg",
          upsert: false,
        });
        if (up1.error) throw up1.error;

        const up2 = await sb.storage.from(CONFIG.BUCKET_NAME).upload(thumbPath, thumb.blob, {
          contentType: "image/jpeg",
          upsert: false,
        });
        if (up2.error) throw up2.error;

        const { data: photoRow, error: dbErr } = await sb
          .from("photos")
          .insert({
            gallery_id: galleryId,
            original_name: file.name,
            preview_path: previewPath,
            thumb_path: thumbPath,
            width: preview.width,
            height: preview.height,
          })
          .select()
          .single();
        if (dbErr) throw dbErr;
        results.succeeded.push(photoRow);
      } else {
        // Mode Demo Lokal — simpan data URL thumbnail kecil agar hemat localStorage
        const dataUrl = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.readAsDataURL(thumb.blob);
        });
        results.succeeded.push({
          id: `ph-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          gallery_id: galleryId,
          original_name: file.name,
          preview_url: dataUrl,
          thumb_url: dataUrl,
          width: preview.width,
          height: preview.height,
        });
      }
      onProgress?.({ name: file.name, status: "ok" });
    } catch (err) {
      results.failed.push({ file, error: err.message || "Gagal unggah" });
      onProgress?.({ name: file.name, status: "error", error: err.message });
    }
  }
  return results;
}

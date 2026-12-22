// Edge Function: pintu masuk klien 26_frame
// Service role key hanya ada di environment Edge Function, tidak pernah di browser.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const SIGNED_TTL = 3600; // 1 jam

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { action, code, pin, photoIds = [] } = await req.json();
    if (!code || !pin) return json({ error: "Kode dan PIN wajib diisi" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: gal, error: gErr } = await supabase
      .from("galleries")
      .select("*")
      .eq("code", String(code).toUpperCase())
      .maybeSingle();

    if (gErr || !gal) return json({ error: "Galeri tidak ditemukan" }, 404);

    if (gal.locked_until && new Date(gal.locked_until).getTime() > Date.now()) {
      return json({ error: "Terlalu banyak percobaan salah. Coba lagi nanti." }, 429);
    }

    // Verifikasi hash PIN di Postgres
    const { data: pinOk } = await supabase.rpc("verify_gallery_pin", {
      p_gallery_id: gal.id,
      p_pin: String(pin),
    });

    if (!pinOk) {
      const nextAttempts = (gal.failed_attempts || 0) + 1;
      const patch: Record<string, unknown> = { failed_attempts: nextAttempts };
      if (nextAttempts >= MAX_ATTEMPTS) {
        patch.locked_until = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
      }
      await supabase.from("galleries").update(patch).eq("id", gal.id);
      return json({ error: "PIN salah" }, nextAttempts > MAX_ATTEMPTS ? 429 : 401);
    }

    if (gal.failed_attempts > 0 || gal.locked_until) {
      await supabase.from("galleries").update({ failed_attempts: 0, locked_until: null }).eq("id", gal.id);
    }

    if (action === "buka") {
      const { data: photos } = await supabase
        .from("photos")
        .select("id, original_name, thumb_path, preview_path, width, height")
        .eq("gallery_id", gal.id)
        .order("original_name");

      const { data: sels } = await supabase
        .from("selections")
        .select("photo_id")
        .eq("gallery_id", gal.id);

      const enriched = await Promise.all(
        (photos || []).map(async (p) => {
          const { data: t } = await supabase.storage.from("galeri-privat").createSignedUrl(p.thumb_path, SIGNED_TTL);
          return { ...p, thumb_url: t?.signedUrl || "" };
        })
      );

      return json({
        code: gal.code,
        title: gal.title,
        photoLimit: gal.photo_limit,
        locked: gal.locked,
        photos: enriched,
        selectedIds: (sels || []).map((s) => s.photo_id),
      });
    }

    if (action === "simpan" || action === "kunci") {
      const { error: sErr } = await supabase.rpc("simpan_pilihan", {
        p_gallery_id: gal.id,
        p_photo_ids: photoIds,
      });
      if (sErr) {
        if (sErr.code === "P0009") return json({ error: sErr.message }, 409);
        if (sErr.code === "P0001") return json({ error: sErr.message }, 400);
        return json({ error: sErr.message }, 400);
      }
      if (action === "kunci") {
        await supabase.from("galleries").update({ locked: true }).eq("id", gal.id);
      }
      return json({ ok: true, locked: action === "kunci" });
    }

    return json({ error: "Aksi tidak dikenali" }, 400);
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});

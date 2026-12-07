// api/telegram-webhook.ts
// PROMAX B2B TELEGRAM WEBHOOK: ENTRYPOINT ROUTER (MODULARIZED)

import { handleCallbackQuery } from "./_bot/callbacks";
import { handleMessage } from "./_bot/messages";
import { getSupabase } from "./_bot/config";

// Telegram javobni kutib ololmasa o'sha update'ni qayta yuboradi. Har bir takror AI uchun
// yana pul sarflamasligi uchun update_id bazaga bir marta yoziladi (PRIMARY KEY).
async function isTakrorUpdate(updateId: number): Promise<boolean> {
  try {
    const db = getSupabase();
    const { error } = await db
      .from("tranzaksiya_qoralama")
      .insert({ id: `upd_${updateId}`, malumot: { amal: "update_id" } });

    // 23505 = unique_violation. Boshqa xatoda xabar yo'qolmasligi uchun ishlashda davom etamiz.
    if (error) return error.code === "23505";

    const ikkiKunOldin = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    await db.from("tranzaksiya_qoralama").delete().like("id", "upd\\_%").lt("yaratildi", ikkiKunOldin);
  } catch (err: any) {
    console.error("[Takror update tekshiruvi xatosi]:", err?.message || err);
  }
  return false;
}

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    return res.status(200).send("Promax Bot Webhook Active on Vercel");
  }

  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  let update: any;
  try {
    update = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
  } catch {
    return res.status(400).send("Invalid JSON");
  }

  console.log("[Webhook Update Keldi]:", JSON.stringify(update));

  try {
    // 1. TUGMA BOSILGANDA (CALLBACK QUERY - TASDIQLASH / BEKOR QILISH / TANLASH)
    if (update.callback_query) {
      return await handleCallbackQuery(update.callback_query, res);
    }

    // 2. MATN, OVOZ YOKI KONTAKT XABARI KELGANDA
    if (update.message) {
      if (update.update_id && (await isTakrorUpdate(update.update_id))) {
        console.warn("[Takror update o'tkazib yuborildi]:", update.update_id);
        return res.status(200).send("OK");
      }
      return await handleMessage(update.message, res);
    }

    return res.status(200).send("OK");
  } catch (err: any) {
    console.error("[Webhook Router Xatolik]:", err);
    return res.status(200).send("OK");
  }
}

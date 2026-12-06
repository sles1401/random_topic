export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "GEMINI_API_KEY belum dikonfigurasi di Vercel Environment Variables."
    });
  }

  try {
    const body = req.body || {};

    if (body.mode === "notes") {
      const { topic = "", framework = "PREP", keyword = "" } = body;
      if (!topic) {
        return res.status(400).json({ error: "Topik tidak boleh kosong." });
      }

      const keywordHint = keyword ? `\n- Sisipkan kata kunci wajib: "${keyword}".` : "";
      const notesPrompt = `Berikan 3 poin singkat (outline cepat, masing-masing maksimal 12 kata) dalam bahasa Indonesia untuk menjawab topik public speaking ini:
Topik: "${topic}"
Pola bicara: ${framework}${keywordHint}

Aturan:
- Tulis langsung 3 baris poin dengan awalan "• ", tanpa paragraf pembuka atau penutup.`;

      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: notesPrompt }] }],
            generationConfig: { temperature: 0.8 }
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({
          error: data?.error?.message || "Gagal memanggil Gemini API."
        });
      }

      const notes = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      return res.status(200).json({ notes });
    }

    if (body.mode === "script") {
      const { topic = "", framework = "PREP", keyword = "", rule = "" } = body;
      if (!topic) {
        return res.status(400).json({ error: "Topik tidak boleh kosong." });
      }

      const keywordHint = keyword ? `\n- Wajib menyelipkan kata "${keyword}" secara natural.` : "";
      const ruleHint = rule ? `\n- Ikuti gaya/aturan ini: ${rule}` : "";

      const scriptPrompt = `Buatkan 1 contoh naskah bicara singkat (sekitar 90-120 kata, durasi baca ~45-60 detik) dalam bahasa Indonesia yang natural, santai tapi meyakinkan, untuk pemula yang sedang latihan public speaking.
Topik: "${topic}"
Pola bicara: ${framework}${keywordHint}${ruleHint}

Aturan:
- Tulis sebagai teks lisan yang enak langsung diucapkan (bukan bullet points), mulai dari kalimat pembuka yang menarik, isi utama, contoh singkat, dan kalimat penutup yang kuat.
- Jangan pakai judul atau catatan tambahan, langsung teks yang diucapkan saja.`;

      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: scriptPrompt }] }],
            generationConfig: { temperature: 0.85 }
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({
          error: data?.error?.message || "Gagal memanggil Gemini API."
        });
      }

      const script = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      return res.status(200).json({ script });
    }

    if (body.mode === "evaluate") {
      const {
        topic = "",
        framework = "PREP",
        keyword = "",
        rule = "",
        transcript = "",
        audioBase64 = "",
        audioMimeType = "audio/webm"
      } = body;

      if (!audioBase64 && !transcript.trim()) {
        return res.status(400).json({
          error: "Rekam suaramu atau tulis ringkasan jawabanmu terlebih dahulu."
        });
      }

      const extraChecks = [
        keyword ? `- Kata kunci wajib yang harus muncul: "${keyword}"` : "",
        rule ? `- Rule tantangan yang harus dipatuhi: "${rule}"` : ""
      ].filter(Boolean).join("\n");

      const evalPrompt = `Kamu adalah coach public speaking yang suportif dan konstruktif. Evaluasi penyampaian peserta berikut dalam bahasa Indonesia.
Topik: "${topic}"
Pola bicara yang disarankan: ${framework}
${extraChecks}
${transcript.trim() ? `\nRingkasan/transkrip dari peserta:\n"${transcript.trim()}"` : ""}

Kembalikan HANYA JSON dengan format persis seperti ini (tanpa markdown):
{
  "score": 8,
  "summary": "1 kalimat ringkasan penilaian umum",
  "strengths": ["kelebihan 1", "kelebihan 2"],
  "improvements": ["saran perbaikan 1", "saran perbaikan 2"]
}`;

      const parts = [{ text: evalPrompt }];
      if (audioBase64) {
        parts.push({
          inlineData: {
            mimeType: audioMimeType || "audio/webm",
            data: audioBase64
          }
        });
      }

      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.7,
              responseMimeType: "application/json"
            }
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({
          error: data?.error?.message || "Gagal memanggil Gemini API untuk evaluasi."
        });
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const evaluation = JSON.parse(rawText);
      return res.status(200).json({ evaluation });
    }

    const { category = "all", count = 8, exclude = [] } = body;
    const safeCount = Math.min(Math.max(parseInt(count, 10) || 8, 1), 15);
    const catLabel = category === "all"
      ? "campuran berbagai kategori menarik (Opini, Pengalaman Pribadi, Imajinasi, Teknologi, Dilema, Karier, Romance)"
      : `kategori "${category}"`;

    const excludeHint = Array.isArray(exclude) && exclude.length > 0
      ? `\nJangan ulangi topik-topik berikut:\n- ${exclude.slice(0, 25).join("\n- ")}`
      : "";

    const prompt = `Buatkan ${safeCount} topik latihan public speaking (impromptu speaking) dalam bahasa Indonesia untuk ${catLabel}.
Aturan:
- Setiap topik harus segar, menarik, singkat (1 kalimat atau pertanyaan), dan memancing opini atau cerita.
- Kembalikan HANYA JSON array berisi string, tanpa markdown atau penjelasan lain. Contoh: ["Topik 1", "Topik 2"]${excludeHint}`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: "application/json"
          }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Gagal memanggil Gemini API."
      });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const parsed = JSON.parse(rawText);
    const topics = Array.isArray(parsed)
      ? parsed.map((t) => String(t).trim()).filter(Boolean)
      : [];

    return res.status(200).json({ topics });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Terjadi kesalahan server." });
  }
}

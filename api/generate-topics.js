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
    const { category = "all", count = 8, exclude = [] } = req.body || {};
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
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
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

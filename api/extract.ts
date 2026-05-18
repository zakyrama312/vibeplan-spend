import { GoogleGenAI, Type } from "@google/genai";

export default async function handler(req: any, res: any) {
  // Set CORS headers jika diperlukan (opsional untuk Vercel ke Vercel)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'GEMINI_API_KEY tidak ditemukan di environment Vercel.' });
    }

    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'Teks harus diisi' });
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'vibeplan-vercel',
        }
      }
    });

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: text,
      config: {
        systemInstruction: `Analisis teks santai dan tidak terstruktur dari pengguna tentang rencana, perjalanan, atau aktivitas mereka, dan ekstrak menjadi format JSON terstruktur.
Analisis teks untuk:
1. Nama Aktivitas/Tugas (Apa yang ingin mereka lakukan).
2. Tanggal dan Waktu (Kapan itu akan terjadi). Jika tahun tidak ditentukan, asumsikan tahun berjalan (2026).
3. Anggaran/Perkiraan Biaya (Jumlah uang yang direncanakan). Jika tidak ada anggaran yang disebutkan, setel ke 0.
4. Lokasi (Tempat aktivitas dilakukan, spesifik jika disebutkan, misal 'Kuta', 'Bandara Soekarno Hatta'). Jika tidak ada, biarkan kosong.
5. Kategori (Klasifikasikan ke salah satu: 'Makanan', 'Transportasi', 'Penginapan', 'Tiket/Hiburan', 'Belanja', atau 'Lainnya').

Keluarkan JSON valid yang cocok dengan skema secara ketat. Pastikan angka anggaran diekstrak sebagai angka murni.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            activities: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  activity: { type: Type.STRING, description: "Nama Aktivitas/Tugas" },
                  date: { type: Type.STRING, description: "Tanggal dalam format YYYY-MM-DD" },
                  time: { type: Type.STRING, description: "Deskripsi waktu atau waktu spesifik" },
                  budget: { type: Type.NUMBER, description: "Jumlah uang yang direncanakan" },
                  location: { type: Type.STRING, description: "Lokasi tempat aktivitas (jika ada)" },
                  category: { type: Type.STRING, description: "Kategori pengeluaran (Makanan, Transportasi, Penginapan, Tiket/Hiburan, Belanja, Lainnya)" }
                },
                required: ["activity", "date", "budget", "category"]
              }
            }
          },
          required: ["activities"]
        }
      }
    });

    res.status(200).json(JSON.parse(response.text));
  } catch (error: any) {
    console.error('Extraction error:', error);
    res.status(500).json({ error: error.message });
  }
}

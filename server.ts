import express from 'express';
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

async function startServer() {
  const app = express();
  app.use(express.json());

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  app.post('/api/extract', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: 'GEMINI_API_KEY tidak ditemukan. Silakan tambahkan di Settings > Secrets.' });
      }

      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Teks harus diisi' });
      }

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

      res.json(JSON.parse(response.text));
    } catch (error: any) {
      console.error('Extraction error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Middleware for serving frontend
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    // Serve static files from dist
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    // Vite middleware in dev
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();

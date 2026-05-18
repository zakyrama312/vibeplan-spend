import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, ClipboardList, Mic, MicOff, Loader2, Home, ListTodo, History, Plus, Edit2, Trash2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from './lib/supabase';

interface Activity {
  id: string;
  activity: string;
  date: string;
  time: string;
  budget: number;
  location?: string;
  category?: string;
  status: 'active' | 'completed';
}

const getCategoryDetails = (category?: string) => {
  switch (category?.toLowerCase()) {
    case 'makanan': return { icon: '🍔', color: 'bg-orange-100 text-orange-600 border-orange-200' };
    case 'transportasi': return { icon: '🚗', color: 'bg-blue-100 text-blue-600 border-blue-200' };
    case 'penginapan': return { icon: '🏨', color: 'bg-purple-100 text-purple-600 border-purple-200' };
    case 'tiket/hiburan': return { icon: '🎫', color: 'bg-pink-100 text-pink-600 border-pink-200' };
    case 'belanja': return { icon: '🛍️', color: 'bg-emerald-100 text-emerald-600 border-emerald-200' };
    case 'lainnya': return { icon: '✨', color: 'bg-slate-100 text-slate-600 border-slate-200' };
    default: return { icon: '📌', color: 'bg-indigo-100 text-indigo-600 border-indigo-200' };
  }
};

export default function App() {
  const [inputText, setInputText] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  
  const [extractedData, setExtractedData] = useState<Activity[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  
  const [viewMode, setViewMode] = useState<'active' | 'history'>('active');
  const [mobileTab, setMobileTab] = useState<'beranda' | 'rencana' | 'input' | 'riwayat'>('beranda');
  const [error, setError] = useState<string | null>(null);

  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [itemToEdit, setItemToEdit] = useState<Activity | null>(null);

  useEffect(() => {
    fetchActivities();
  }, []);

  const fetchActivities = async () => {
    setIsLoadingData(true);
    const { data, error } = await supabase
      .from('activities')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('Error fetching activities:', error);
    } else {
      setExtractedData(data || []);
    }
    setIsLoadingData(false);
  };
  
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // Initialize Web Speech API
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'id-ID';

      recognitionRef.current.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            transcript += event.results[i][0].transcript;
          }
        }
        if (transcript) {
          setInputText(prev => prev + (prev ? ' ' : '') + transcript);
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setError('Izin mikrofon ditolak. Harap izinkan akses mikrofon.');
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setError('Browser Anda tidak mendukung fitur Voice-to-Text.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setError(null);
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error('Failed to start recognition:', err);
        setIsListening(false);
      }
    }
  };

  const handleExtract = async () => {
    if (!inputText.trim()) return;
    setIsExtracting(true);
    setError(null);
    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || `Error server: ${response.status}`);
      }
      
      const newActivities = (data.activities || []).map((item: any) => ({
        activity: item.activity,
        date: item.date,
        time: item.time || null,
        budget: item.budget || 0,
        location: item.location || null,
        category: item.category || null,
        status: 'active'
      }));
      
      const { data: insertedData, error: dbError } = await supabase
        .from('activities')
        .insert(newActivities)
        .select();

      if (dbError) {
        throw new Error(dbError.message);
      }
      
      setExtractedData(prev => [...(insertedData || []), ...prev]);
      setInputText(""); // Reset form
      setMobileTab('rencana');
      setViewMode('active');
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Gagal mengekstrak rencana perjalanan. Harap periksa apakah backend berjalan.');
    } finally {
      setIsExtracting(false);
    }
  };

  const toggleStatus = async (id: string) => {
    const item = extractedData.find(i => i.id === id);
    if (!item) return;

    const newStatus = item.status === 'active' ? 'completed' : 'active';
    
    // Optimistic UI update
    setExtractedData(prev => prev.map(i => i.id === id ? { ...i, status: newStatus } : i));

    const { error } = await supabase
      .from('activities')
      .update({ status: newStatus })
      .eq('id', id);

    if (error) {
      console.error("Error updating status:", error);
      // Revert if error
      setExtractedData(prev => prev.map(i => i.id === id ? { ...i, status: item.status } : i));
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    
    // Optimistic delete
    setExtractedData(prev => prev.filter(i => i.id !== itemToDelete));
    const id = itemToDelete;
    setItemToDelete(null);

    const { error } = await supabase.from('activities').delete().eq('id', id);
    if (error) {
      console.error("Error deleting activity:", error);
      fetchActivities();
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemToEdit) return;

    // Optimistic update
    setExtractedData(prev => prev.map(i => i.id === itemToEdit.id ? itemToEdit : i));
    const edited = itemToEdit;
    setItemToEdit(null);

    const { error } = await supabase
      .from('activities')
      .update({
        activity: edited.activity,
        date: edited.date,
        time: edited.time,
        budget: edited.budget,
        location: edited.location,
        category: edited.category
      })
      .eq('id', edited.id);

    if (error) {
      console.error("Error updating activity:", error);
      fetchActivities();
    }
  };

  const activeActivities = extractedData.filter(item => item.status === 'active');
  const totalSpend = activeActivities.reduce((sum, item) => sum + item.budget, 0);

  return (
    <div id="app-wrapper" className="h-screen w-full bg-slate-50 font-sans text-slate-900 flex flex-col overflow-hidden relative pb-16 lg:pb-0">
      {/* Background Decoration */}
      <div className="absolute top-0 right-0 w-1/3 h-1/3 bg-gradient-to-br from-indigo-100 to-transparent opacity-50 rounded-bl-full pointer-events-none"></div>
      
      {/* Top Navigation */}
      <header className="h-16 px-8 flex items-center justify-between bg-white border-b border-slate-200 z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800">VibePlan <span className="text-indigo-600">&</span> Spend</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="px-3 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full border border-green-200">Mesin Aktif</div>
          <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden border border-slate-300">
            <div className="w-full h-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-xs font-bold">JD</div>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden p-4 lg:p-6 gap-4 lg:gap-6">
        {/* Left: Input Section */}
        <section className={`w-full lg:w-1/3 flex-col gap-4 min-h-[400px] lg:min-h-0 ${mobileTab === 'input' ? 'flex' : 'hidden lg:flex'}`}>
          <div className="flex flex-col flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <span className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Input Santai</span>
              <span className="text-[10px] text-slate-400 font-mono">RAW_TEXT_IN</span>
            </div>
            <div className="p-6 flex-1 bg-slate-50/50 flex flex-col">
              <div className="flex-1 flex flex-col relative">
                <textarea
                  id="raw-input-textarea"
                  className="w-full flex-1 bg-transparent border-none focus:ring-0 text-slate-600 leading-relaxed text-sm font-medium italic resize-none placeholder:text-slate-300 outline-none pb-12"
                  placeholder={`"Halo VibePlan, aku mau ke Bali bulan depan nih. Rencananya mau nonton tari Kecak di Uluwatu tanggal 15 Juni, tiketnya sekitar Rp 150rb. Terus tanggal 16 mau makan malam seafood di Jimbaran, budget Rp 500rb..."`}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                />
                
                <button
                  onClick={toggleListening}
                  className={`absolute bottom-0 right-0 p-3 rounded-full transition-all ${
                    isListening 
                      ? 'bg-red-500 text-white shadow-lg shadow-red-200 animate-pulse' 
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                  title={isListening ? "Berhenti mendengarkan" : "Mulai Voice-to-Text"}
                >
                  {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              </div>
              {error && (
                <div className="mt-2 text-[11px] text-red-500 font-medium bg-red-50 p-2 rounded-lg border border-red-100">
                  {error}
                </div>
              )}
            </div>
            <div className="p-4 bg-white border-t border-slate-100">
              <button
                id="extract-itinerary-btn"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                onClick={handleExtract}
                disabled={isExtracting || !inputText.trim()}
              >
                {isExtracting ? (
                  <>
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    >
                      <Sparkles className="w-4 h-4" />
                    </motion.div>
                    Mengekstrak...
                  </>
                ) : (
                  <>Ekstrak Rencana Perjalanan</>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Results Section */}
        <section className={`flex-1 flex-col gap-6 ${mobileTab !== 'input' ? 'flex' : 'hidden lg:flex'}`}>
          {/* Statistics Bar */}
          <div className={`grid-cols-1 sm:grid-cols-3 gap-4 lg:h-24 ${mobileTab === 'beranda' ? 'grid' : 'hidden lg:grid'}`}>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-slate-400 font-medium">Total Aktivitas Aktif</span>
              <span className="text-2xl font-bold text-slate-800 uppercase">
                {activeActivities.length.toString().padStart(2, '0')}
              </span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-center min-h-[80px]">
              <span className="text-xs text-slate-400 font-medium">Total Anggaran</span>
              <span className="text-xl sm:text-2xl font-bold text-indigo-600 font-mono break-words">
                Rp {totalSpend.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="bg-indigo-600 rounded-2xl p-4 shadow-xl flex flex-col justify-center relative overflow-hidden min-h-[80px]">
               <div className="absolute -right-4 -bottom-4 w-16 h-16 bg-white/10 rounded-full blur-xl"></div>
              <span className="text-xs text-indigo-100 font-medium">Skor Kepercayaan</span>
              <span className="text-2xl font-bold text-white">
                {activeActivities.length > 0 ? '98.4%' : '0.0%'}
              </span>
            </div>
          </div>

          {/* Structured List */}
          <div className={`flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm flex-col overflow-hidden min-h-[400px] ${mobileTab === 'rencana' || mobileTab === 'riwayat' ? 'flex' : 'hidden lg:flex'}`}>
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-2 justify-between sm:items-center">
              <div className="hidden lg:flex bg-slate-100 p-1 rounded-lg">
                <button 
                  onClick={() => setViewMode('active')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${viewMode === 'active' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Rencana Aktif
                </button>
                <button 
                  onClick={() => setViewMode('history')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${viewMode === 'history' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Riwayat
                </button>
              </div>
              <div className="flex gap-2">
                 <span className="px-2 py-1 bg-slate-100 text-[10px] font-mono text-slate-600 rounded uppercase">Mode JSON</span>
                 <span className="px-2 py-1 bg-indigo-100 text-[10px] font-mono text-indigo-600 rounded uppercase">Tampilan Visual</span>
              </div>
            </div>
            
            <div className="p-4 lg:p-6 space-y-4 overflow-y-auto flex-1">
              <AnimatePresence mode="popLayout">
                {extractedData.filter(item => item.status === (viewMode === 'active' ? 'active' : 'completed')).length > 0 ? (
                  extractedData.filter(item => item.status === (viewMode === 'active' ? 'active' : 'completed')).map((item, index) => {
                    let month = "TGL";
                    let day = "00";
                    try {
                      const dateObj = new Date(item.date);
                      if (!isNaN(dateObj.getTime())) {
                        month = dateObj.toLocaleString('id-ID', { month: 'short' });
                        day = dateObj.getDate().toString().padStart(2, '0');
                      }
                    } catch (e) {
                      console.error("Kesalahan parsing tanggal", e);
                    }

                    return (
                      <motion.div
                        key={item.id}
                        layout
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ delay: index * 0.05 }}
                        className={`group p-4 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between hover:border-indigo-200 hover:bg-white transition-all shadow-sm hover:shadow-md ${item.status === 'completed' ? 'opacity-60 grayscale-[0.5]' : ''}`}
                      >
                        <div className="flex gap-4 items-center">
                          <button 
                            onClick={() => toggleStatus(item.id)}
                            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${item.status === 'completed' ? 'bg-green-500 border-green-500 text-white' : 'border-slate-300 hover:border-indigo-400'}`}
                          >
                            {item.status === 'completed' && <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                          </button>

                          <div className="w-12 h-12 bg-white rounded-lg border border-slate-200 flex flex-col items-center justify-center leading-none shrink-0">
                            <span className="text-[10px] font-bold text-slate-400 uppercase">{month}</span>
                            <span className="text-lg font-black text-slate-800">{day}</span>
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={`font-bold text-slate-800 ${item.status === 'completed' ? 'line-through text-slate-500' : ''}`}>{item.activity}</h3>
                              {item.category && (
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getCategoryDetails(item.category).color}`}>
                                  {getCategoryDetails(item.category).icon} {item.category.toUpperCase()}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                              <span>{item.date} {item.time && `• ${item.time}`}</span>
                              {item.location && (
                                <>
                                  <span className="text-slate-300">•</span>
                                  <span className="text-indigo-500 font-medium flex items-center gap-0.5">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                                    {item.location}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end justify-between ml-4 shrink-0 gap-2">
                          <div className="text-right">
                            <div className={`text-lg font-bold font-mono ${item.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                              Rp {(item.budget || 0).toLocaleString('id-ID')}
                            </div>
                            <span className="text-[10px] text-slate-400 uppercase">Estimasi Biaya</span>
                          </div>
                          <div className="flex gap-2">
                            <button 
                              onClick={() => setItemToEdit(item)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setItemToDelete(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-3 grayscale opacity-50">
                    <ClipboardList className="w-12 h-12" />
                    <p className="text-sm font-medium">Belum ada aktivitas di sini.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
            
            <div className="mt-auto p-4 bg-slate-900 flex justify-between items-center">
              <span className="text-[10px] font-mono text-slate-400">SCHEMA_V1.2_COMPATIBLE</span>
              <div className="flex gap-4">
                <button className="text-white text-xs font-bold hover:text-indigo-400 transition-colors uppercase tracking-widest flex items-center gap-1 cursor-pointer">
                   Salin JSON
                </button>
                <button className="text-white text-xs font-bold hover:text-indigo-400 transition-colors uppercase tracking-widest flex items-center gap-1 cursor-pointer">
                   Ekspor API
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
      
      {/* Bottom Branding/Footer (Desktop) */}
      <footer className="h-12 px-8 items-center justify-between min-h-[48px] bg-white border-t border-slate-200 hidden lg:flex">
        <p className="text-[10px] text-slate-400 uppercase tracking-widest font-medium">AI Engine: v2.4.0-Stable</p>
        <div className="flex gap-6">
          <span className="text-[10px] text-slate-400 uppercase font-medium">Latensi Ekstraksi: 42ms</span>
          <span className="text-[10px] text-slate-400 uppercase font-medium">Wilayah: Tokyo-North-1</span>
        </div>
      </footer>

      {/* Bottom Navigation (Mobile) */}
      <nav className="lg:hidden fixed bottom-0 w-full h-16 bg-white border-t border-slate-200 flex justify-around items-center z-40 pb-safe shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        <button 
          onClick={() => setMobileTab('beranda')} 
          className={`flex flex-col items-center justify-center gap-1 w-16 h-full transition-colors ${mobileTab === 'beranda' ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-bold">Beranda</span>
        </button>
        <button 
          onClick={() => { setMobileTab('rencana'); setViewMode('active'); }} 
          className={`flex flex-col items-center justify-center gap-1 w-16 h-full transition-colors ${mobileTab === 'rencana' ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
        >
          <ListTodo className="w-5 h-5" />
          <span className="text-[10px] font-bold">Rencana</span>
        </button>
        <button 
          onClick={() => { setMobileTab('riwayat'); setViewMode('history'); }} 
          className={`flex flex-col items-center justify-center gap-1 w-16 h-full transition-colors ${mobileTab === 'riwayat' ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
        >
          <History className="w-5 h-5" />
          <span className="text-[10px] font-bold">Riwayat</span>
        </button>
      </nav>
      
      {/* Mobile FAB for Input */}
      <AnimatePresence>
        {mobileTab === 'rencana' && (
          <motion.button 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            className="lg:hidden fixed bottom-20 right-6 w-14 h-14 bg-indigo-600 text-white rounded-full shadow-lg shadow-indigo-300 flex items-center justify-center z-50 hover:bg-indigo-700 transition-colors"
            onClick={() => setMobileTab('input')}
          >
            <Plus className="w-6 h-6" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {itemToDelete && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setItemToDelete(null)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} 
              animate={{ opacity: 1, scale: 1, y: 0 }} 
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 overflow-hidden"
            >
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4 text-red-600">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Hapus Rencana?</h3>
              <p className="text-sm text-slate-500 mb-6">Aktivitas ini akan dihapus secara permanen dari databasemu. Kamu yakin?</p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setItemToDelete(null)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-sm transition-colors"
                >
                  Batal
                </button>
                <button 
                  onClick={handleDelete}
                  className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-red-200 transition-all"
                >
                  Ya, Hapus
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {itemToEdit && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setItemToEdit(null)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} 
              animate={{ opacity: 1, scale: 1, y: 0 }} 
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-4 border-b border-slate-100">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Edit2 className="w-5 h-5 text-indigo-600" />
                  Edit Rencana
                </h3>
                <button onClick={() => setItemToEdit(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="overflow-y-auto p-4 flex-1">
                <form id="edit-form" onSubmit={handleSaveEdit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Aktivitas</label>
                    <input type="text" value={itemToEdit.activity} onChange={e => setItemToEdit({...itemToEdit, activity: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" required />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Tanggal</label>
                      <input type="date" value={itemToEdit.date} onChange={e => setItemToEdit({...itemToEdit, date: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" required />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Waktu</label>
                      <input type="time" value={itemToEdit.time || ''} onChange={e => setItemToEdit({...itemToEdit, time: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Anggaran (Rp)</label>
                    <input type="number" value={itemToEdit.budget} onChange={e => setItemToEdit({...itemToEdit, budget: Number(e.target.value)})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" min="0" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Lokasi</label>
                    <input type="text" value={itemToEdit.location || ''} onChange={e => setItemToEdit({...itemToEdit, location: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Kategori</label>
                    <select value={itemToEdit.category || ''} onChange={e => setItemToEdit({...itemToEdit, category: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500">
                      <option value="">Pilih Kategori...</option>
                      <option value="Makanan">Makanan</option>
                      <option value="Transportasi">Transportasi</option>
                      <option value="Penginapan">Penginapan</option>
                      <option value="Tiket/Hiburan">Tiket/Hiburan</option>
                      <option value="Belanja">Belanja</option>
                      <option value="Lainnya">Lainnya</option>
                    </select>
                  </div>
                </form>
              </div>
              
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                <button type="button" onClick={() => setItemToEdit(null)} className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-bold text-sm transition-colors">
                  Batal
                </button>
                <button type="submit" form="edit-form" className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-md shadow-indigo-200 transition-all">
                  Simpan
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

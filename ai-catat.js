// Catat pengeluaran dengan bahasa sehari-hari (AI Gemini via Supabase Edge Function + fallback parser lokal)
(() => {
  const AI_URL = 'https://bbaaaiuwhlzufiydwdfz.supabase.co/functions/v1/ai-catat';
  const ANON_KEY = 'sb_publishable_cOk3dSZOrU-GCm03rGbqzw_jEP8uPBj';
  let draftEntries = [];
  let sumberMode = '';
  let lastInputText = '';

  function aktifItems() {
    return (state.items || []).filter(i => i.active !== false);
  }

  function todayStr() {
    const t = new Date();
    let d = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    if (typeof state !== 'undefined' && state.activeMonth && !d.startsWith(state.activeMonth)) {
      d = state.activeMonth + '-01';
    }
    return d;
  }

  function parseNominal(seg) {
    const m = seg.match(/(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)\b|(\d{1,3}(?:[.\s]\d{3})+|\d{4,})/i);
    if (!m) return 0;
    if (m[1] && m[2]) {
      const n = parseFloat(m[1].replace(',', '.'));
      const unit = m[2].toLowerCase();
      if (unit === 'jt' || unit === 'juta') return Math.round(n * 1000000);
      return Math.round(n * 1000);
    }
    return Number((m[3] || '').replace(/\D/g, '')) || 0;
  }

  function cocokkanPos(seg, items) {
    const q = seg.toLowerCase();
    let best = items[0]?.id || '';
    let bestScore = 0;

    const sinonim = {
      bensin: ['pertalite', 'pertamax', 'bbm', 'motor', 'transport', 'parkir', 'ojek', 'gojek', 'grab'],
      listrik: ['pln', 'token', 'kwh'],
      air: ['pdam', 'galon', 'aqua'],
      gas: ['lpg', 'elpiji'],
      dapur: ['sayur', 'sembako', 'beras', 'minyak', 'telur', 'belanja', 'warung', 'indomaret', 'alfamart', 'makan'],
      internet: ['wifi', 'indihome', 'kuota', 'pulsa', 'paket data'],
      laundry: ['cuci', 'setrika'],
      kontrakan: ['sewa', 'rumah'],
      orang: ['ortu', 'ibu', 'ayah', 'bapak', 'mertua'],
    };

    for (const it of items) {
      const nama = it.name.toLowerCase();
      const kat = (it.category || '').toLowerCase();
      let score = 0;
      if (q.includes(nama)) score += 10;
      for (const word of nama.split(/\s+/)) {
        if (word.length >= 3 && q.includes(word)) score += 4;
      }
      for (const word of kat.split(/\s+/)) {
        if (word.length >= 4 && q.includes(word)) score += 2;
      }
      for (const [k, list] of Object.entries(sinonim)) {
        if ((nama.includes(k) || kat.includes(k)) && list.some(s => q.includes(s))) {
          score += 5;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = it.id;
      }
    }
    return best;
  }

  function parseLokal(text) {
    const items = aktifItems();
    if (!items.length) return [];
    const segs = text
      .split(/\s*(?:,|;|\n|\+|\bdan\b|\blalu\b|\bsama\b)\s*/i)
      .map(s => s.trim())
      .filter(Boolean);

    const hasil = [];
    const tgl = todayStr();
    for (const seg of segs) {
      const amount = parseNominal(seg);
      if (!amount) continue;
      const itemId = cocokkanPos(seg, items);
      const note = seg
        .replace(/(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)\b/gi, '')
        .replace(/\b\d{1,3}(?:[.\s]\d{3})+\b|\b\d{4,}\b/g, '')
        .replace(/\brp\.?\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      hasil.push({
        itemId,
        amount,
        note: note ? note.charAt(0).toUpperCase() + note.slice(1) : (items.find(i => i.id === itemId)?.name || 'Pengeluaran'),
        date: tgl,
      });
    }
    return hasil;
  }

  async function prosesDenganAI(text) {
    const items = aktifItems();
    let sesi = null;
    try { sesi = JSON.parse(localStorage.getItem('sb_sesi')); } catch {}

    if (sesi?.at && navigator.onLine) {
      try {
        const res = await fetch(AI_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: ANON_KEY,
            Authorization: 'Bearer ' + sesi.at,
          },
          body: JSON.stringify({
            text,
            today: todayStr(),
            items: items.map(i => ({ id: i.id, name: i.name, category: i.category })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.entries) && data.entries.length) {
            const validIds = new Set(items.map(i => i.id));
            return {
              mode: 'AI Gemini',
              entries: data.entries
                .map(e => ({
                  itemId: validIds.has(e.itemId) ? e.itemId : (items[0]?.id || ''),
                  amount: Math.max(0, Math.round(Number(e.amount) || 0)),
                  note: String(e.note || '').trim(),
                  date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayStr(),
                }))
                .filter(e => e.amount > 0),
            };
          }
        }
      } catch {
        // fallback ke parser lokal
      }
    }

    return {
      mode: 'Pintar Lokal',
      entries: parseLokal(text),
    };
  }

  function renderDraftList(container) {
    if (!draftEntries.length) {
      container.innerHTML = '';
      return;
    }
    const items = aktifItems();
    container.innerHTML = `
      <div class="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-700 dark:text-slate-200">Pratinjau (${draftEntries.length} transaksi)</span>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">${sumberMode}</span>
        </div>
        <div class="space-y-2">
          ${draftEntries.map((entry, idx) => `
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-white/45 dark:bg-slate-800/45 border border-white/60 dark:border-white/10">
              <select data-ai-item="${idx}" class="sm:col-span-4 min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold">
                ${items.map(i => `<option value="${i.id}" ${i.id === entry.itemId ? 'selected' : ''}>${i.name}</option>`).join('')}
              </select>
              <input data-ai-amount="${idx}" type="number" min="0" step="1000" value="${entry.amount}" class="sm:col-span-3 min-h-[36px] px-2.5 rounded-lg border text-xs font-bold tabular-nums" />
              <input data-ai-note="${idx}" type="text" value="${entry.note.replace(/"/g, '&quot;')}" placeholder="Catatan" class="sm:col-span-4 min-h-[36px] px-2.5 rounded-lg border text-xs" />
              <button type="button" data-ai-del="${idx}" class="sm:col-span-1 min-h-[32px] rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-500/10" title="Hapus">✕</button>
            </div>
          `).join('')}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" id="btn-ai-batal" class="min-h-[38px] px-3.5 rounded-xl border border-slate-300/70 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300">Bersihkan</button>
          <button type="button" id="btn-ai-simpan" class="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm">Simpan Semua ke Catatan</button>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-ai-item]').forEach(el => {
      el.addEventListener('change', e => { draftEntries[Number(e.target.dataset.aiItem)].itemId = e.target.value; });
    });
    container.querySelectorAll('[data-ai-amount]').forEach(el => {
      el.addEventListener('input', e => { draftEntries[Number(e.target.dataset.aiAmount)].amount = Math.max(0, Number(e.target.value) || 0); });
    });
    container.querySelectorAll('[data-ai-note]').forEach(el => {
      el.addEventListener('input', e => { draftEntries[Number(e.target.dataset.aiNote)].note = e.target.value; });
    });
    container.querySelectorAll('[data-ai-del]').forEach(el => {
      el.addEventListener('click', e => {
        draftEntries.splice(Number(e.target.dataset.aiDel), 1);
        renderDraftList(container);
      });
    });

    document.getElementById('btn-ai-batal')?.addEventListener('click', () => {
      draftEntries = [];
      renderDraftList(container);
    });

    document.getElementById('btn-ai-simpan')?.addEventListener('click', () => {
      const valid = draftEntries.filter(e => e.itemId && e.amount > 0);
      if (!valid.length) return showToast('Tidak ada transaksi valid untuk disimpan', 'error');
      const bucket = getCurrentMonthBucket();
      const oleh = typeof siapaSaya === 'function' ? siapaSaya() : (localStorage.getItem('dompet_siapa') || '');
      const baseTs = Date.now();
      for (let i = valid.length - 1; i >= 0; i--) {
        const e = valid[i];
        bucket.logs.unshift({
          id: 'l_' + (baseTs + i),
          date: e.date || todayStr(),
          itemId: e.itemId,
          amount: e.amount,
          note: e.note,
          oleh,
        });
      }
      draftEntries = [];
      lastInputText = '';
      saveState();
      render();
      showToast(`${valid.length} catatan berhasil disimpan ✨`);
    });
  }

  function sisipkanKartuAI() {
    if (typeof state === 'undefined' || state.activeTab !== 'catatan') return;
    const root = document.getElementById('app-root');
    const wrapper = root?.firstElementChild;
    if (!wrapper || document.getElementById('ai-catat-card')) return;

    const card = document.createElement('div');
    card.id = 'ai-catat-card';
    card.className = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3';
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Catat Pakai Bahasa Sehari-hari ✨</h2>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Ketik bebas, misal: <i>"beli galon 20rb dan bensin 35rb"</i></p>
        </div>
      </div>
      <div class="flex flex-col sm:flex-row gap-2">
        <input id="ai-catat-input" type="text" value="${lastInputText.replace(/"/g, '&quot;')}" placeholder="Contoh: bayar listrik 250rb dan belanja sayur 45rb" class="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-emerald-500" />
        <button id="btn-ai-proses" type="button" class="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-bold shadow-sm shrink-0">Proses ✨</button>
      </div>
      <div id="ai-catat-preview"></div>
    `;

    wrapper.prepend(card);

    const input = document.getElementById('ai-catat-input');
    const btn = document.getElementById('btn-ai-proses');
    const preview = document.getElementById('ai-catat-preview');
    renderDraftList(preview);

    async function jalankan() {
      const text = input.value.trim();
      lastInputText = text;
      if (!text) return showToast('Tulis pengeluaran dulu ya', 'error');
      btn.disabled = true;
      const teksAsli = btn.textContent;
      btn.textContent = 'Memproses…';
      try {
        const res = await prosesDenganAI(text);
        if (!res.entries.length) {
          showToast('Nominal belum terbaca, coba tulis misal: kopi 20rb', 'error');
          return;
        }
        sumberMode = res.mode;
        draftEntries = res.entries;
        renderDraftList(preview);
      } finally {
        btn.disabled = false;
        btn.textContent = teksAsli;
      }
    }

    btn.addEventListener('click', jalankan);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        jalankan();
      }
    });
  }

  const renderSebelumAI = render;
  render = function () {
    renderSebelumAI();
    sisipkanKartuAI();
  };
})();

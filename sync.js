(() => {
  const URL_ = 'https://bbaaaiuwhlzufiydwdfz.supabase.co', KEY = 'sb_publishable_cOk3dSZOrU-GCm03rGbqzw_jEP8uPBj';
  const LOKAL = ['activeTab', 'activeMonth', 'filters', 'theme', 'darkMode'];
  const baca = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const tulis = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const data = () => JSON.parse(JSON.stringify(state, (k, v) => LOKAL.includes(k) ? undefined : v));
  const bawaan = () => JSON.parse(JSON.stringify(createDefaultState(), (k, v) => LOKAL.includes(k) ? undefined : v));
  const urut = v => Array.isArray(v) ? v.map(urut) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, urut(v[k])])) : v;
  const sama = (a, b) => JSON.stringify(urut(a)) === JSON.stringify(urut(b));
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  const berId = v => Array.isArray(v) && v.every(x => x && x.id !== undefined);
  // gabung tiga arah: dasar (sinkron terakhir), hp ini, server
  function gabung(d, l, r, k) {
    if (sama(l, d)) return r;
    if (sama(r, d) || sama(l, r)) return l;
    if (k === 'saldo' && d !== undefined) return l + r - (d || 0);
    if (berId(l) && berId(r)) {
      const peta = a => new Map((a || []).map(x => [x.id, x]));
      const D = peta(d), L = peta(l), R = peta(r);
      return [...new Set([...L.keys(), ...R.keys()])].map(id => gabung(D.get(id), L.get(id), R.get(id))).filter(x => x !== undefined);
    }
    if (obj(l) && obj(r)) {
      const hasil = {};
      for (const key of new Set([...Object.keys(l), ...Object.keys(r)])) {
        const v = gabung(d?.[key], l[key], r[key], key);
        if (v !== undefined) hasil[key] = v;
      }
      return hasil;
    }
    return l === undefined ? r : l;
  }
  let sesi = baca('sb_sesi'), sibuk = false;
  const tombol = document.createElement('button');
  tombol.type = 'button';
  tombol.style.cssText = 'position:fixed;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:40;padding:8px 14px;border-radius:99px;background:rgba(15,118,110,0.78);-webkit-backdrop-filter:blur(18px) saturate(180%);backdrop-filter:blur(18px) saturate(180%);border:1px solid rgba(255,255,255,0.38);box-shadow:inset 0 1px 0 rgba(255,255,255,0.45),0 8px 24px -6px rgba(15,118,110,0.45);color:#fff;font:700 12px system-ui';
  document.body.appendChild(tombol);
  const status = t => tombol.textContent = t;
  async function auth(jenis, isi) {
    const r = await fetch(`${URL_}/auth/v1/token?grant_type=${jenis}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(isi) });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error_description || j.msg || 'Gagal masuk'), { status: r.status });
    sesi = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
    tulis('sb_sesi', sesi);
  }
  async function api(query, opsi = {}) {
    const r = await fetch(`${URL_}/rest/v1/dompet${query}`, { ...opsi, cache: 'no-store', headers: { apikey: KEY, Authorization: 'Bearer ' + sesi.at, 'Content-Type': 'application/json', Prefer: 'return=representation' } });
    if (!r.ok) throw Object.assign(new Error('Server ' + r.status), { status: r.status });
    return r.json();
  }
  async function sinkron() {
    if (!sesi || sibuk) return;
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    sibuk = true;
    try {
      if (Date.now() > sesi.exp) await auth('refresh_token', { refresh_token: sesi.rt });
      const [baris] = await api('?select=data,updated_at');
      const dasar = baca('sb_dasar'), lokal = data();
      let hasil = lokal;
      if (baris && !dasar) {
        tulis('sb_cadangan_v3', lokal);
        hasil = gabung(bawaan(), baris.data, lokal); // yang sudah diubah menang atas bawaan
      } else if (baris) hasil = gabung(dasar, lokal, baris.data);
      if (!baris) await api('', { method: 'POST', body: JSON.stringify({ data: hasil }) });
      else if (!sama(hasil, baris.data)) {
        const ubah = await api('?updated_at=eq.' + encodeURIComponent(baris.updated_at), { method: 'PATCH', body: JSON.stringify({ data: hasil, updated_at: new Date().toISOString() }) });
        if (!ubah.length) return; // keduluan HP lain, coba lagi nanti
      }
      // gabungkan juga perubahan yang dibuat selama menunggu server
      const kini = data(), akhir = gabung(lokal, kini, hasil);
      tulis('sb_dasar', hasil);
      if (!sama(akhir, kini)) { Object.assign(state, akhir); saveState(); render(); }
      let h = 0;
      for (const c of JSON.stringify(urut(hasil))) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      status(sama(data(), hasil) ? `✓ ${h.toString(36).slice(-4).toUpperCase()} · ${new Date().toTimeString().slice(0, 5)}` : 'Mengirim…');
    } catch (e) {
      if (e.status === 400 || e.status === 401) { keluar(); alert('Sesi berakhir, silakan masuk lagi.'); }
      else status(navigator.onLine ? '⚠ Gagal sinkron' : 'Offline, belum sinkron');
    } finally { sibuk = false; }
  }
  function keluar() { sesi = null; localStorage.removeItem('sb_sesi'); status('Masuk'); formMasuk(); }
  function formMasuk() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:60;background:radial-gradient(circle at 20% 20%,rgba(16,185,129,0.55),rgba(15,118,110,0.88));-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);display:grid;place-items:center;padding:20px';
    const kotak = 'width:100%;padding:12px 14px;margin-top:10px;border-radius:14px;border:1px solid rgba(255,255,255,0.6);background:rgba(255,255,255,0.75);font-size:16px;outline:none;';
    d.innerHTML = `<div style="background:rgba(255,255,255,0.78);-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);border:1px solid rgba(255,255,255,0.8);box-shadow:inset 0 1px 0 rgba(255,255,255,0.9),0 24px 48px -12px rgba(0,0,0,0.28);color:#0f172a;border-radius:24px;padding:24px;width:100%;max-width:340px"><b style="font-size:17px">Masuk ke DompetQ</b>
      <input type="email" placeholder="Email" style="${kotak}"><input type="password" placeholder="Password" style="${kotak}">
      <button type="button" style="${kotak}background:rgba(15,118,110,0.92);color:#fff;font-weight:700;border-color:rgba(255,255,255,0.35);cursor:pointer">Masuk</button></div>`;
    const [email, pass] = d.querySelectorAll('input'), [ok] = d.querySelectorAll('button');
    ok.onclick = async () => {
      try { await auth('password', { email: email.value.trim(), password: pass.value }); d.remove(); status('Menyinkronkan…'); sinkron(); }
      catch (e) { alert('Gagal masuk: ' + e.message); }
    };
    document.body.appendChild(d);
  }
  // pulihkan sekali salinan yang dibuat sebelum penggabungan versi lama
  for (const kunci of ['sb_cadangan', 'sb_cadangan_v2']) {
    const lama = baca(kunci);
    if (!lama) continue;
    Object.assign(state, gabung(bawaan(), data(), lama));
    saveState();
    localStorage.removeItem(kunci);
  }
  const logout = document.createElement('button');
  logout.type = 'button';
  logout.textContent = 'Keluar';
  logout.style.cssText = 'position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:40;padding:8px 14px;border-radius:99px;background:rgba(71,85,105,0.72);-webkit-backdrop-filter:blur(18px) saturate(180%);backdrop-filter:blur(18px) saturate(180%);border:1px solid rgba(255,255,255,0.28);box-shadow:inset 0 1px 0 rgba(255,255,255,0.3),0 8px 24px -6px rgba(15,23,42,0.3);color:#fff;font:700 12px system-ui';
  logout.onclick = () => { if (sesi && confirm('Keluar dari akun?')) keluar(); };
  document.body.appendChild(logout);
  if (!sesi) formMasuk();
  tombol.onclick = () => sesi ? sinkron() : formMasuk();
  status(sesi ? 'Menyinkronkan…' : 'Masuk');
  sinkron();
  setInterval(sinkron, 5000);
  addEventListener('online', sinkron);
  document.addEventListener('visibilitychange', sinkron);
})();

// tanya pemilik HP saat aplikasi dibuka pertama kali
if (!localStorage.getItem('dompet_siapa')) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:70;background:radial-gradient(circle at 20% 20%,rgba(16,185,129,0.55),rgba(15,118,110,0.9));-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);display:grid;place-content:center;gap:14px;padding:24px;text-align:center;color:#fff;font:700 20px system-ui';
  d.innerHTML = '<div>Siapa yang memakai HP ini?</div>';
  for (const nama of ['Suami', 'Istri']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = nama;
    b.style.cssText = 'min-width:240px;padding:18px;border-radius:20px;background:rgba(255,255,255,0.84);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,0.9);box-shadow:inset 0 1px 0 #fff,0 14px 32px -8px rgba(0,0,0,0.22);color:#0f766e;font:800 18px system-ui;cursor:pointer';
    b.onclick = () => { localStorage.setItem('dompet_siapa', nama); d.remove(); if (typeof render === 'function') render(); };
    d.appendChild(b);
  }
  document.body.appendChild(d);
}

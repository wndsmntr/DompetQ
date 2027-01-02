// peringatan pos yang sudah terpakai 80% atau lebih
const renderAsli = render;
render = function () {
  renderAsli();
  if (state.activeTab === 'tabungan') return;
  const terpakai = {};
  for (const l of getCurrentMonthBucket().logs) terpakai[l.itemId] = (terpakai[l.itemId] || 0) + Number(l.amount || 0);
  const daftar = state.items
    .filter(i => i.active !== false && i.amount > 0 && (terpakai[i.id] || 0) >= i.amount * 0.8)
    .map(i => ({ i, t: terpakai[i.id] }));
  if (!daftar.length) return;
  const kotak = document.createElement('div');
  kotak.setAttribute('role', 'alert');
  kotak.style.cssText = 'background:rgba(254,243,199,0.68);-webkit-backdrop-filter:blur(18px) saturate(180%);backdrop-filter:blur(18px) saturate(180%);color:#78350f;border:1px solid rgba(245,158,11,0.45);box-shadow:inset 0 1px 0 rgba(255,255,255,0.75),0 10px 28px -10px rgba(245,158,11,0.22);border-radius:20px;padding:14px 16px;margin-bottom:14px;font-size:13px';
  const judul = document.createElement('b');
  judul.textContent = '⚠️ Perhatikan anggaran';
  kotak.appendChild(judul);
  for (const { i, t } of daftar) {
    const p = document.createElement('p');
    const sisa = i.amount - t;
    p.textContent = `${i.name}: ${Math.round(t / i.amount * 100)}% terpakai, ${sisa > 0 ? 'sisa ' + formatRp(sisa) : sisa === 0 ? 'anggaran habis' : 'lewat ' + formatRp(-sisa)}`;
    kotak.appendChild(p);
  }
  document.getElementById('app-root').prepend(kotak);
};

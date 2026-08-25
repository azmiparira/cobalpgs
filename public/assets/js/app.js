// app.js — landing page logic (v2)
(() => {
  // Ambil base URL dari window (bisa di-set di HTML)
  const GS_API_URL = window.GS_API_URL || 'https://script.google.com/macros/s/AKfycbxygw-5zIo5KTzkdMY1un2-YtUiEhxt5BR7uaIYt7TzZWVk4ym-G9Oc2_FvyA5D87J3/exec'; // GANTI DENGAN URL APPS SCRIPT

  const state = {
    config: null,
    qty: 1,
    selectedCourier: 'Direkomendasikan',
    selectedPaytype: null,
    selectedChannel: null,
    voucherApplied: false,
    selectedArea: null,
    pollTimer: null,
  };

  const DISCOUNT_TIERS = { 1: 0, 2: 0.10, 3: 0.12, 4: 0.14, 5: 0.15 };
  const MAX_QTY = 5;

  const rupiah = (n) => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function calcPricing(basePrice, qty) {
    const discountPercent = DISCOUNT_TIERS[qty] ?? 0;
    const pricePerPcs = Math.round(basePrice * (1 - discountPercent));
    return {
      qty, discountPercent,
      pricePerPcs,
      totalOriginal: basePrice * qty,
      totalDiscounted: pricePerPcs * qty,
    };
  }

  // ---------------------------------------------------------
  // Load config
  // ---------------------------------------------------------
  async function loadConfig() {
    const res = await fetch(`${GS_API_URL}?action=config`);
    const json = await res.json();
    state.config = json.data;

    $('#product-name').textContent = state.config.productName;
    $('#product-desc').textContent = state.config.productDescription;

    const waAdmin = state.config.waAdminNumber || state.config.waNumber || '';
    $('#ask-admin-link').href = `https://wa.me/${waAdmin}?text=${encodeURIComponent('Halo min, saya mau tanya-tanya dulu soal Janji Jus')}`;

    renderCourierOptions();
    renderPaytypeOptions();
    updatePricing();
  }

  function renderCourierOptions() {
    const order = [
      { key: 'Direkomendasikan', label: 'Direkomendasikan (JNT)', icon: 'recommended' },
      { key: 'JNT', label: 'JNT', icon: 'jnt' },
      { key: 'SiCepat', label: 'SiCepat', icon: 'sicepat' },
      { key: 'Sap', label: 'Sap', icon: 'sap' },
      { key: 'iDexpress', label: 'iDexpress', icon: 'idexpress' },
    ];
    const container = $('#courier-group');
    container.innerHTML = '';
    order.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill' + (c.key === 'Direkomendasikan' ? ' recommended' : '') + (c.key === state.selectedCourier ? ' selected' : '');
      btn.innerHTML = `<span class="icon-box"><img src="./assets/img/couriers/${c.icon}.png" alt="" onerror="this.parentElement.innerHTML='🚚';"></span>${c.label}`;
      btn.addEventListener('click', () => {
        state.selectedCourier = c.key;
        $$('#courier-group .pill').forEach((p) => p.classList.remove('selected'));
        btn.classList.add('selected');
      });
      container.appendChild(btn);
    });
  }

  const PAYTYPE_OPTIONS = [
    { key: 'COD', kodeChannel: null, label: 'COD', sub: 'Bayar ke kurir/outlet', icon: 'cod' },
    { key: 'QRIS', kodeChannel: 'QRIS_CUSTOM', label: 'QRIS', sub: 'Semua e-wallet', icon: 'qris' },
    { key: 'MANDIRI', kodeChannel: 'MANDIRI', label: 'Mandiri VA', sub: 'Virtual Account', icon: 'mandiri' },
    { key: 'BCA', kodeChannel: 'BCA', label: 'BCA VA', sub: 'Virtual Account', icon: 'bca' },
    { key: 'BNI', kodeChannel: 'BNI', label: 'BNI VA', sub: 'Virtual Account', icon: 'bni' },
    { key: 'BRI', kodeChannel: 'BRI', label: 'BRI VA', sub: 'Virtual Account', icon: 'bri' },
    { key: 'BSI', kodeChannel: 'BSI', label: 'BSI VA', sub: 'Virtual Account', icon: 'bsi' },
    { key: 'ALFAMART', kodeChannel: 'ALFAMART', label: 'Alfamart', sub: 'Bayar di gerai', icon: 'alfamart' },
    { key: 'INDOMARET', kodeChannel: 'INDOMARET', label: 'Indomaret', sub: 'Bayar di gerai', icon: 'indomaret' },
  ];

  function renderPaytypeOptions() {
    const container = $('#paytype-group');
    container.innerHTML = '';
    PAYTYPE_OPTIONS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.innerHTML = `<span class="icon-box"><img src="./assets/img/payment/${opt.icon}.png" alt="" onerror="this.parentElement.innerHTML='💳';"></span><span class="label-col">${opt.label}<span class="sub">${opt.sub}</span></span>`;
      btn.addEventListener('click', () => {
        state.selectedPaytype = opt.key;
        state.selectedChannel = opt.kodeChannel;
        $$('#paytype-group .option-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        $('#err-channel').classList.remove('show');
      });
      container.appendChild(btn);
    });
  }

  function resolveChannelForPaytype() {
    return state.selectedPaytype === 'COD' ? null : state.selectedChannel;
  }

  // ---------------------------------------------------------
  // Qty & pricing
  // ---------------------------------------------------------
  function updatePricing() {
    if (!state.config) return;
    const p = calcPricing(state.config.productPrice, state.qty);

    $('#qty-val').textContent = state.qty;
    $('#qty-plus').disabled = state.qty >= MAX_QTY;
    $('#qty-minus').disabled = state.qty <= 1;

    $('#price-final').textContent = rupiah(p.totalDiscounted);
    if (p.discountPercent > 0) {
      $('#price-strike').style.visibility = 'visible';
      $('#price-strike').textContent = rupiah(p.totalOriginal);
      $('#discount-chip').style.display = 'inline-block';
      $('#discount-chip').textContent = `Hemat ${Math.round(p.discountPercent * 100)}%`;
    } else {
      $('#price-strike').style.visibility = 'hidden';
      $('#discount-chip').style.display = 'none';
    }

    $('#sum-product-label').textContent = `${state.config.productName} × ${state.qty}`;
    $('#sum-subtotal').innerHTML = p.discountPercent > 0
      ? `<span class="strike">${rupiah(p.totalOriginal)}</span> ${rupiah(p.totalDiscounted)}`
      : rupiah(p.totalDiscounted);
    $('#sum-total').textContent = rupiah(p.totalDiscounted);

    $('#sticky-price').textContent = rupiah(p.totalDiscounted);
    $('#sticky-strike').style.display = p.discountPercent > 0 ? 'block' : 'none';
    $('#sticky-strike').textContent = rupiah(p.totalOriginal);
  }

  $('#qty-plus').addEventListener('click', () => { if (state.qty < MAX_QTY) { state.qty += 1; updatePricing(); } });
  $('#qty-minus').addEventListener('click', () => { if (state.qty > 1) { state.qty -= 1; updatePricing(); } });

  // ---------------------------------------------------------
  // Voucher
  // ---------------------------------------------------------
  $('#voucher-btn').addEventListener('click', () => {
    state.voucherApplied = !state.voucherApplied;
    const btn = $('#voucher-btn');
    const shippingEl = $('#sum-shipping');
    btn.classList.toggle('applied', state.voucherApplied);
    if (state.voucherApplied) {
      btn.textContent = '✅ Voucher Gratis Ongkir Terpakai';
      shippingEl.innerHTML = '<span class="strike">Rp15.000</span> GRATIS';
    } else {
      btn.textContent = '🎟️ Pakai Voucher Gratis Ongkir';
      shippingEl.textContent = 'Rp15.000';
    }
  });

  // ---------------------------------------------------------
  // Countdown
  // ---------------------------------------------------------
  function startCountdown() {
    let seconds = 10 * 60;
    const el = $('#countdown-timer');
    setInterval(() => {
      seconds -= 1;
      if (seconds < 0) seconds = 10 * 60;
      const m = String(Math.floor(seconds / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      el.textContent = `${m}:${s}`;
    }, 1000);
  }

  // ---------------------------------------------------------
  // Fake purchase notification
  // ---------------------------------------------------------
  const FAKE_FULL_NAMES = [
    'Ahmad Fauzi', 'Dewi Sartika', 'Budi Santoso', 'Rina Anggraini', 'Fajar Ramadhan',
    'Nurul Hikmah', 'Agus Salim', 'Siti Aisyah', 'Andi Pratama', 'Mega Lestari',
    'Rudi Hartono', 'Lisa Permata', 'Doni Saputra', 'Winda Sari', 'Hendra Wijaya',
    'Rizky Amelia', 'Gilang Nugroho', 'Diana Putri', 'Eko Prasetyo', 'Maya Sari'
  ];
  const FAKE_CITIES = ['Bandung', 'Jakarta', 'Surabaya', 'Semarang', 'Medan', 'Sukabumi', 'Bekasi', 'Depok', 'Malang', 'Makassar'];

  function maskWord(word) {
    if (word.length <= 3) return word[0] + '*'.repeat(word.length - 1);
    return word.slice(0, 2) + '*' + word.slice(-2);
  }
  function maskFullName(name) {
    return name.split(' ').map(maskWord).join(' ');
  }

  function showFakeNotif() {
    const name = FAKE_FULL_NAMES[Math.floor(Math.random() * FAKE_FULL_NAMES.length)];
    const city = FAKE_CITIES[Math.floor(Math.random() * FAKE_CITIES.length)];
    const minutes = Math.floor(Math.random() * 14) + 1;
    $('#fn-name').textContent = maskFullName(name);
    $('#fn-city').textContent = city;
    $('#fn-time').textContent = `${minutes} menit`;
    const el = $('#fake-notif');
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 4200);
  }

  function startFakeNotifLoop() {
    setTimeout(showFakeNotif, 3000);
    setInterval(showFakeNotif, 9000 + Math.random() * 5000);
  }

  // ---------------------------------------------------------
  // Sticky bar
  // ---------------------------------------------------------
  function initStickyBar() {
    const bar = $('#sticky-bar');
    window.addEventListener('scroll', () => {
      bar.classList.toggle('show', window.scrollY > 420);
    });
    $('#sticky-cta').addEventListener('click', () => {
      $('#submit-btn').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  // ---------------------------------------------------------
  // FAQ
  // ---------------------------------------------------------
  $$('#faq-card .faq-item').forEach((item) => {
    item.querySelector('.faq-q').addEventListener('click', () => item.classList.toggle('open'));
  });

  // ---------------------------------------------------------
  // Autocomplete alamat
  // ---------------------------------------------------------
  let acDebounce = null;
  const searchInput = $('#f-search-area');
  const acResults = $('#ac-results');

  searchInput.addEventListener('input', () => {
    clearTimeout(acDebounce);
    const keyword = searchInput.value.trim();
    state.selectedArea = null;
    $('#area-readout').style.display = 'none';
    if (keyword.length < 3) { acResults.classList.remove('show'); return; }
    acDebounce = setTimeout(() => fetchAreaSuggestions(keyword), 350);
  });

  async function fetchAreaSuggestions(keyword) {
    try {
      const res = await fetch(`${GS_API_URL}?action=address-search&keyword=${encodeURIComponent(keyword)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      renderAreaSuggestions(json.data || []);
    } catch (e) {
      acResults.innerHTML = `<div class="ac-item">Gagal mencari alamat: ${e.message || 'coba lagi'}</div>`;
      acResults.classList.add('show');
    }
  }

  function renderAreaSuggestions(items) {
    if (!items.length) {
      acResults.innerHTML = `<div class="ac-item">Tidak ditemukan, coba kata kunci lain.</div>`;
      acResults.classList.add('show');
      return;
    }
    acResults.innerHTML = '';
    items.slice(0, 15).forEach((item) => {
      const div = document.createElement('div');
      div.className = 'ac-item';
      div.innerHTML = `<div>${item.SUBDISTRICT_NAME || ''}, ${item.DISTRICT_NAME || ''}</div><div class="small">${item.CITY_NAME || ''}, ${item.PROVINCE_NAME || ''} — ${item.ZIP_CODE || ''}</div>`;
      div.addEventListener('click', () => selectArea(item));
      acResults.appendChild(div);
    });
    acResults.classList.add('show');
  }

  function selectArea(item) {
    state.selectedArea = item;
    searchInput.value = `${item.SUBDISTRICT_NAME || ''}, ${item.DISTRICT_NAME || ''}, ${item.CITY_NAME || ''}`;
    acResults.classList.remove('show');
    $('#area-readout').style.display = 'grid';
    $('#ro-province').textContent = item.PROVINCE_NAME || '-';
    $('#ro-city').textContent = item.CITY_NAME || '-';
    $('#ro-district').textContent = item.DISTRICT_NAME || '-';
    $('#ro-subdistrict').textContent = item.SUBDISTRICT_NAME || '-';
    $('#err-area').classList.remove('show');
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.autocomplete')) acResults.classList.remove('show');
  });

  // ---------------------------------------------------------
  // Validasi & submit
  // ---------------------------------------------------------
  function toggleError(sel, show) {
    const el = $(sel);
    if (show) el.classList.add('show'); else el.classList.remove('show');
    return show;
  }

  function validate() {
    const name = $('#f-name').value.trim();
    const phone = $('#f-phone').value.replace(/\D/g, '');
    const address = $('#f-address').value.trim();
    const channelReady = state.selectedPaytype && (state.selectedPaytype !== 'VA' || state.selectedChannel);

    const hasErr = [
      toggleError('#err-name', !name),
      toggleError('#err-phone', phone.length < 9 || phone.length > 15),
      toggleError('#err-area', !state.selectedArea),
      toggleError('#err-address', !address),
      toggleError('#err-channel', !channelReady),
    ].some(Boolean);

    return !hasErr;
  }

  $('#submit-btn').addEventListener('click', async () => {
    if (!validate()) {
      $('#form-msg').textContent = 'Cek lagi form-nya, ada yang belum lengkap.';
      $('#form-msg').classList.add('show');
      return;
    }
    $('#form-msg').classList.remove('show');
    $('#submit-btn').disabled = true;
    $('#submit-btn').textContent = 'Memproses…';

    const paymentType = state.selectedPaytype === 'COD' ? 'COD' : 'NONCOD';
    const paymentChannel = resolveChannelForPaytype();

    const payload = {
      customerName: $('#f-name').value.trim(),
      customerPhone: $('#f-phone').value.replace(/\D/g, ''),
      province: state.selectedArea.PROVINCE_NAME,
      city: state.selectedArea.CITY_NAME,
      district: state.selectedArea.DISTRICT_NAME,
      subdistrict: state.selectedArea.SUBDISTRICT_NAME,
      addressDetail: $('#f-address').value.trim(),
      destinationAddressId: state.selectedArea._id,
      qty: state.qty,
      courierChoice: state.selectedCourier,
      paymentType,
      paymentChannel,
    };

    try {
      const res = await fetch(`${GS_API_URL}?action=create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Checkout gagal');

      if (paymentType === 'COD') {
        window.location.href = `./tracking.html?order=${encodeURIComponent(json.orderId)}`;
        return;
      }

      // NONCOD: tampilkan QR/VA/Retail langsung di halaman ini
      renderPaymentScreen(json);
      $$('.screen').forEach((s) => s.classList.remove('active'));
      $('#screen-payment').classList.add('active');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      startPolling(json.orderId);
    } catch (err) {
      $('#form-msg').textContent = err.message || 'Terjadi kesalahan, coba lagi.';
      $('#form-msg').classList.add('show');
    } finally {
      $('#submit-btn').disabled = false;
      $('#submit-btn').textContent = 'Checkout Sekarang';
    }
  });

  // ---------------------------------------------------------
  // Payment screen
  // ---------------------------------------------------------
  function renderPaymentScreen(json) {
    const p = json.payment || {};
    $('#pay-order-id').textContent = json.orderId;
    $('#pay-total-val').textContent = rupiah(p.total_amount ?? json.totalPrice);

    $('#pay-qris').style.display = 'none';
    $('#pay-va').style.display = 'none';
    $('#pay-retail').style.display = 'none';
    $('#pay-steps').innerHTML = '';
    const extLink = $('#pay-external-link');
    if (p.checkout_url) { extLink.href = p.checkout_url; extLink.style.display = 'inline'; }
    else { extLink.style.display = 'none'; }

    if (p.qrUrl) {
      $('#pay-qris').style.display = 'block';
      $('#pay-qr-img').src = p.qrUrl;
      setSteps([
        'Screenshot atau scan langsung kode QR di atas',
        'Buka aplikasi dompet digital (Dana, Gopay, OVO, ShopeePay, dll)',
        'Pilih menu Scan QR, lalu scan kode QRIS di atas',
        'Pastikan nominal & data transaksi sudah sesuai',
        'Selesaikan pembayaran, halaman ini otomatis update',
      ]);
    } else if (p.va_number) {
      $('#pay-va').style.display = 'block';
      $('#pay-va-bank').textContent = p.bank_name || p.bank || 'Virtual Account';
      $('#pay-va-number').textContent = p.va_number;
      setSteps([
        'Buka aplikasi mobile banking sesuai bank di atas',
        'Pilih menu Transfer / Virtual Account',
        'Masukkan nomor Virtual Account di atas',
        'Masukkan nominal sesuai Total Bayar',
        'Konfirmasi dan selesaikan pembayaran',
      ]);
    } else if (p.payment_code) {
      $('#pay-retail').style.display = 'block';
      $('#pay-retail-name').textContent = p.retail_name || 'Retail';
      $('#pay-retail-code').textContent = p.payment_code;
      setSteps([
        `Datang ke gerai ${p.retail_name || 'retail'} terdekat`,
        'Sampaikan ke kasir ingin melakukan pembayaran',
        'Sebutkan kode pembayaran di atas',
        'Bayar sesuai nominal Total Bayar',
        'Simpan bukti pembayaran Anda',
      ]);
    }
  }

  function setSteps(items) {
    $('#pay-steps').innerHTML = items.map((s) => `<li>${s}</li>`).join('');
  }

  $('#pay-va-copy')?.addEventListener('click', () => copyText($('#pay-va-number').textContent));
  $('#pay-retail-copy')?.addEventListener('click', () => copyText($('#pay-retail-code').textContent));
  function copyText(text) { navigator.clipboard?.writeText(text).catch(() => {}); }

  function startPolling(orderId) {
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`${GS_API_URL}?action=check-status&orderId=${encodeURIComponent(orderId)}`);
        const json = await res.json();
        if (!json.success) return;
        if (json.paymentStatus === 'PAID' || json.paymentStatus === 'PAID_PENDING_SYNC') {
          clearInterval(state.pollTimer);
          window.location.href = `./tracking.html?order=${encodeURIComponent(orderId)}`;
        }
      } catch (e) { /* coba lagi */ }
    }, 4000);
  }

  // ---------------------------------------------------------
  // init
  // ---------------------------------------------------------
  loadConfig();
  startCountdown();
  startFakeNotifLoop();
  initStickyBar();
})();
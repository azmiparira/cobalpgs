// tracking.js — halaman lacak pesanan
(() => {
  const GS_API_URL = window.GS_API_URL || 'https://script.google.com/macros/s/.../exec';
  const $ = (s) => document.querySelector(s);
  const rupiah = (n) => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
  let cameFromOrderParam = false;

  function showOnly(id) {
    ['search-card', 'order-list-card', 'detail-card'].forEach((x) => {
      $(`#${x}`).style.display = x === id ? 'block' : 'none';
    });
  }

  const PAYMENT_LABELS = {
    COD: 'COD (Bayar di Tempat)',
    QRIS_CUSTOM: 'QRIS',
    MANDIRI: 'Mandiri VA',
    BCA: 'BCA VA',
    BNI: 'BNI VA',
    BRI: 'BRI VA',
    BSI: 'BSI VA',
    ALFAMART: 'Alfamart',
    INDOMARET: 'Indomaret',
  };

  function renderTimeline(shippingStatus) {
    const waitingBox = $('#waiting-payment-box');
    const timelineBox = $('#timeline-box');

    if (shippingStatus === 'MENUNGGU_PEMBAYARAN') {
      waitingBox.style.display = 'block';
      timelineBox.style.display = 'none';
      return;
    }
    waitingBox.style.display = 'none';
    timelineBox.style.display = 'block';

    const steps = ['DIKEMAS', 'DIKIRIM', 'DITERIMA'];
    const idx = steps.indexOf(shippingStatus);
    steps.forEach((s, i) => {
      const el = $(`#tl-step-${i + 1}`);
      el.classList.remove('done', 'current');
      if (i < idx) el.classList.add('done');
      else if (i === idx) el.classList.add('current', 'done');
    });
    const pct = idx <= 0 ? 0 : idx === 1 ? 50 : 100;
    $('#tl-progress').style.width = `${pct}%`;
  }

  function renderDetail(order) {
    showOnly('detail-card');
    $('#back-to-list').textContent = cameFromOrderParam ? '🛒 Belanja Lagi' : '← Kembali ke daftar';
    $('#d-order-id').textContent = order.orderId;
    $('#d-resi').textContent = order.cnoteNo || 'Menyiapkan resi…';
    $('#d-product').textContent = `${order.productName || 'Janji Jus'} × ${order.qty || 1}`;
    $('#d-total').textContent = rupiah(order.totalPrice);
    $('#d-payment').textContent = PAYMENT_LABELS[order.paymentChannel] || order.paymentType || '-';
    renderTimeline(order.shippingStatus || 'DIKEMAS');

    const waAdmin = window.__JJ_WA_ADMIN__ || '';
    const msg = `Halo, saya mau tanya soal pesanan saya.\nOrder ID: ${order.orderId}`;
    $('#d-wa-btn').href = waAdmin ? `https://wa.me/${waAdmin}?text=${encodeURIComponent(msg)}` : '#';
  }

  function renderOrderList(orders) {
    showOnly('order-list-card');
    const container = $('#order-list');
    container.innerHTML = '';
    const STATUS_LABELS = { MENUNGGU_PEMBAYARAN: 'MENUNGGU PEMBAYARAN', DIKEMAS: 'DIKEMAS', DIKIRIM: 'DIKIRIM', DITERIMA: 'DITERIMA' };
    orders.forEach((o) => {
      const div = document.createElement('div');
      div.className = 'order-list-item';
      const chipClass = o.shippingStatus === 'MENUNGGU_PEMBAYARAN' ? 'status-chip pending' : 'status-chip';
      div.innerHTML = `
        <div class="oid">${o.orderId}</div>
        <div class="meta">${o.productName || 'Janji Jus'} × ${o.qty} — ${rupiah(o.totalPrice)}</div>
        <div class="${chipClass}">${STATUS_LABELS[o.shippingStatus] || o.shippingStatus}</div>
      `;
      div.addEventListener('click', () => renderDetail(o));
      container.appendChild(div);
    });
  }

  async function loadWaAdmin() {
    try {
      const res = await fetch(`${GS_API_URL}?action=config`);
      const json = await res.json();
      window.__JJ_WA_ADMIN__ = json.data.waAdminNumber || json.data.waNumber || '';
    } catch (e) { /* diamkan */ }
  }

  async function searchByPhone(phone) {
    $('#search-msg').classList.remove('show');
    try {
      const res = await fetch(`${GS_API_URL}?action=track-order&phone=${encodeURIComponent(phone)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      if (!json.orders.length) {
        $('#search-msg').textContent = 'Tidak ada pesanan ditemukan untuk nomor ini.';
        $('#search-msg').classList.add('show');
        return;
      }
      if (json.orders.length === 1) {
        renderDetail(json.orders[0]);
      } else {
        renderOrderList(json.orders);
      }
    } catch (e) {
      $('#search-msg').textContent = e.message || 'Gagal mencari pesanan.';
      $('#search-msg').classList.add('show');
    }
  }

  async function loadByOrderId(orderId) {
    try {
      const res = await fetch(`${GS_API_URL}?action=check-status&orderId=${encodeURIComponent(orderId)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      renderDetail({
        orderId: json.orderId,
        productName: json.productName,
        qty: json.qty,
        totalPrice: json.totalPrice,
        paymentType: json.paymentType,
        shippingStatus: json.shippingStatus,
        cnoteNo: json.cnoteNo,
        paymentChannel: json.paymentChannel,
      });
    } catch (e) {
      showOnly('search-card');
      $('#search-msg').textContent = 'Order tidak ditemukan, coba cari lewat nomor HP.';
      $('#search-msg').classList.add('show');
    }
  }

  $('#search-btn').addEventListener('click', () => {
    const phone = $('#phone-input').value.replace(/\D/g, '');
    if (phone.length < 9) {
      $('#search-msg').textContent = 'Nomor HP tidak valid.';
      $('#search-msg').classList.add('show');
      return;
    }
    searchByPhone(phone);
  });
  $('#phone-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#search-btn').click(); });

  $('#back-to-search').addEventListener('click', () => showOnly('search-card'));
  $('#back-to-list').addEventListener('click', () => {
    if (cameFromOrderParam) {
      window.location.href = './index.html';
      return;
    }
    const phone = $('#phone-input').value.replace(/\D/g, '');
    if (phone) searchByPhone(phone); else showOnly('search-card');
  });

  loadWaAdmin();
  const params = new URLSearchParams(window.location.search);
  const orderIdParam = params.get('order');
  if (orderIdParam) {
    cameFromOrderParam = true;
    loadByOrderId(orderIdParam);
  } else {
    showOnly('search-card');
  }
})();
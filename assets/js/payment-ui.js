/**
 * ═══════════════════════════════════════════════════════════════════
 *  Dr.AIMSS — Razorpay UI-First Checkout Adapter (payment-ui.js)
 *
 *  Provides a realistic Razorpay-style checkout modal for UI-first
 *  development. Designed so live Razorpay Standard Checkout (`checkout.js`)
 *  + `/api/razorpay/create-order` + `/api/razorpay/verify` can replace
 *  `_runMockCheckout` without changing any calling page.
 * ═══════════════════════════════════════════════════════════════════
 */
(function () {
  'use strict';

  function injectStyles() {
    if (document.getElementById('drPayStyles')) return;
    const style = document.createElement('style');
    style.id = 'drPayStyles';
    style.textContent = `
      .rzp-overlay { position:fixed; inset:0; z-index:99999; background:rgba(29,23,21,0.68); backdrop-filter:blur(8px); display:flex; align-items:center; justify-content:center; padding:16px; animation:rzpFade .2s ease; }
      @keyframes rzpFade { from{opacity:0} to{opacity:1} }
      .rzp-modal { width:100%; max-width:440px; background:#FFFFFF; border:1.5px solid #C2185B; border-radius:20px; overflow:hidden; box-shadow:0 30px 90px rgba(29,23,21,0.35); color:#1D1715; font-family:'Manrope',sans-serif; }
      .rzp-head { background:linear-gradient(135deg,#C2185B,#9B1148); padding:20px 22px; border-bottom:2px solid #1E3A5F; display:flex; align-items:center; justify-content:space-between; gap:12px; }
      .rzp-brand { display:flex; align-items:center; gap:12px; }
      .rzp-logo { width:42px; height:42px; border-radius:12px; background:#1E3A5F; display:grid; place-items:center; font-family:'Outfit',sans-serif; font-weight:900; color:#FFFFFF; font-size:1rem; flex-shrink:0; }
      .rzp-title { font-family:'Outfit',sans-serif; font-weight:800; font-size:1rem; color:#FFFFFF; }
      .rzp-sub { font-size:.76rem; color:#FCE4EC; margin-top:2px; }
      .rzp-close { background:rgba(255,255,255,0.16); border:none; color:#FFFFFF; width:32px; height:32px; border-radius:10px; cursor:pointer; font-size:1rem; display:grid; place-items:center; }
      .rzp-close:hover { background:rgba(30,58,95,0.45); color:#FFFFFF; }
      .rzp-amount-bar { display:flex; align-items:center; justify-content:space-between; padding:14px 22px; background:#FAF8FA; border-bottom:1px solid #E4DCE4; }
      .rzp-amount { font-family:'Outfit',sans-serif; font-size:1.55rem; font-weight:900; color:#C2185B; }
      .rzp-mode-pill { font-size:.68rem; font-weight:800; padding:4px 10px; border-radius:999px; background:rgba(30,58,95,0.12); border:1px solid rgba(30,58,95,0.35); color:#162C49; letter-spacing:.03em; }
      .rzp-body { padding:18px 22px 22px; }
      .rzp-methods { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:16px; }
      .rzp-method-btn { padding:9px 6px; border-radius:11px; border:1.5px solid #E4DCE4; background:#FAF8FA; color:#5E524C; font:700 .74rem 'Manrope',sans-serif; cursor:pointer; transition:all .2s; text-align:center; }
      .rzp-method-btn.active { border-color:#C2185B; background:rgba(194,24,91,0.08); color:#C2185B; }
      .rzp-panel { background:#FAF8FA; border:1px solid #E4DCE4; border-radius:14px; padding:14px; margin-bottom:16px; }
      .rzp-label { display:block; font-size:.74rem; font-weight:700; color:#5E524C; margin-bottom:6px; }
      .rzp-input { width:100%; background:#FFFFFF; border:1px solid #D4C8D4; border-radius:10px; padding:10px 12px; color:#1D1715; font:600 .88rem 'Manrope',sans-serif; outline:none; }
      .rzp-input:focus { border-color:#C2185B; }
      .rzp-row-2 { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px; }
      .rzp-upi-chips { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
      .rzp-upi-chip { padding:5px 11px; border-radius:999px; border:1px solid #D4C8D4; background:#FFFFFF; color:#4A3F3A; font-size:.73rem; font-weight:700; cursor:pointer; }
      .rzp-upi-chip:hover { border-color:#1E3A5F; color:#C2185B; }
      .rzp-pay-btn { width:100%; padding:13px 16px; border:none; border-radius:12px; background:#C2185B; color:#FFFFFF; font:800 .95rem 'Outfit',sans-serif; cursor:pointer; transition:transform .15s, background .2s; box-shadow:0 8px 22px rgba(194,24,91,0.24); }
      .rzp-pay-btn:hover { transform:translateY(-1px); background:#9B1148; }
      .rzp-pay-btn:disabled { opacity:.6; cursor:not-allowed; transform:none; }
      .rzp-foot { margin-top:12px; display:flex; align-items:center; justify-content:space-between; font-size:.7rem; color:#6E615A; }
      .rzp-error { color:#B91C1C; font-size:.78rem; font-weight:700; margin-bottom:10px; min-height:18px; }
    `;
    document.head.appendChild(style);
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function openCheckout({ amountInr, title, description = '', prefill = {}, metadata = {}, onSuccess, onDismiss }) {
    injectStyles();

    const overlay = document.createElement('div');
    overlay.className = 'rzp-overlay';

    let selectedMethod = 'UPI';

    overlay.innerHTML = `
      <div class="rzp-modal" role="dialog" aria-modal="true" aria-label="Razorpay Checkout">
        <div class="rzp-head">
          <div class="rzp-brand">
            <div class="rzp-logo">DA</div>
            <div>
              <div class="rzp-title">${esc(title || 'Dr.AIMSS Academy')}</div>
              <div class="rzp-sub">${esc(description || 'Secured via Razorpay UI Flow')}</div>
            </div>
          </div>
          <button class="rzp-close" type="button" id="rzpCloseBtn" aria-label="Close">✕</button>
        </div>

        <div class="rzp-amount-bar">
          <div>
            <div style="font-size:.72rem;color:#94a3b8;font-weight:700;">PAYABLE AMOUNT</div>
            <div class="rzp-amount">₹${Number(amountInr || 0).toLocaleString('en-IN')}</div>
          </div>
          <span class="rzp-mode-pill">Razorpay UI Preview</span>
        </div>

        <div class="rzp-body">
          <div style="font-size:.76rem;color:#5E524C;margin-bottom:10px;">
            Paying as <strong style="color:#1D1715;">${esc(prefill.name || prefill.email || 'Academy Member')}</strong>
            ${prefill.email ? ` · ${esc(prefill.email)}` : ''}
          </div>

          <div class="rzp-methods">
            <button type="button" class="rzp-method-btn active" data-method="UPI">📱 UPI</button>
            <button type="button" class="rzp-method-btn" data-method="Card">💳 Card</button>
            <button type="button" class="rzp-method-btn" data-method="NetBanking">🏦 Bank</button>
            <button type="button" class="rzp-method-btn" data-method="Wallet">👛 Wallet</button>
          </div>

          <div class="rzp-panel" id="rzpMethodPanel"></div>
          <div class="rzp-error" id="rzpErr"></div>

          <button type="button" class="rzp-pay-btn" id="rzpPayNowBtn">
            Pay ₹${Number(amountInr || 0).toLocaleString('en-IN')} Now →
          </button>

          <div class="rzp-foot">
            <span>🔒 256-bit Encrypted UI Simulation</span>
            <span>Powered by Razorpay</span>
          </div>
        </div>
      </div>
    `;

    const panel = overlay.querySelector('#rzpMethodPanel');
    const errEl = overlay.querySelector('#rzpErr');
    const payBtn = overlay.querySelector('#rzpPayNowBtn');

    function renderMethodPanel() {
      errEl.textContent = '';
      if (selectedMethod === 'UPI') {
        panel.innerHTML = `
          <label class="rzp-label">UPI ID / VPA</label>
          <input class="rzp-input" id="rzpUpiInput" value="student@okicici" placeholder="yourname@upi" />
          <div class="rzp-upi-chips">
            <span class="rzp-upi-chip" data-vpa="student@okhdfcbank">GPay</span>
            <span class="rzp-upi-chip" data-vpa="student@ybl">PhonePe</span>
            <span class="rzp-upi-chip" data-vpa="student@paytm">Paytm</span>
          </div>
        `;
        panel.querySelectorAll('.rzp-upi-chip').forEach(ch => {
          ch.addEventListener('click', () => {
            panel.querySelector('#rzpUpiInput').value = ch.dataset.vpa;
          });
        });
      } else if (selectedMethod === 'Card') {
        panel.innerHTML = `
          <label class="rzp-label">Card Number (Test UI)</label>
          <input class="rzp-input" id="rzpCardNo" value="4111 1111 1111 4242" maxlength="19" />
          <div class="rzp-row-2">
            <div><label class="rzp-label">Expiry</label><input class="rzp-input" id="rzpCardExp" value="12/29" maxlength="5" /></div>
            <div><label class="rzp-label">CVV</label><input class="rzp-input" id="rzpCardCvv" value="123" maxlength="4" /></div>
          </div>
        `;
      } else if (selectedMethod === 'NetBanking') {
        panel.innerHTML = `
          <label class="rzp-label">Select Bank</label>
          <select class="rzp-input" id="rzpBankSel">
            <option value="SBI">State Bank of India</option>
            <option value="HDFC">HDFC Bank</option>
            <option value="ICICI">ICICI Bank</option>
            <option value="AXIS">Axis Bank</option>
            <option value="IOB">Indian Overseas Bank</option>
          </select>
        `;
      } else {
        panel.innerHTML = `
          <label class="rzp-label">Select Wallet</label>
          <select class="rzp-input" id="rzpWalletSel">
            <option value="PhonePe Wallet">PhonePe Wallet</option>
            <option value="Amazon Pay">Amazon Pay</option>
            <option value="Freecharge">Freecharge</option>
          </select>
        `;
      }
    }

    overlay.querySelectorAll('.rzp-method-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.querySelectorAll('.rzp-method-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedMethod = btn.dataset.method;
        renderMethodPanel();
      });
    });

    function close() {
      overlay.remove();
      if (typeof onDismiss === 'function') onDismiss();
    }

    overlay.querySelector('#rzpCloseBtn').addEventListener('click', close);
    overlay.addEventListener('click', e => {
      if (e.target === overlay) close();
    });

    payBtn.addEventListener('click', () => {
      errEl.textContent = '';
      if (selectedMethod === 'UPI') {
        const vpa = overlay.querySelector('#rzpUpiInput')?.value.trim() || '';
        if (!vpa.includes('@')) { errEl.textContent = 'Enter a valid UPI ID (e.g. name@upi).'; return; }
      } else if (selectedMethod === 'Card') {
        const num = (overlay.querySelector('#rzpCardNo')?.value || '').replace(/\s+/g, '');
        if (num.length < 12) { errEl.textContent = 'Enter a valid card number.'; return; }
      }

      payBtn.disabled = true;
      payBtn.textContent = '⏳ Authorizing with Razorpay…';

      setTimeout(() => {
        const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const result = {
          razorpay_order_id: 'order_rzp_' + suffix,
          razorpay_payment_id: 'pay_rzp_' + suffix,
          razorpay_signature: 'sig_mock_' + suffix,
          method: selectedMethod,
          amountInr: Number(amountInr || 0),
          paidAt: new Date().toISOString(),
          metadata,
          isMock: true
        };
        overlay.remove();
        if (typeof onSuccess === 'function') onSuccess(result);
      }, 950);
    });

    renderMethodPanel();
    document.body.appendChild(overlay);
  }

  window.DrPay = {
    openCheckout
  };
})();

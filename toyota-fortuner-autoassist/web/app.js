let activeRole = 'Technician';
let vehicles = [];
let faultCodes = [];
let workOrders = [];
let latestDiagnosis = null;

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

async function api(url, method = 'GET', body = null) {
  const opts = { method, headers: {} };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

function setRole(role) {
  activeRole = role;
  document.getElementById('role-badge').textContent = `Role: ${role}`;
  document.querySelectorAll('[data-role]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.role === role));
  });
  renderWorkOrders();
}

async function loadBootstrap() {
  const data = await api('/api/bootstrap');
  vehicles = data.vehicles || [];
  faultCodes = data.fault_codes || [];
  workOrders = data.work_orders || [];

  const sel = document.getElementById('vehicle-select');
  sel.innerHTML = vehicles
    .map((v) => `<option value="${escapeHtml(v.vin)}">${escapeHtml(v.reg_no)} — ${escapeHtml(v.model_variant)}</option>`)
    .join('');

  renderFaultCodes();
  renderWorkOrders();
}

function renderFaultCodes() {
  const q = document.getElementById('dtc-filter').value.trim().toLowerCase();
  const rows = faultCodes.filter((f) => {
    if (!q) return true;
    return `${f.code} ${f.system_name} ${f.title} ${f.symptoms}`.toLowerCase().includes(q);
  });

  const tbody = document.getElementById('dtc-tbody');
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="4">No matching fault codes.</td></tr>';
    return;
  }

  tbody.innerHTML = rows
    .map(
      (f) => `
      <tr>
        <th scope="row"><code>${escapeHtml(f.code)}</code></th>
        <td><span class="badge">${escapeHtml(f.system_name)}</span></td>
        <td>
          <strong>${escapeHtml(f.title)}</strong><br>
          <span class="subtitle">${escapeHtml(f.key_spec)}</span>
        </td>
        <td>
          <button class="btn btn-sm btn-primary" type="button" data-diagnose="${escapeHtml(f.code)} ${escapeHtml(f.title)}">
            Diagnose
          </button>
        </td>
      </tr>
    `
    )
    .join('');
}

function renderWorkOrders() {
  const tbody = document.getElementById('wo-tbody');
  tbody.innerHTML = workOrders
    .map((w) => {
      let actionHtml = `<span class="subtitle">${escapeHtml(w.updated_by)}</span>`;
      if (w.status === 'Pending Approval' && activeRole === 'Workshop Manager') {
        actionHtml = `<button class="btn btn-sm btn-primary" type="button" data-wo="${escapeHtml(w.order_code)}" data-next="Approved">Approve</button>`;
      } else if (w.status === 'Approved' && activeRole === 'Technician') {
        actionHtml = `<button class="btn btn-sm" type="button" data-wo="${escapeHtml(w.order_code)}" data-next="Completed">Mark Completed</button>`;
      }

      return `
        <tr>
          <th scope="row"><code>${escapeHtml(w.order_code)}</code></th>
          <td>${escapeHtml(w.reg_no || w.vin)}</td>
          <td><strong>${escapeHtml(w.dtc_code)}</strong> — ${escapeHtml(w.issue_summary)}</td>
          <td>₹${Number(w.estimated_inr).toLocaleString('en-IN')}</td>
          <td><span class="badge">${escapeHtml(w.status)}</span></td>
          <td>${actionHtml}</td>
        </tr>
      `;
    })
    .join('');
}

async function runTroubleshoot(query) {
  const data = await api('/api/troubleshoot', 'POST', { query });
  const diag = data.diagnosis;
  const hits = data.hits || [];
  latestDiagnosis = diag;

  document.getElementById('rag-mode-badge').textContent = diag.mode;

  const diagEl = document.getElementById('diagnosis-output');
  diagEl.innerHTML = `
    <div class="answer-panel">
      <div class="row" style="justify-content: space-between;">
        <strong>Diagnosis (${escapeHtml(diag.primary_code)})</strong>
        ${diag.citation ? `<span class="badge">${escapeHtml(diag.citation)}</span>` : ''}
      </div>
      <p style="margin: 0; font-size: 0.92rem;">${escapeHtml(diag.summary)}</p>
      ${diag.key_spec ? `<div class="badge">Spec: ${escapeHtml(diag.key_spec)}</div>` : ''}
      ${
        diag.steps?.length
          ? `<ol style="margin: 0; padding-inline-start: 1.2rem; font-size: 0.88rem; display: grid; gap: 0.3rem;">
              ${diag.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
            </ol>`
          : ''
      }
      ${
        diag.steps?.length
          ? `<div>
              <button id="save-wo-btn" class="btn btn-primary btn-sm" type="button">
                Save as Work Order (${escapeHtml(diag.primary_code)})
              </button>
            </div>`
          : ''
      }
    </div>
  `;

  const chunksEl = document.getElementById('chunks-output');
  chunksEl.innerHTML = hits.length
    ? hits
        .map(
          (h) => `
        <article class="hit-card">
          <div class="row" style="justify-content: space-between;">
            <strong>${escapeHtml(h.chunk.id)} · ${escapeHtml(h.chunk.code)}</strong>
            <span class="badge">BM25 ${h.bm25} | Sem ${h.semantic}</span>
          </div>
          <div>${escapeHtml(h.chunk.title)}</div>
          <div class="subtitle">${escapeHtml(h.chunk.symptoms)}</div>
        </article>
      `
        )
        .join('')
    : '<p class="subtitle">No retrieved chunks.</p>';
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadBootstrap();
  await runTroubleshoot(document.getElementById('query-input').value);

  document.getElementById('rag-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = document.getElementById('query-input').value.trim();
    if (q) await runTroubleshoot(q);
  });

  document.getElementById('dtc-filter').addEventListener('input', renderFaultCodes);

  document.addEventListener('click', async (e) => {
    const roleBtn = e.target.closest('[data-role]');
    if (roleBtn) {
      setRole(roleBtn.dataset.role);
      showToast(`Switched role to ${activeRole}`);
    }

    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      document.getElementById('query-input').value = presetBtn.dataset.preset;
      await runTroubleshoot(presetBtn.dataset.preset);
    }

    const diagBtn = e.target.closest('[data-diagnose]');
    if (diagBtn) {
      document.getElementById('query-input').value = diagBtn.dataset.diagnose;
      await runTroubleshoot(diagBtn.dataset.diagnose);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (e.target.id === 'save-wo-btn' && latestDiagnosis) {
      const vin = document.getElementById('vehicle-select').value;
      const summary = latestDiagnosis.steps?.[0] || latestDiagnosis.summary.slice(0, 100);
      const res = await api('/api/work-orders', 'POST', {
        vin,
        dtc_code: latestDiagnosis.primary_code,
        issue_summary: summary,
        estimated_inr: 9500,
        role: activeRole
      });
      await loadBootstrap();
      showToast(`Saved ${res.order_code} to SQLite database.`);
    }

    const woBtn = e.target.closest('[data-wo]');
    if (woBtn) {
      try {
        await api('/api/work-orders/status', 'POST', {
          order_code: woBtn.dataset.wo,
          status: woBtn.dataset.next,
          role: activeRole
        });
        await loadBootstrap();
        showToast(`Updated ${woBtn.dataset.wo} to ${woBtn.dataset.next}`);
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // OTP Modal
  const dialog = document.getElementById('otp-dialog');
  const otpHint = document.getElementById('otp-hint');
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
  }

  document.getElementById('open-otp-btn').addEventListener('click', () => {
    otpHint.hidden = true;
    dialog.showModal();
  });
  document.getElementById('close-otp-btn').addEventListener('click', () => dialog.close());

  document.getElementById('send-otp-btn').addEventListener('click', async () => {
    const role = document.getElementById('otp-role').value;
    const res = await api('/api/auth/request-otp', 'POST', { role });
    otpHint.textContent = `Demo OTP: ${res.demo_otp}`;
    otpHint.hidden = false;
    document.getElementById('otp-code').value = res.demo_otp;
  });

  document.getElementById('otp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = document.getElementById('otp-role').value;
    const otp = document.getElementById('otp-code').value.trim();
    try {
      const res = await api('/api/auth/verify-otp', 'POST', { role, otp });
      setRole(res.role);
      dialog.close();
      showToast(`Signed in via OTP as ${res.name} (${res.role})`);
    } catch (err) {
      showToast(err.message);
    }
  });
});

import {
  initThemeToggle,
  bindDialogHandlers,
  initTabs,
  initAccessibleForms,
  showToast,
  sha256Hex,
  safeGetStorage,
  safeSetStorage,
  safeRemoveStorage
} from '../../scripts/core.js';
import {
  INITIAL_POLICIES,
  INITIAL_CLAIMS,
  INITIAL_NOTIFICATIONS,
  evaluateEligibility,
  calculateSettlement
} from './claims-data.js';

const STORAGE_KEY = 'claimflow_demo_state_v2';

const ROLE_META = {
  Policyholder: 'Submit claims, upload hospital documents, track claim history, and reply to Info Requests.',
  'Hospital Desk': 'Verify admission & discharge records and route complete claims to Claims Officers.',
  'Claims Officer': 'Run eligibility validation, adjust non-payables, request additional info, approve & settle, or reject.',
  Administrator: 'Create & manage insurance policies, clear waiting periods, and audit security / CSRF controls.'
};

function generateCsrfToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return 'csrf_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function loadState() {
  const raw = safeGetStorage(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      return {
        role: parsed.role || 'Policyholder',
        selectedClaimId: parsed.selectedClaimId || parsed.claims?.[0]?.claimId || 'CLM-2026-401',
        policies: parsed.policies?.length ? parsed.policies : structuredClone(INITIAL_POLICIES),
        claims: parsed.claims?.length ? parsed.claims : structuredClone(INITIAL_CLAIMS),
        notifications: parsed.notifications?.length ? parsed.notifications : structuredClone(INITIAL_NOTIFICATIONS)
      };
    } catch {
      /* fallback */
    }
  }
  return {
    role: 'Policyholder',
    selectedClaimId: 'CLM-2026-401',
    policies: structuredClone(INITIAL_POLICIES),
    claims: structuredClone(INITIAL_CLAIMS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS)
  };
}

let state = loadState();
let sessionCsrfToken = generateCsrfToken();
let sampleDocsAttached = false;
let cfTabs = null;

function saveState() {
  safeSetStorage(STORAGE_KEY, JSON.stringify(state));
}

function verifyCsrf(providedToken) {
  if (!providedToken || providedToken !== sessionCsrfToken) {
    showToast('403 CSRF Validation Failed: Mutation blocked!');
    state.notifications.unshift({
      id: `NTF-${Date.now()}`,
      role: 'Administrator',
      message: 'Blocked state-changing request with invalid CSRF token.',
      ts: nowStamp()
    });
    saveState();
    renderNotifications();
    return false;
  }
  return true;
}

function formatINR(n) {
  return `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

function renderHeaderAndKpis() {
  document.getElementById('cf-active-role-label').textContent = `${state.role} Portal`;
  document.getElementById('cf-role-desc').textContent = ROLE_META[state.role] || '';
  document.querySelectorAll('[data-cf-role]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.cfRole === state.role));
  });

  const settledTotal = state.claims
    .filter((c) => c.status === 'Approved & Settled')
    .reduce((sum, c) => sum + (Number(c.approvedPayout) || 0), 0);
  const pendingCount = state.claims.filter((c) => ['Submitted', 'Hospital Verified', 'Info Requested'].includes(c.status)).length;

  document.getElementById('cf-kpis').innerHTML = `
    <div class="cf-kpi">
      <div style="font-size: 0.78rem; color: var(--text-secondary);">Active Policies</div>
      <div class="cf-kpi-val">${state.policies.filter((p) => p.status === 'Active').length} / ${state.policies.length}</div>
    </div>
    <div class="cf-kpi">
      <div style="font-size: 0.78rem; color: var(--text-secondary);">Total Claims</div>
      <div class="cf-kpi-val">${state.claims.length}</div>
    </div>
    <div class="cf-kpi">
      <div style="font-size: 0.78rem; color: var(--text-secondary);">In-Flight Claims</div>
      <div class="cf-kpi-val" style="color: var(--accent-ink);">${pendingCount}</div>
    </div>
    <div class="cf-kpi">
      <div style="font-size: 0.78rem; color: var(--text-secondary);">Total Settled Payout</div>
      <div class="cf-kpi-val" style="color: var(--success-ink);">${formatINR(settledTotal)}</div>
    </div>
  `;

  const csrfDisplay = document.getElementById('cf-csrf-display');
  if (csrfDisplay) csrfDisplay.textContent = sessionCsrfToken;

  const newPolBtn = document.getElementById('open-new-policy-btn');
  if (newPolBtn) {
    newPolBtn.disabled = state.role !== 'Administrator';
  }
}

function renderPolicySelect() {
  const sel = document.getElementById('sub-policy');
  if (!sel) return;
  sel.innerHTML = state.policies
    .map(
      (p) =>
        `<option value="${escapeHtml(p.policyId)}">${escapeHtml(p.policyId)} — ${escapeHtml(p.holderName)} (${escapeHtml(p.status)})</option>`
    )
    .join('');
}

function statusBadgeClass(status) {
  if (status === 'Approved & Settled') return 'badge badge-success';
  if (status === 'Rejected') return 'badge badge-danger';
  if (status === 'Info Requested') return 'badge badge-amber';
  return 'badge badge-info';
}

function renderClaimsTable() {
  const tbody = document.getElementById('cf-claims-tbody');
  const filter = document.getElementById('cf-status-filter')?.value || 'ALL';
  const rows = state.claims.filter((c) => filter === 'ALL' || c.status === filter);

  tbody.innerHTML = rows
    .map((c) => {
      const selected = c.claimId === state.selectedClaimId;
      return `
        <tr style="${selected ? 'background: var(--accent-soft);' : ''}">
          <th scope="row"><code>${escapeHtml(c.claimId)}</code></th>
          <td data-label="Patient">
            <strong>${escapeHtml(c.patientName)}</strong><br>
            <span style="font-size: 0.78rem; color: var(--text-secondary);">${escapeHtml(c.policyId)} · ${escapeHtml(c.hospitalName)}</span>
          </td>
          <td data-label="Billed">${formatINR(c.billedAmount)}</td>
          <td data-label="Status"><span class="${statusBadgeClass(c.status)}">${escapeHtml(c.status)}</span></td>
          <td data-label="Inspect">
            <button class="btn btn-sm ${selected ? 'btn-primary' : ''}" type="button" data-select-claim="${escapeHtml(c.claimId)}">
              ${selected ? 'Inspecting' : 'Open'}
            </button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderClaimInspector() {
  const box = document.getElementById('cf-inspector');
  const claim = state.claims.find((c) => c.claimId === state.selectedClaimId) || state.claims[0];
  if (!claim) {
    box.innerHTML = '<p>No claims available.</p>';
    return;
  }

  const policy = state.policies.find((p) => p.policyId === claim.policyId);
  const elig = evaluateEligibility(policy, claim);
  const settle = calculateSettlement(claim, policy);

  const actionControls = [];
  if (state.role === 'Hospital Desk' && claim.status === 'Submitted') {
    actionControls.push(
      `<button class="btn btn-primary btn-sm" type="button" data-claim-action="hospital-verify" data-claim-id="${escapeHtml(claim.claimId)}">Verify Hospital Records &amp; Forward</button>`
    );
    actionControls.push(
      `<button class="btn btn-sm" type="button" data-claim-action="request-info" data-claim-id="${escapeHtml(claim.claimId)}">Flag Missing Docs</button>`
    );
  }
  if (state.role === 'Policyholder' && claim.status === 'Info Requested') {
    actionControls.push(
      `<button class="btn btn-primary btn-sm" type="button" data-claim-action="resubmit-docs" data-claim-id="${escapeHtml(claim.claimId)}">Upload Missing Document &amp; Resubmit</button>`
    );
  }
  if (state.role === 'Claims Officer' && ['Submitted', 'Hospital Verified', 'Info Requested'].includes(claim.status)) {
    actionControls.push(
      `<button class="btn btn-primary btn-sm" type="button" data-claim-action="approve-settle" data-claim-id="${escapeHtml(claim.claimId)}" ${elig.passed ? '' : 'disabled'}>Approve &amp; Settle ${formatINR(settle.netApproved)}</button>`
    );
    actionControls.push(
      `<button class="btn btn-sm" type="button" data-claim-action="request-info" data-claim-id="${escapeHtml(claim.claimId)}">Request Additional Info</button>`
    );
    actionControls.push(
      `<button class="btn btn-sm btn-ghost" type="button" data-claim-action="reject" data-claim-id="${escapeHtml(claim.claimId)}">Reject Claim</button>`
    );
  }

  box.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; flex-wrap: wrap;">
      <div>
        <h3 style="font-size: 1.15rem;">${escapeHtml(claim.claimId)} — ${escapeHtml(claim.patientName)}</h3>
        <p style="font-size: 0.84rem; color: var(--text-secondary);">${escapeHtml(claim.diagnosis)}</p>
      </div>
      <span class="${statusBadgeClass(claim.status)}">${escapeHtml(claim.status)}</span>
    </div>

    ${claim.officerNote ? `<div style="padding: 0.65rem 0.85rem; border-radius: var(--radius-sm); background: var(--accent-soft); font-size: 0.84rem;"><strong>Note:</strong> ${escapeHtml(claim.officerNote)}</div>` : ''}

    <div>
      <h4 style="font-size: 0.92rem; margin-block-end: 0.45rem;">Automated Eligibility &amp; Document Checks</h4>
      <div style="display: grid; gap: 0.4rem;">
        ${elig.checks
          .map(
            (chk) => `
          <div class="check-item">
            <div>
              <strong>${escapeHtml(chk.label)}</strong>
              <div style="font-size: 0.78rem; color: var(--text-secondary);">${escapeHtml(chk.detail)}</div>
            </div>
            <span class="badge ${chk.ok ? 'badge-success' : 'badge-danger'}">${chk.ok ? 'PASS' : 'FAIL'}</span>
          </div>
        `
          )
          .join('')}
      </div>
    </div>

    <div>
      <h4 style="font-size: 0.92rem; margin-block-end: 0.45rem;">Settlement Calculation Breakdown</h4>
      <div style="padding: 0.85rem; border-radius: var(--radius-sm); background: var(--bg-subtle); border: 1px solid var(--border-subtle); font-size: 0.84rem; display: grid; gap: 0.35rem;">
        <div style="display: flex; justify-content: space-between;"><span>Total Billed Amount</span><strong>${formatINR(settle.billed)}</strong></div>
        <div style="display: flex; justify-content: space-between;"><span>Non-Payable Consumables</span><span>− ${formatINR(settle.nonPayables)}</span></div>
        <div style="display: flex; justify-content: space-between;"><span>Policy Deductible</span><span>− ${formatINR(settle.deductible)}</span></div>
        <div style="display: flex; justify-content: space-between;"><span>Co-Pay (${settle.coPayPct}%)</span><span>− ${formatINR(settle.coPayDeduction)}</span></div>
        <div style="display: flex; justify-content: space-between; border-block-start: 1px solid var(--border-strong); padding-block-start: 0.4rem;">
          <strong>Net Approved Payout</strong>
          <strong style="color: var(--success-ink);">${formatINR(claim.status === 'Approved & Settled' ? claim.approvedPayout : settle.netApproved)}</strong>
        </div>
      </div>
    </div>

    ${
      state.role === 'Claims Officer' && !['Approved & Settled', 'Rejected'].includes(claim.status)
        ? `<div class="field" style="margin-block-end: 0;">
            <label for="officer-nonpay-input">Adjust Non-Payables (₹)</label>
            <input id="officer-nonpay-input" type="number" min="0" max="${claim.billedAmount}" value="${claim.nonPayables}" data-adjust-claim="${escapeHtml(claim.claimId)}">
          </div>`
        : ''
    }

    <div style="display: flex; gap: 0.55rem; flex-wrap: wrap;">
      ${actionControls.length ? actionControls.join('') : `<span style="font-size: 0.82rem; color: var(--text-secondary);">No pending actions for <strong>${escapeHtml(state.role)}</strong> in status <strong>${escapeHtml(claim.status)}</strong>. Switch role above to progress this claim.</span>`}
    </div>

    <div>
      <h4 style="font-size: 0.92rem; margin-block-end: 0.45rem;">Claim Audit History</h4>
      <ul class="history-timeline">
        ${claim.history
          .map(
            (h) => `
          <li class="history-entry">
            <div style="font-family: var(--font-mono); font-size: 0.74rem; color: var(--text-secondary);">${escapeHtml(h.ts)} · ${escapeHtml(h.actor)}</div>
            <div>${escapeHtml(h.action)}</div>
          </li>
        `
          )
          .join('')}
      </ul>
    </div>
  `;
}

function renderPoliciesTable() {
  const tbody = document.getElementById('cf-policies-tbody');
  if (!tbody) return;
  tbody.innerHTML = state.policies
    .map((p) => {
      const remaining = Math.max(0, p.sumInsured - p.usedAmount);
      const isAdmin = state.role === 'Administrator';
      return `
        <tr>
          <th scope="row"><code>${escapeHtml(p.policyId)}</code></th>
          <td data-label="Policyholder">${escapeHtml(p.holderName)}</td>
          <td data-label="Plan">${escapeHtml(p.planName)}<br><span style="font-size: 0.78rem; color: var(--text-secondary);">Deductible ${formatINR(p.deductible)} · Co-Pay ${p.coPayPct}%</span></td>
          <td data-label="Coverage">${formatINR(remaining)} / ${formatINR(p.sumInsured)}</td>
          <td data-label="Status">
            <span class="badge ${p.status === 'Active' ? 'badge-success' : 'badge-amber'}">${escapeHtml(p.status)}</span>
            ${!p.waitingPeriodCleared ? `<div style="font-size: 0.74rem; color: var(--danger-ink);">Waiting period active</div>` : ''}
          </td>
          <td data-label="Actions">
            <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
              ${
                isAdmin && !p.waitingPeriodCleared
                  ? `<button class="btn btn-sm btn-primary" type="button" data-policy-action="clear-wait" data-policy-id="${escapeHtml(p.policyId)}">Clear Wait</button>`
                  : ''
              }
              ${
                isAdmin
                  ? `<button class="btn btn-sm" type="button" data-policy-action="toggle-status" data-policy-id="${escapeHtml(p.policyId)}">${p.status === 'Active' ? 'Suspend' : 'Activate'}</button>`
                  : `<span style="font-size: 0.78rem; color: var(--text-secondary);">Admin only</span>`
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderNotifications() {
  const container = document.getElementById('cf-notifications-list');
  if (!container) return;
  container.innerHTML = state.notifications
    .slice(0, 12)
    .map(
      (n) => `
      <div class="check-item">
        <div>
          <span class="badge badge-teal" style="margin-block-end: 0.25rem;">${escapeHtml(n.role)}</span>
          <div>${escapeHtml(n.message)}</div>
        </div>
        <span style="font-family: var(--font-mono); font-size: 0.74rem; color: var(--text-secondary); white-space: nowrap;">${escapeHtml(n.ts)}</span>
      </div>
    `
    )
    .join('');
}

function renderAll() {
  renderHeaderAndKpis();
  renderPolicySelect();
  renderClaimsTable();
  renderClaimInspector();
  renderPoliciesTable();
  renderNotifications();
}

function initHandlers() {
  // Role switching
  document.addEventListener('click', (e) => {
    const roleBtn = e.target.closest('[data-cf-role]');
    if (roleBtn) {
      state.role = roleBtn.dataset.cfRole;
      saveState();
      renderAll();
      showToast(`Active ClaimFlow role: ${state.role}`);
    }

    const selectBtn = e.target.closest('[data-select-claim]');
    if (selectBtn) {
      state.selectedClaimId = selectBtn.dataset.selectClaim;
      saveState();
      renderClaimsTable();
      renderClaimInspector();
    }

    const actBtn = e.target.closest('[data-claim-action]');
    if (actBtn) {
      if (!verifyCsrf(sessionCsrfToken)) return;
      const claim = state.claims.find((c) => c.claimId === actBtn.dataset.claimId);
      if (!claim) return;
      const policy = state.policies.find((p) => p.policyId === claim.policyId);
      const act = actBtn.dataset.claimAction;

      if (act === 'hospital-verify') {
        claim.status = 'Hospital Verified';
        claim.history.push({ ts: nowStamp(), actor: 'Hospital Desk', action: 'Verified inpatient admission & billing documents.' });
        state.notifications.unshift({ id: `NTF-${Date.now()}`, role: 'Claims Officer', message: `${claim.claimId} verified by Hospital Desk.`, ts: nowStamp() });
      } else if (act === 'resubmit-docs') {
        claim.documents.diagnosticReport = claim.documents.diagnosticReport || 'uploaded_lab_report.pdf (312 KB)';
        claim.documents.dischargeSummary = claim.documents.dischargeSummary || 'uploaded_discharge.pdf (400 KB)';
        claim.documents.itemizedBill = claim.documents.itemizedBill || 'uploaded_bill.pdf (510 KB)';
        claim.status = 'Hospital Verified';
        claim.officerNote = 'Policyholder uploaded missing diagnostic document.';
        claim.history.push({ ts: nowStamp(), actor: `${claim.patientName} (Policyholder)`, action: 'Uploaded requested medical document and resubmitted.' });
        state.notifications.unshift({ id: `NTF-${Date.now()}`, role: 'Claims Officer', message: `${claim.claimId} resubmitted with missing document.`, ts: nowStamp() });
      } else if (act === 'request-info') {
        claim.status = 'Info Requested';
        claim.officerNote = 'Additional supporting diagnostic report requested for verification.';
        claim.history.push({ ts: nowStamp(), actor: state.role, action: 'Requested additional supporting medical documentation.' });
        state.notifications.unshift({ id: `NTF-${Date.now()}`, role: 'Policyholder', message: `Info requested on ${claim.claimId}: upload supporting report.`, ts: nowStamp() });
      } else if (act === 'approve-settle') {
        const settle = calculateSettlement(claim, policy);
        claim.status = 'Approved & Settled';
        claim.approvedPayout = settle.netApproved;
        claim.officerNote = `Approved & settled ${formatINR(settle.netApproved)} (Patient Share: ${formatINR(settle.patientShare)}).`;
        if (policy) policy.usedAmount += settle.netApproved;
        claim.history.push({ ts: nowStamp(), actor: 'Claims Officer', action: `Approved & Settled ${formatINR(settle.netApproved)}.` });
        state.notifications.unshift({ id: `NTF-${Date.now()}`, role: 'Policyholder', message: `${claim.claimId} approved & settled for ${formatINR(settle.netApproved)}.`, ts: nowStamp() });
      } else if (act === 'reject') {
        claim.status = 'Rejected';
        claim.officerNote = 'Rejected by Claims Officer during policy eligibility / clinical audit.';
        claim.history.push({ ts: nowStamp(), actor: 'Claims Officer', action: 'Rejected claim during adjudication.' });
        state.notifications.unshift({ id: `NTF-${Date.now()}`, role: 'Policyholder', message: `${claim.claimId} was rejected. Check audit notes.`, ts: nowStamp() });
      }

      saveState();
      renderAll();
      showToast(`${claim.claimId} updated to ${claim.status}.`);
    }

    const polBtn = e.target.closest('[data-policy-action]');
    if (polBtn) {
      if (!verifyCsrf(sessionCsrfToken)) return;
      const pol = state.policies.find((p) => p.policyId === polBtn.dataset.policyId);
      if (!pol) return;
      if (polBtn.dataset.policyAction === 'clear-wait') {
        pol.waitingPeriodCleared = true;
        pol.status = 'Active';
        showToast(`${pol.policyId} waiting period cleared & activated.`);
      } else if (polBtn.dataset.policyAction === 'toggle-status') {
        pol.status = pol.status === 'Active' ? 'Suspended' : 'Active';
        showToast(`${pol.policyId} status set to ${pol.status}.`);
      }
      saveState();
      renderAll();
    }
  });

  // Officer non-payables live tweak
  document.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-adjust-claim]');
    if (!inp) return;
    const claim = state.claims.find((c) => c.claimId === inp.dataset.adjustClaim);
    if (!claim) return;
    claim.nonPayables = Math.max(0, Number(inp.value) || 0);
    saveState();
    renderClaimInspector();
  });

  document.getElementById('cf-status-filter')?.addEventListener('change', renderClaimsTable);

  // Sample Docs helper & Submit new claim
  document.getElementById('fill-sample-docs-btn')?.addEventListener('click', () => {
    sampleDocsAttached = true;
    document.getElementById('sample-docs-status').textContent =
      'Attached sample documents: discharge_summary.pdf, hospital_bill.pdf, diagnostic_lab.pdf';
  });

  document.getElementById('cf-submit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    if (!verifyCsrf(sessionCsrfToken)) return;

    const policyId = form.elements.policyId.value;
    const policy = state.policies.find((p) => p.policyId === policyId);

    const fileLabel = (inputId, fallbackName) => {
      const f = document.getElementById(inputId)?.files?.[0];
      if (f) return `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`;
      return sampleDocsAttached ? fallbackName : '';
    };

    const newId = `CLM-2026-${405 + state.claims.length}`;
    const newClaim = {
      claimId: newId,
      policyId,
      patientName: policy ? policy.holderName : 'Policyholder',
      hospitalName: form.elements.hospitalName.value.trim(),
      diagnosis: form.elements.diagnosis.value.trim(),
      admissionDate: nowStamp().slice(0, 10),
      billedAmount: Number(form.elements.billedAmount.value) || 25000,
      nonPayables: Number(form.elements.nonPayables.value) || 0,
      approvedPayout: 0,
      status: 'Submitted',
      documents: {
        dischargeSummary: fileLabel('doc-discharge', 'sample_discharge_summary.pdf (340 KB)'),
        itemizedBill: fileLabel('doc-bill', 'sample_itemized_bill.pdf (480 KB)'),
        diagnosticReport: fileLabel('doc-diag', 'sample_diagnostic_report.pdf (225 KB)')
      },
      officerNote: '',
      history: [{ ts: nowStamp(), actor: `${policy?.holderName || 'User'} (Policyholder)`, action: 'Submitted new claim via Policyholder portal.' }]
    };

    state.claims.unshift(newClaim);
    state.selectedClaimId = newId;
    state.notifications.unshift({
      id: `NTF-${Date.now()}`,
      role: 'Hospital Desk',
      message: `New claim ${newId} submitted by ${newClaim.patientName} awaiting verification.`,
      ts: nowStamp()
    });

    sampleDocsAttached = false;
    document.getElementById('sample-docs-status').textContent = '';
    form.reset();
    saveState();
    renderAll();
    cfTabs?.activateByPanelId('cf-panel-claims');
    showToast(`Submitted ${newId} into live workflow.`);
  });

  // Security modals & buttons
  const authDialog = document.getElementById('cf-auth-dialog');
  document.getElementById('open-cf-auth-btn')?.addEventListener('click', () => authDialog.showModal());
  document.getElementById('cf-auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = e.target.elements.role.value;
    const pwd = e.target.elements.password.value;
    const digest = await sha256Hex(pwd);
    state.role = role;
    sessionCsrfToken = generateCsrfToken();
    saveState();
    renderAll();
    document.getElementById('cf-hash-display').textContent = `Role: ${role} | SHA-256 Digest: ${digest}`;
    authDialog.close();
    showToast(`Authenticated as ${role} with SHA-256 digest & rotated CSRF token.`);
  });

  document.getElementById('rotate-csrf-btn')?.addEventListener('click', () => {
    sessionCsrfToken = generateCsrfToken();
    renderHeaderAndKpis();
    showToast('Rotated per-session CSRF token.');
  });

  document.getElementById('test-bad-csrf-btn')?.addEventListener('click', () => {
    verifyCsrf('tampered_invalid_token_0000');
  });

  // New Policy Modal
  const polDialog = document.getElementById('cf-policy-dialog');
  document.getElementById('open-new-policy-btn')?.addEventListener('click', () => polDialog.showModal());
  document.getElementById('cf-new-policy-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      return;
    }
    if (!verifyCsrf(sessionCsrfToken)) return;

    const id = `POL-HF-${9100 + state.policies.length}`;
    state.policies.unshift({
      policyId: id,
      holderName: e.target.elements.holderName.value.trim(),
      holderEmail: 'policyholder@example.com',
      planName: e.target.elements.planName.value,
      sumInsured: Number(e.target.elements.sumInsured.value) || 500000,
      usedAmount: 0,
      deductible: Number(e.target.elements.deductible.value) || 10000,
      coPayPct: Number(e.target.elements.coPayPct.value) || 10,
      status: 'Active',
      waitingPeriodCleared: true
    });
    saveState();
    renderAll();
    e.target.reset();
    polDialog.close();
    showToast(`Issued active policy ${id}.`);
  });

  // Reset Simulation
  document.getElementById('reset-cf-btn')?.addEventListener('click', () => {
    safeRemoveStorage(STORAGE_KEY);
    state = loadState();
    renderAll();
    showToast('Reset ClaimFlow simulation state.');
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

document.addEventListener('DOMContentLoaded', () => {
  initThemeToggle(document.getElementById('theme-toggle-btn'));
  bindDialogHandlers();
  initAccessibleForms(document);
  cfTabs = initTabs(document.getElementById('claimflow-tabs'));
  renderAll();
  initHandlers();
});

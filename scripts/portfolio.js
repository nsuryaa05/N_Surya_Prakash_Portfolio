import {
  initThemeToggle,
  bindDialogHandlers,
  initTabs,
  initAccessibleForms,
  showToast,
  safeGetStorage,
  safeSetStorage
} from './core.js';
import { PROFILE_DATA } from './profile-config.js';

const STORAGE_LINKS_KEY = 'surya_portfolio_profile_links_v1';

function getResolvedLinks() {
  const saved = safeGetStorage(STORAGE_LINKS_KEY);
  let parsed = {};
  if (saved) {
    try {
      parsed = JSON.parse(saved) || {};
    } catch {
      parsed = {};
    }
  }
  return { ...PROFILE_DATA.links, ...parsed };
}

function initProfileLinks() {
  const dialog = document.getElementById('profile-links-dialog');
  const form = document.getElementById('profile-links-form');
  const openBtn = document.getElementById('configure-links-btn');

  const syncDomLinks = () => {
    const links = getResolvedLinks();
    document.querySelectorAll('[data-profile-link]').forEach((anchor) => {
      const key = anchor.dataset.profileLink;
      const url = links[key];
      if (url && url.startsWith('http')) {
        anchor.href = url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.removeAttribute('data-unlinked');
      } else {
        anchor.href = '#profile-links';
        anchor.removeAttribute('target');
        anchor.setAttribute('data-unlinked', 'true');
      }
    });
  };

  const openConfigDialog = () => {
    const links = getResolvedLinks();
    form.elements.linkedin.value = links.linkedin || '';
    form.elements.github.value = links.github || '';
    form.elements.leetcode.value = links.leetcode || '';
    form.elements.certRag.value = links.certRag || '';
    form.elements.certAz900.value = links.certAz900 || '';
    dialog.showModal();
  };

  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-profile-link]');
    if (!link) return;
    if (link.dataset.unlinked === 'true') {
      e.preventDefault();
      openConfigDialog();
    }
  });

  openBtn?.addEventListener('click', openConfigDialog);

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const payload = {
      linkedin: form.elements.linkedin.value.trim(),
      github: form.elements.github.value.trim(),
      leetcode: form.elements.leetcode.value.trim(),
      certRag: form.elements.certRag.value.trim(),
      certAz900: form.elements.certAz900.value.trim()
    };
    safeSetStorage(STORAGE_LINKS_KEY, JSON.stringify(payload));
    syncDomLinks();
    renderCredentials();
    dialog.close();
    showToast('Profile and certification links updated.');
  });

  syncDomLinks();
}

function initCopyButtons() {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const value = btn.dataset.copy;
    try {
      await navigator.clipboard.writeText(value);
      showToast(`Copied to clipboard: ${value}`);
    } catch {
      showToast(`Contact detail: ${value}`);
    }
  });
}

function initMiniClaimSim() {
  const billed = document.getElementById('sim-billed');
  const nonpay = document.getElementById('sim-nonpay');
  const deductible = document.getElementById('sim-deductible');
  const copay = document.getElementById('sim-copay');
  const output = document.getElementById('mini-claim-output');

  const formatINR = (val) => `₹${Math.round(val).toLocaleString('en-IN')}`;

  const compute = () => {
    const b = Math.max(0, Number(billed.value) || 0);
    const np = Math.max(0, Math.min(b, Number(nonpay.value) || 0));
    const d = Math.max(0, Number(deductible.value) || 0);
    const cp = Math.max(0, Math.min(100, Number(copay.value) || 0));
    const sumInsuredLimit = 1000000;

    const afterConsumables = Math.max(0, b - np);
    const afterDeductible = Math.max(0, afterConsumables - d);
    const copayCut = afterDeductible * (cp / 100);
    const netApproved = Math.min(sumInsuredLimit, Math.max(0, afterDeductible - copayCut));
    const patientShare = Math.max(0, b - netApproved);

    output.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
        <strong>Approved Payout: <span style="color: var(--success-ink);">${formatINR(netApproved)}</span></strong>
        <span class="badge badge-amber">Patient Share: ${formatINR(patientShare)}</span>
      </div>
      <div style="font-family: var(--font-mono); font-size: 0.79rem; color: var(--text-secondary);">
        Eligible (${formatINR(afterConsumables)}) − Deductible (${formatINR(d)}) − ${cp}% Co-Pay (${formatINR(copayCut)})
      </div>
    `;
  };

  [billed, nonpay, deductible, copay].forEach((el) => el?.addEventListener('input', compute));
  compute();
}

function renderSkills() {
  const groups = PROFILE_DATA.skills;
  const renderInto = (gridKey, filterFn) => {
    const container = document.querySelector(`[data-skills-grid="${gridKey}"]`);
    if (!container) return;
    const subset = groups.filter(filterFn);
    container.innerHTML = subset
      .map(
        (group) => `
      <article class="skill-card">
        <h3>${escapeHtml(group.category)}</h3>
        <ul class="skill-list">
          ${group.items
            .map(
              (item) => `
            <li class="skill-row">
              <strong>${escapeHtml(item.name)}</strong>
              <span class="badge">${escapeHtml(item.level)}</span>
            </li>
          `
            )
            .join('')}
        </ul>
      </article>
    `
      )
      .join('');
  };

  renderInto('all', () => true);
  renderInto('backend', (g) => ['Programming Languages', 'Database', 'AI & Backend Stack (Projects)'].includes(g.category));
  renderInto('web', (g) => ['Web Technologies', 'Tools'].includes(g.category));
  renderInto('data', (g) => g.category === 'Core Competencies');

  const tabsRoot = document.getElementById('skills-tabs-root');
  if (tabsRoot) initTabs(tabsRoot);
}

function initResponsiveNav() {
  const menu = document.getElementById('portfolio-nav-menu');
  if (!menu) return;
  const mq = window.matchMedia('(min-width: 56rem)');

  const syncPopover = () => {
    if (mq.matches) {
      menu.removeAttribute('popover');
    } else {
      menu.setAttribute('popover', 'auto');
    }
  };

  syncPopover();
  mq.addEventListener('change', syncPopover);

  menu.addEventListener('click', (e) => {
    if (!mq.matches && e.target.closest('a') && menu.matches(':popover-open')) {
      menu.hidePopover?.();
    }
  });
}

function initAnalyticsChart() {
  const svg = document.getElementById('analytics-chart');
  const caption = document.getElementById('chart-caption');
  const tbody = document.getElementById('analytics-table-body');
  const btns = [...document.querySelectorAll('[data-chart-mode]')];

  const datasets = {
    rag: {
      caption: 'Hybrid Retrieval precision comparison across Fortuner service-manual queries (simulated benchmark).',
      unit: '%',
      rows: [
        { label: 'BM25 Keyword', value: 78, note: 'Exact DTC codes (P0087, P0299)' },
        { label: 'FAISS Semantic', value: 84, note: 'Symptom descriptions without code' },
        { label: 'Hybrid (RRF)', value: 94, note: 'Combined lexical + semantic fusion' },
        { label: 'Ground-Truth Cite', value: 96, note: 'Manual chunk citation coverage' }
      ]
    },
    claims: {
      caption: 'ClaimFlow simulated adjudication outcomes & validation stage breakdown across 100 sample claims.',
      unit: '%',
      rows: [
        { label: 'Auto-Eligible', value: 82, note: 'Passed policy & waiting period' },
        { label: 'Docs Complete', value: 74, note: 'Discharge + itemized bills verified' },
        { label: 'Approved Settled', value: 71, note: 'Net payout calculated & dispatched' },
        { label: 'Info Requested', value: 19, note: 'Routed back for missing reports' }
      ]
    }
  };

  const renderChart = (mode) => {
    const ds = datasets[mode] || datasets.rag;
    caption.textContent = ds.caption;

    const maxVal = 100;
    const width = 460;
    const chartLeft = 132;
    const barMaxW = 270;
    const rowH = 44;

    const barsSvg = ds.rows
      .map((row, idx) => {
        const y = 22 + idx * rowH;
        const barW = Math.round((row.value / maxVal) * barMaxW);
        return `
          <g>
            <text x="8" y="${y + 18}" fill="currentColor" font-size="12" font-weight="600">${escapeHtml(row.label)}</text>
            <rect x="${chartLeft}" y="${y + 4}" width="${barMaxW}" height="20" rx="6" fill="var(--bg-elevated)" />
            <rect x="${chartLeft}" y="${y + 4}" width="${barW}" height="20" rx="6" fill="${idx % 2 === 0 ? 'var(--accent-btn-bg)' : 'var(--teal-ink)'}" />
            <text x="${chartLeft + barW + 8}" y="${y + 19}" fill="currentColor" font-size="12" font-family="var(--font-mono)" font-weight="700">${row.value}${ds.unit}</text>
          </g>
        `;
      })
      .join('');

    svg.innerHTML = `
      <title id="chart-title">${escapeHtml(ds.caption)}</title>
      ${barsSvg}
    `;

    tbody.innerHTML = ds.rows
      .map(
        (r) => `
      <tr>
        <th scope="row">${escapeHtml(r.label)}</th>
        <td><code>${r.value}${ds.unit}</code></td>
        <td>${escapeHtml(r.note)}</td>
      </tr>
    `
      )
      .join('');
  };

  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderChart(btn.dataset.chartMode);
    });
  });

  renderChart('rag');
}

function renderCredentials() {
  const certContainer = document.getElementById('certifications-list');
  const eduContainer = document.getElementById('education-list');
  const links = getResolvedLinks();

  if (certContainer) {
    certContainer.innerHTML = PROFILE_DATA.certifications
      .map((cert) => {
        const url = links[cert.id];
        const linkMarkup = url
          ? `<a class="btn btn-sm" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Verify Certificate ↗</a>`
          : `<button class="btn btn-sm btn-ghost" type="button" data-profile-link="${escapeHtml(cert.id)}" data-unlinked="true">Add Certificate URL</button>`;
        return `
          <article class="credential-item">
            <div class="credential-top">
              <div>
                <h4>${escapeHtml(cert.title)}</h4>
                <p style="font-size: 0.88rem; color: var(--text-secondary);">${escapeHtml(cert.issuer)}</p>
              </div>
              <span class="badge badge-amber">${escapeHtml(cert.date)}</span>
            </div>
            <p style="font-size: 0.88rem; color: var(--text-secondary);">${escapeHtml(cert.note)}</p>
            <div>${linkMarkup}</div>
          </article>
        `;
      })
      .join('');
  }

  if (eduContainer) {
    eduContainer.innerHTML = PROFILE_DATA.education
      .map(
        (ed) => `
        <article class="credential-item">
          <div class="credential-top">
            <div>
              <h4>${escapeHtml(ed.degree)}</h4>
              <p style="font-size: 0.88rem; color: var(--text-secondary);">${escapeHtml(ed.institution)}</p>
            </div>
            <span class="badge badge-teal">${escapeHtml(ed.year)} · ${escapeHtml(ed.score)}</span>
          </div>
        </article>
      `
      )
      .join('');
  }
}

function initArchitectureModal() {
  const dialog = document.getElementById('arch-dialog');
  const title = document.getElementById('arch-dialog-title');
  const body = document.getElementById('arch-dialog-body');

  const specs = {
    autoassist: {
      title: 'AutoAssist — Hybrid RAG & Workshop Architecture',
      html: `
        <div style="display: grid; gap: 1rem;">
          <p style="color: var(--text-secondary);">
            Designed around a three-tier Python/Flask + MySQL + Hybrid RAG pipeline so Toyota Fortuner technicians receive manual-grounded troubleshooting steps rather than generic LLM guesses.
          </p>
          <ol style="display: grid; gap: 0.55rem;">
            <li><strong>PDF &amp; Manual Ingestion:</strong> Service manual sections split into overlapping chunks with system &amp; DTC metadata.</li>
            <li><strong>Dual Retrieval (FAISS + BM25):</strong> Dense semantic vectors capture symptom wording while BM25 matches exact OBD-II fault codes (<code>P0087</code>, <code>P0299</code>, <code>P2463</code>).</li>
            <li><strong>Reciprocal Rank Fusion &amp; Llama 3.3 70B:</strong> Top chunks are passed as grounded context to Llama 3.3 70B via OpenRouter API.</li>
            <li><strong>Workshop Modules &amp; Security:</strong> Vehicle registry, fault-code lookup, work orders, repair approvals, OTP login, password reset, and RBAC.</li>
          </ol>
          <div>
            <a class="btn btn-primary" href="https://nsuryaa05.github.io/Toyota_Fortuner_AutoAssist_Demo/" target="_blank" rel="noopener noreferrer">Open Live AutoAssist Demo ↗</a>
          </div>
        </div>
      `
    },
    claimflow: {
      title: 'ClaimFlow — 4-Role Workflow & Security Architecture',
      html: `
        <div style="display: grid; gap: 1rem;">
          <p style="color: var(--text-secondary);">
            Simulates real-world health insurance claim adjudication across four isolated roles with strict state transitions, document validation, and security protections.
          </p>
          <ol style="display: grid; gap: 0.55rem;">
            <li><strong>Role Isolation (RBAC):</strong> Separate capabilities for Policyholder, Hospital Desk, Claims Officer, and Administrator.</li>
            <li><strong>Validation Pipeline:</strong> Policy status check, waiting period verification, sum insured sufficiency, and mandatory medical document audit.</li>
            <li><strong>Settlement Formula:</strong> <code>Net Payout = min(Remaining Sum Insured, max(0, Billed − NonPayables − Deductible) × (1 − CoPay%))</code>.</li>
            <li><strong>Security Controls:</strong> SHA-256 password hashing, per-session CSRF token validation on state mutations, and immutable audit trails.</li>
          </ol>
          <div>
            <a class="btn btn-primary" href="./projects/claimflow/index.html">Open Live ClaimFlow Workspace ↗</a>
          </div>
        </div>
      `
    }
  };

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-arch]');
    if (!trigger) return;
    const spec = specs[trigger.dataset.openArch];
    if (!spec) return;
    title.textContent = spec.title;
    body.innerHTML = spec.html;
    dialog.showModal();
  });
}

function initResumeModal() {
  const openBtn = document.getElementById('open-resume-btn');
  const printBtn = document.getElementById('print-resume-btn');
  const dialog = document.getElementById('resume-dialog');
  const body = document.getElementById('resume-dialog-body');

  const renderResumeContent = () => {
    body.innerHTML = `
      <div style="display: grid; gap: 1rem; font-size: 0.92rem;">
        <header style="border-block-end: 2px solid var(--border-strong); padding-block-end: 0.75rem;">
          <h2 style="font-size: 1.4rem;">${escapeHtml(PROFILE_DATA.fullName)}</h2>
          <p style="color: var(--text-secondary);">${escapeHtml(PROFILE_DATA.email)} · ${escapeHtml(PROFILE_DATA.phone)}</p>
        </header>
        <section>
          <h3 style="font-size: 1rem; color: var(--accent-ink);">Summary</h3>
          <p>${escapeHtml(PROFILE_DATA.summary)}</p>
        </section>
        <section>
          <h3 style="font-size: 1rem; color: var(--accent-ink);">Skills</h3>
          <ul>
            <li><strong>Programming Languages:</strong> Python (Intermediate)</li>
            <li><strong>Database:</strong> MySQL (Intermediate)</li>
            <li><strong>Web Technologies:</strong> HTML, CSS, JavaScript (Basics)</li>
            <li><strong>Core Competencies:</strong> Basics in Data Analysis (Pandas, NumPy, Matplotlib)</li>
            <li><strong>Tools:</strong> Zoho CRM, Visual Studio Code (VS Code)</li>
          </ul>
        </section>
        <section>
          <h3 style="font-size: 1rem; color: var(--accent-ink);">Projects (MITRAZ Skills)</h3>
          <p><strong>Toyota Fortuner AutoAssist - AI-Troubleshooting System</strong> (Oct 2026 - Nov 2026) — Python, Flask, MySQL, RAG (FAISS + BM25), Llama 3.3 70B (OpenRouter API), Bootstrap, OTP auth, RBAC.</p>
          <p style="margin-block-start: 0.45rem;"><strong>ClaimFlow - Health Insurance Claims Management System</strong> (Sep 2026 - Oct 2026) — 4 role-based modules, eligibility &amp; document validation, settlement calculation, password hashing, RBAC, CSRF protection.</p>
        </section>
        <section>
          <h3 style="font-size: 1rem; color: var(--accent-ink);">Certifications &amp; Education</h3>
          <ul>
            <li>Retrieval Augmented Generation (RAG) - IBM (Coursera), Nov 2026</li>
            <li>AZ-900 Azure Fundamentals Crash Course - Packt (Coursera), Sep 2026</li>
            <li>Master of Computer Applications (MCA) — Vikrama Simhapuri University (VSU), Nellore | 2026 | 79%</li>
            <li>Bachelor of Science (B.Sc. - MPCs) — Sai Sree Degree College (Dhone), Kurnool | 2023 | 70%</li>
          </ul>
        </section>
      </div>
    `;
  };

  openBtn?.addEventListener('click', () => {
    renderResumeContent();
    dialog.showModal();
  });

  printBtn?.addEventListener('click', () => {
    const win = window.open('', '_blank', 'width=860,height=920');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <title>Resume - Surya Prakash Nallabothula</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; color: #111827; max-width: 780px; margin: 28px auto; line-height: 1.5; padding: 0 20px; }
          h1 { margin: 0 0 4px; font-size: 24px; }
          h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 16px 0 8px; }
          p, li { font-size: 13px; margin: 4px 0; }
          ul { margin: 4px 0 8px; padding-left: 18px; }
        </style>
      </head>
      <body>
        <h1>SURYA PRAKASH NALLABOTHULA</h1>
        <p>surya234boya@gmail.com | +91 6305530838</p>
        <h2>Summary</h2>
        <p>${escapeHtml(PROFILE_DATA.summary)}</p>
        <h2>Skills</h2>
        <ul>
          <li><strong>Programming Languages:</strong> Python (Intermediate)</li>
          <li><strong>Database:</strong> MySQL (Intermediate)</li>
          <li><strong>Web Technologies:</strong> HTML, CSS, JavaScript (Basics)</li>
          <li><strong>Core Competencies:</strong> Basics in Data Analysis (Pandas, NumPy, Matplotlib)</li>
          <li><strong>Tools:</strong> Zoho CRM, Visual Studio Code (VS Code)</li>
        </ul>
        <h2>Projects</h2>
        <p><strong>Toyota Fortuner AutoAssist - AI-Troubleshooting System | MITRAZ Skills</strong> (Oct 2026 - Nov 2026)</p>
        <ul>
          <li>Developed an AI-powered troubleshooting application using Python, Flask, MySQL and RAG to provide document-based solutions to technician queries.</li>
          <li>Implemented PDF processing, text chunking, vector embeddings, FAISS semantic search and BM25 keyword search for relevant information retrieval.</li>
          <li>Developed role-based modules using HTML, CSS, JavaScript and Bootstrap for vehicle management, fault-code lookup, work orders and repair approvals.</li>
          <li>Integrated Llama3.370B through OpenRouter API for context-based responses, with secure OTP authentication, password reset and role-based access control.</li>
        </ul>
        <p><strong>ClaimFlow - Health Insurance Claims Management System | MITRAZ Skills</strong> (Sep 2026 - Oct 2026)</p>
        <ul>
          <li>Developed a web-based application to simulate the health insurance claim process, from claim submission to approval and settlement.</li>
          <li>Implemented four role-based modules for Policyholders, Hospital Desk, Claims Officers and Administrators to manage claims and policies.</li>
          <li>Built claim validation and workflow logic to handle eligibility checks, document verification, approvals, rejections and additional information requests.</li>
          <li>Integrated document uploads, claim history tracking, notifications, settlement calculations and security features such as password hashing, role-based access control and CSRF protection.</li>
        </ul>
        <h2>Certifications</h2>
        <ul>
          <li>Retrieval Augmented Generation (RAG) - IBM (Coursera) — Nov 2026</li>
          <li>AZ-900 Azure Fundamentals Crash Course - Packt (Coursera) — Sep 2026</li>
        </ul>
        <h2>Education</h2>
        <ul>
          <li><strong>Master of Computer Applications (MCA)</strong> — Vikrama Simhapuri University (VSU), Nellore | 2026 | Percentage: 79%</li>
          <li><strong>Bachelor of Science (B.Sc. - MPCs)</strong> — Sai Sree Degree College (Dhone), Kurnool | 2023 | Percentage: 70%</li>
        </ul>
        <script>window.onload = () => window.print();<\/script>
      </body>
      </html>
    `);
    win.document.close();
  });
}

function initContactForm() {
  const form = document.getElementById('contact-form');
  const status = document.getElementById('contact-status');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      firstInvalid?.focus();
      form.reportValidity();
      return;
    }

    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const message = form.elements.message.value.trim();

    const subject = encodeURIComponent(`Portfolio Inquiry from ${name}`);
    const body = encodeURIComponent(`From: ${name} (${email})\n\n${message}`);
    window.location.href = `mailto:${PROFILE_DATA.email}?subject=${subject}&body=${body}`;

    status.textContent = `Drafted email for ${PROFILE_DATA.email}. Thank you, ${name}!`;
    showToast('Prepared your email draft.');
    form.reset();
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
  initResponsiveNav();
  bindDialogHandlers();
  initAccessibleForms(document);
  initCopyButtons();
  initProfileLinks();
  renderSkills();
  initAnalyticsChart();
  renderCredentials();
  initMiniClaimSim();
  initArchitectureModal();
  initResumeModal();
  initContactForm();
});

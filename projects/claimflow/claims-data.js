/**
 * ClaimFlow — Health Insurance Claims Management System
 * Domain models, eligibility engine, settlement calculator, and seed data.
 */

export const INITIAL_POLICIES = [
  {
    policyId: 'POL-HF-9012',
    holderName: 'Ramesh Kulkarni',
    holderEmail: 'ramesh.k@example.com',
    planName: 'CareShield Platinum Family Floater',
    sumInsured: 1000000,
    usedAmount: 85000,
    deductible: 10000,
    coPayPct: 10,
    status: 'Active',
    waitingPeriodCleared: true
  },
  {
    policyId: 'POL-HF-9045',
    holderName: 'Ananya Deshmukh',
    holderEmail: 'ananya.d@example.com',
    planName: 'VitalGuard Silver Individual',
    sumInsured: 500000,
    usedAmount: 0,
    deductible: 15000,
    coPayPct: 15,
    status: 'Active',
    waitingPeriodCleared: true
  },
  {
    policyId: 'POL-HF-9088',
    holderName: 'Vikramjit Singh',
    holderEmail: 'vikram.s@example.com',
    planName: 'NovaHealth Essential',
    sumInsured: 300000,
    usedAmount: 0,
    deductible: 5000,
    coPayPct: 20,
    status: 'Waiting Period',
    waitingPeriodCleared: false
  }
];

export const INITIAL_CLAIMS = [
  {
    claimId: 'CLM-2026-401',
    policyId: 'POL-HF-9012',
    patientName: 'Ramesh Kulkarni',
    hospitalName: 'Apollo Specialty Hospital, Nellore',
    diagnosis: 'Laparoscopic Cholecystectomy (Acute Gallstones)',
    admissionDate: '2026-10-02',
    billedAmount: 142000,
    nonPayables: 12000,
    approvedPayout: 0,
    status: 'Hospital Verified',
    documents: {
      dischargeSummary: 'discharge_clm401.pdf (420 KB)',
      itemizedBill: 'apollo_bill_401.pdf (610 KB)',
      diagnosticReport: 'ultrasound_report_401.pdf (290 KB)'
    },
    officerNote: '',
    history: [
      { ts: '2026-10-04 09:15', actor: 'Ramesh Kulkarni (Policyholder)', action: 'Submitted claim with 3 medical documents.' },
      { ts: '2026-10-04 14:20', actor: 'Hospital Desk', action: 'Verified discharge summary & itemized billing; routed to Claims Officer.' }
    ]
  },
  {
    claimId: 'CLM-2026-402',
    policyId: 'POL-HF-9045',
    patientName: 'Ananya Deshmukh',
    hospitalName: 'KIMS Icon Medical Center',
    diagnosis: 'Dengue Hemorrhagic Fever Inpatient Care (5 Days)',
    admissionDate: '2026-09-28',
    billedAmount: 78500,
    nonPayables: 6500,
    approvedPayout: 0,
    status: 'Info Requested',
    documents: {
      dischargeSummary: 'kims_discharge_402.pdf (380 KB)',
      itemizedBill: 'kims_bill_402.pdf (540 KB)',
      diagnosticReport: ''
    },
    officerNote: 'Please upload NS1 Antigen / Platelet CBC laboratory diagnostic report to complete verification.',
    history: [
      { ts: '2026-09-30 11:05', actor: 'Ananya Deshmukh (Policyholder)', action: 'Submitted claim for ₹78,500.' },
      { ts: '2026-10-01 10:12', actor: 'Hospital Desk', action: 'Confirmed inpatient stay dates and room category.' },
      { ts: '2026-10-01 16:45', actor: 'Claims Officer', action: 'Requested missing Diagnostic Report (NS1/CBC lab sheet).' }
    ]
  },
  {
    claimId: 'CLM-2026-403',
    policyId: 'POL-HF-9012',
    patientName: 'Ramesh Kulkarni',
    hospitalName: 'Narayana Multispecialty Clinic',
    diagnosis: 'Daycare Cataract Surgery (Left Eye Phaco)',
    admissionDate: '2026-09-10',
    billedAmount: 98000,
    nonPayables: 4000,
    approvedPayout: 75600,
    status: 'Approved & Settled',
    documents: {
      dischargeSummary: 'narayana_summary_403.pdf (210 KB)',
      itemizedBill: 'narayana_bill_403.pdf (315 KB)',
      diagnosticReport: 'ophthalmology_scan_403.pdf (195 KB)'
    },
    officerNote: 'Eligible after ₹10,000 deductible and 10% co-pay; NEFT settlement dispatched.',
    history: [
      { ts: '2026-09-11 10:00', actor: 'Ramesh Kulkarni (Policyholder)', action: 'Submitted daycare claim.' },
      { ts: '2026-09-11 15:30', actor: 'Hospital Desk', action: 'Verified all 3 documents.' },
      { ts: '2026-09-12 12:15', actor: 'Claims Officer', action: 'Approved & Settled ₹75,600 via automated settlement calculation.' }
    ]
  },
  {
    claimId: 'CLM-2026-404',
    policyId: 'POL-HF-9088',
    patientName: 'Vikramjit Singh',
    hospitalName: 'Sunrise Orthopedic Hospital',
    diagnosis: 'ACL Reconstruction Surgery',
    admissionDate: '2026-10-05',
    billedAmount: 165000,
    nonPayables: 15000,
    approvedPayout: 0,
    status: 'Submitted',
    documents: {
      dischargeSummary: 'sunrise_discharge_404.pdf (405 KB)',
      itemizedBill: 'sunrise_bill_404.pdf (590 KB)',
      diagnosticReport: 'mri_knee_404.pdf (840 KB)'
    },
    officerNote: '',
    history: [
      { ts: '2026-10-06 08:40', actor: 'Vikramjit Singh (Policyholder)', action: 'Submitted orthopedic surgery claim.' }
    ]
  }
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'NTF-1',
    role: 'Claims Officer',
    message: 'CLM-2026-401 (Ramesh Kulkarni) verified by Hospital Desk and ready for adjudication.',
    ts: '2026-10-04 14:20'
  },
  {
    id: 'NTF-2',
    role: 'Policyholder',
    message: 'Action needed on CLM-2026-402: Upload missing diagnostic lab report.',
    ts: '2026-10-01 16:45'
  },
  {
    id: 'NTF-3',
    role: 'Hospital Desk',
    message: 'New claim CLM-2026-404 submitted by Vikramjit Singh awaiting admission verification.',
    ts: '2026-10-06 08:40'
  }
];

export function evaluateEligibility(policy, claim) {
  const checks = [];
  if (!policy) {
    return {
      passed: false,
      checks: [{ label: 'Policy Lookup', ok: false, detail: 'Policy ID not found' }]
    };
  }

  const remaining = Math.max(0, policy.sumInsured - policy.usedAmount);
  checks.push({
    label: 'Policy Status',
    ok: policy.status === 'Active',
    detail: policy.status === 'Active' ? 'Active coverage' : `Policy is ${policy.status}`
  });
  checks.push({
    label: 'Waiting Period',
    ok: Boolean(policy.waitingPeriodCleared),
    detail: policy.waitingPeriodCleared ? 'Initial 30-day & specific waiting periods cleared' : 'Still inside waiting period'
  });
  checks.push({
    label: 'Remaining Sum Insured',
    ok: remaining > 0,
    detail: `₹${remaining.toLocaleString('en-IN')} available of ₹${policy.sumInsured.toLocaleString('en-IN')}`
  });

  const docs = claim?.documents || {};
  const missingDocs = ['dischargeSummary', 'itemizedBill', 'diagnosticReport'].filter((k) => !docs[k]);
  checks.push({
    label: 'Document Verification',
    ok: missingDocs.length === 0,
    detail: missingDocs.length === 0 ? 'All 3 mandatory hospital documents attached' : `Missing: ${missingDocs.join(', ')}`
  });

  return {
    passed: checks.every((c) => c.ok),
    checks,
    remainingSumInsured: remaining
  };
}

export function calculateSettlement(claim, policy) {
  const billed = Math.max(0, Number(claim?.billedAmount) || 0);
  const nonPayables = Math.max(0, Math.min(billed, Number(claim?.nonPayables) || 0));
  const deductible = Math.max(0, Number(policy?.deductible) || 0);
  const coPayPct = Math.max(0, Math.min(100, Number(policy?.coPayPct) || 0));
  const remaining = policy ? Math.max(0, policy.sumInsured - policy.usedAmount) : 0;

  const eligibleAmount = Math.max(0, billed - nonPayables);
  const afterDeductible = Math.max(0, eligibleAmount - deductible);
  const coPayDeduction = Math.round(afterDeductible * (coPayPct / 100));
  const netBeforeCap = Math.max(0, afterDeductible - coPayDeduction);
  const netApproved = Math.min(remaining, netBeforeCap);
  const patientShare = Math.max(0, billed - netApproved);

  return {
    billed,
    nonPayables,
    eligibleAmount,
    deductible,
    coPayPct,
    coPayDeduction,
    remaining,
    netApproved,
    patientShare
  };
}

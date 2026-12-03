export interface GovernmentScheme {
  id: string;
  name: string;
  tamilName: string;
  authority: 'Central Govt' | 'Tamil Nadu Govt' | 'Joint Scheme';
  benefitHeadline: string;
  subsidyOrGrant: string;
  eligibility: string;
  howToApply: string;
  documentsNeeded: string[];
  category: 'Income Support' | 'Insurance' | 'Irrigation' | 'Credit' | 'Market';
}

export interface AgriLoanOption {
  id: string;
  lenderName: string;
  lenderType: 'Cooperative' | 'Public Bank' | 'Private Bank';
  schemeName: string;
  interestRateAnnual: number;
  effectiveRateNote: string;
  maxAmountLakhs: number;
  collateralThresholdLakhs: number;
  tenureMonthsMax: number;
  processingFee: string;
  bestFor: string;
}

export const GOVERNMENT_SCHEMES: GovernmentScheme[] = [
  {
    id: 'gov-pmkisan',
    name: 'PM-KISAN Samman Nidhi',
    tamilName: 'பிரதமர் கிசான் சம்மான் நிதி',
    authority: 'Central Govt',
    benefitHeadline: '₹6,000 / year direct bank transfer',
    subsidyOrGrant: '₹2,000 every 4 months directly via Aadhaar DBT',
    eligibility: 'All landholding farmer families with valid Patta / Chitta records',
    howToApply: 'Register via pmkisan.gov.in or local VAO / e-Sevai center',
    documentsNeeded: ['Aadhaar Card', 'Patta / Chitta', 'Bank Passbook (DBT enabled)'],
    category: 'Income Support',
  },
  {
    id: 'gov-pmfby',
    name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
    tamilName: 'பயிர் காப்பீட்டுத் திட்டம்',
    authority: 'Joint Scheme',
    benefitHeadline: 'Flood, drought & pest crop-loss insurance at 1.5%–2% premium',
    subsidyOrGrant: 'Farmer pays only 1.5% (Rabi/Samba) or 2% (Kharif); Govt covers balance',
    eligibility: 'Both loanee and non-loanee farmers growing notified district crops',
    howToApply: 'Apply via PACCS, bank branch, or CSC before district cutoff date',
    documentsNeeded: ['Adangal / Sowing Certificate', 'Aadhaar', 'Bank Account'],
    category: 'Insurance',
  },
  {
    id: 'gov-tn-micro-irrigation',
    name: 'TN Micro-Irrigation (PMKSY) Drip & Sprinkler Subsidy',
    tamilName: 'தமிழ்நாடு நுண்ணீர் பாசன மானியத் திட்டம்',
    authority: 'Tamil Nadu Govt',
    benefitHeadline: '100% subsidy for small & marginal farmers; 75% for others',
    subsidyOrGrant: 'Covers drip lines, filters, fertigation tank & IoT automation add-on',
    eligibility: 'Small/marginal farmers (≤ 2 ha) get 100%; other farmers get 75% up to 5 ha',
    howToApply: 'Register on Uzhavan Portal / Assistant Director of Agriculture office',
    documentsNeeded: ['Chitta & Adangal', 'Small Farmer Certificate', 'Water Source Proof'],
    category: 'Irrigation',
  },
  {
    id: 'gov-kcc',
    name: 'Kisan Credit Card (KCC) Interest Subvention',
    tamilName: 'கிசான் கடன் அட்டை (4% வட்டி சலுகை)',
    authority: 'Central Govt',
    benefitHeadline: 'Effective 4% p.a. short-term crop credit up to ₹3 Lakhs',
    subsidyOrGrant: '7% base rate minus 3% Prompt Repayment Incentive = 4% net interest',
    eligibility: 'Owner cultivators, tenant farmers, SHGs & dairy/allied farmers',
    howToApply: 'Apply at SBI, Indian Bank, Canara Bank, or District Central Cooperative Bank',
    documentsNeeded: ['Land Ownership / Lease Proof', 'Aadhaar & PAN', 'Crop Plan'],
    category: 'Credit',
  },
  {
    id: 'gov-pmkusum',
    name: 'PM-KUSUM Solar Agricultural Pump Subsidy',
    tamilName: 'சூரிய சக்தி வேளாண் பம்ப் செட் மானியம்',
    authority: 'Joint Scheme',
    benefitHeadline: '70% combined Central + TN Govt subsidy on 5HP–10HP solar pumps',
    subsidyOrGrant: 'Farmer pays 30% (bank loan available) — zero daytime electricity bill',
    eligibility: 'Farmers in Tamil Nadu with verified borewell/open well & micro-irrigation',
    howToApply: 'Apply via AED (Agricultural Engineering Department) portal',
    documentsNeeded: ['Patta & Field Map (FMB)', 'Aadhaar', 'Well Verification'],
    category: 'Irrigation',
  },
  {
    id: 'gov-uzhavar-sandhai',
    name: 'Tamil Nadu Uzhavar Sandhai Direct Stall & Free Bus Pass',
    tamilName: 'உழவர் சந்தை நேரடி விற்பனை அடையாள அட்டை',
    authority: 'Tamil Nadu Govt',
    benefitHeadline: 'Free direct market stall + free TNSTC produce transport up to 40 kg',
    subsidyOrGrant: 'Zero stall rent, electronic weighing scales & cold storage access',
    eligibility: 'Verified Tamil Nadu vegetable, fruit, flower, and grain cultivators',
    howToApply: 'Obtain Farmer ID Card from local Agricultural Marketing Committee',
    documentsNeeded: ['Adangal Copy', '2 Passport Photos', 'Aadhaar Card'],
    category: 'Market',
  },
];

export const AGRI_LOAN_OPTIONS: AgriLoanOption[] = [
  {
    id: 'loan-paccs',
    lenderName: 'Tamil Nadu PACCS (Primary Agri Cooperative)',
    lenderType: 'Cooperative',
    schemeName: 'Zero-Interest Short-Term Crop Loan',
    interestRateAnnual: 0.0,
    effectiveRateNote: '0% interest if repaid within 12 months (TN Govt subvention)',
    maxAmountLakhs: 3.0,
    collateralThresholdLakhs: 1.6,
    tenureMonthsMax: 12,
    processingFee: '₹0 (Nil)',
    bestFor: 'Seasonal seeds, fertilizer, and labor without falling into debt traps',
  },
  {
    id: 'loan-sbi-kcc',
    lenderName: 'State Bank of India (SBI)',
    lenderType: 'Public Bank',
    schemeName: 'SBI Kisan Credit Card (Prompt Repayment)',
    interestRateAnnual: 4.0,
    effectiveRateNote: '7.0% base minus 3.0% GoI subvention on timely repayment up to ₹3L',
    maxAmountLakhs: 5.0,
    collateralThresholdLakhs: 1.6,
    tenureMonthsMax: 60,
    processingFee: '₹0 up to ₹3 Lakhs',
    bestFor: 'Working capital + revolving credit line across Samba & Kuruvai seasons',
  },
  {
    id: 'loan-indian-bank-gold',
    lenderName: 'Indian Bank',
    lenderType: 'Public Bank',
    schemeName: 'Agri Jewel Loan (Priority Sector)',
    interestRateAnnual: 8.4,
    effectiveRateNote: 'Fast 2-hour sanction against household gold ornaments',
    maxAmountLakhs: 15.0,
    collateralThresholdLakhs: 0,
    tenureMonthsMax: 12,
    processingFee: '0.25% (Min ₹250)',
    bestFor: 'Urgent harvest labor or emergency pump repair instead of 36% moneylenders',
  },
  {
    id: 'loan-hdfc-kisan',
    lenderName: 'HDFC Bank (Private)',
    lenderType: 'Private Bank',
    schemeName: 'Kisan Gold Card — Low-Interest Private Agri Loan',
    interestRateAnnual: 8.95,
    effectiveRateNote: 'Preferential agri rate (8.95%–9.75%) with harvest-linked EMI cycles',
    maxAmountLakhs: 25.0,
    collateralThresholdLakhs: 1.6,
    tenureMonthsMax: 60,
    processingFee: '0.5% for loans above ₹3L',
    bestFor: 'Drip automation, polyhouse, cold storage & post-harvest grading units',
  },
  {
    id: 'loan-federal-agri',
    lenderName: 'Federal Bank (Private)',
    lenderType: 'Private Bank',
    schemeName: 'Federal Green Farm Mechanization Loan',
    interestRateAnnual: 9.1,
    effectiveRateNote: 'Low-interest private bank loan aligned to 6-month harvest payouts',
    maxAmountLakhs: 20.0,
    collateralThresholdLakhs: 1.6,
    tenureMonthsMax: 72,
    processingFee: '0.5% (Waived for FPO members)',
    bestFor: 'Shared tractor, rotavator, harvester & solar pump purchase',
  },
  {
    id: 'loan-icici-kisan',
    lenderName: 'ICICI Bank (Private)',
    lenderType: 'Private Bank',
    schemeName: 'Krishi Overdraft & Warehouse Receipt Loan',
    interestRateAnnual: 9.35,
    effectiveRateNote: 'Borrow against stored harvest so you avoid panic selling at low prices',
    maxAmountLakhs: 20.0,
    collateralThresholdLakhs: 1.6,
    tenureMonthsMax: 36,
    processingFee: '0.5%',
    bestFor: 'Holding Ponni rice / turmeric in warehouse until prices peak',
  },
];

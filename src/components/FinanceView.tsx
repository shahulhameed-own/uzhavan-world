import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Landmark, ShieldCheck } from 'lucide-react';
import { AGRI_LOAN_OPTIONS, GOVERNMENT_SCHEMES } from '../data/financeData';
import type { UiLang } from '../types';

type FinanceSection = 'schemes' | 'loans' | 'planner';

function calculateMonthlyEmi(principal: number, annualRatePct: number, months: number): number {
  if (months <= 0) return principal;
  if (annualRatePct <= 0) return principal / months;
  const r = annualRatePct / 12 / 100;
  return (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

interface FinanceViewProps {
  uiLang: UiLang;
  initialSubTab?: FinanceSection;
}

export const FinanceView: React.FC<FinanceViewProps> = ({ uiLang }) => {
  const [subTab, setSubTab] = useState<FinanceSection>('schemes');
  const [schemeCategory, setSchemeCategory] = useState<string>('All');
  const [lenderFilter, setLenderFilter] = useState<string>('All');

  // Interactive Debt & Financial Planner State
  const [loanPrincipal, setLoanPrincipal] = useState<number>(200000);
  const [tenureMonths, setTenureMonths] = useState<number>(12);
  const [moneylenderRate, setMoneylenderRate] = useState<number>(30);
  const [selectedLoanId, setSelectedLoanId] = useState<string>(AGRI_LOAN_OPTIONS[1].id);

  const selectedLoan = useMemo(() => {
    return (
      AGRI_LOAN_OPTIONS.find((l) => l.id === selectedLoanId) || AGRI_LOAN_OPTIONS[1]
    );
  }, [selectedLoanId]);

  const comparison = useMemo(() => {
    const formalEmi = calculateMonthlyEmi(
      loanPrincipal,
      selectedLoan.interestRateAnnual,
      tenureMonths
    );
    const formalTotal = formalEmi * tenureMonths;
    const formalInterest = Math.max(0, formalTotal - loanPrincipal);

    const informalEmi = calculateMonthlyEmi(loanPrincipal, moneylenderRate, tenureMonths);
    const informalTotal = informalEmi * tenureMonths;
    const informalInterest = Math.max(0, informalTotal - loanPrincipal);

    const totalSavings = Math.max(0, informalInterest - formalInterest);

    return {
      formalEmi: Math.round(formalEmi),
      formalInterest: Math.round(formalInterest),
      formalTotal: Math.round(formalTotal),
      informalEmi: Math.round(informalEmi),
      informalInterest: Math.round(informalInterest),
      totalSavings: Math.round(totalSavings),
    };
  }, [loanPrincipal, tenureMonths, moneylenderRate, selectedLoan]);

  const filteredSchemes = useMemo(() => {
    return GOVERNMENT_SCHEMES.filter(
      (s) => schemeCategory === 'All' || s.category === schemeCategory
    );
  }, [schemeCategory]);

  const filteredLoans = useMemo(() => {
    return AGRI_LOAN_OPTIONS.filter(
      (l) => lenderFilter === 'All' || l.lenderType === lenderFilter
    );
  }, [lenderFilter]);

  return (
    <div className="space-y-8">
      {/* Header + Segmented View Selector */}
      <section className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-stone-900">
              {uiLang === 'ta'
                ? 'அரசு வேளாண் திட்டங்கள் & குறைந்த வட்டி கடன் வழிகாட்டி'
                : 'Government Schemes, Low-Interest Loans & Financial Planner'}
            </h1>
            <p className="text-sm text-stone-600 mt-1 max-w-2xl">
              {uiLang === 'ta'
                ? 'அதிக வட்டி கடன் வலையில் சிக்காமல், 0%–4% அரசு கூட்டுறவு கடன், மானியத் திட்டங்கள் மற்றும் குறைந்த வட்டி தனியார் வேளாண் கடன்களை ஒப்பிடுங்கள்.'
                : 'Protect your farm from high-interest informal debt: discover Central & Tamil Nadu subsidies, 0%–4% crop loans, and lowest-rate private bank agricultural loans.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg w-fit shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('schemes')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'schemes'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Government Schemes ({GOVERNMENT_SCHEMES.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('loans')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'loans'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Low-Interest Loans ({AGRI_LOAN_OPTIONS.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('planner')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'planner'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Debt & EMI Planner
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: Government Schemes */}
      {subTab === 'schemes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg w-fit">
            {['All', 'Income Support', 'Insurance', 'Irrigation', 'Credit', 'Market'].map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSchemeCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    schemeCategory === cat
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredSchemes.map((scheme) => (
              <article
                key={scheme.id}
                className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs text-stone-500 flex items-center gap-2">
                    <span className="font-medium text-emerald-800">{scheme.authority}</span>
                    <span aria-hidden="true">·</span>
                    <span>{scheme.category}</span>
                  </div>

                  <h2 className="font-display text-lg font-semibold text-stone-900 mt-2">
                    {scheme.name}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">{scheme.tamilName}</p>

                  <p className="text-sm font-semibold text-emerald-900 mt-3">
                    {scheme.benefitHeadline}
                  </p>
                  <p className="text-sm text-stone-600 mt-1 leading-relaxed">
                    {scheme.subsidyOrGrant}
                  </p>

                  <div className="mt-4 pt-4 border-t border-stone-200/80 space-y-2 text-xs text-stone-700">
                    <p>
                      <span className="font-semibold text-stone-900">Eligibility:</span>{' '}
                      {scheme.eligibility}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">How to Apply:</span>{' '}
                      {scheme.howToApply}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">Documents:</span>{' '}
                      {scheme.documentsNeeded.join(' · ')}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Low-Interest Cooperative, Public & Private Agri Loans */}
      {subTab === 'loans' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg w-fit">
              {['All', 'Cooperative', 'Public Bank', 'Private Bank'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setLenderFilter(type)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    lenderFilter === type
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
            <p className="text-xs text-stone-600">
              Sorted from lowest annual interest rate (0.0% p.a. to 9.35% p.a.)
            </p>
          </div>

          <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-xs text-stone-500">
                    <th className="py-3.5 px-5 font-medium">Lender & Loan Program</th>
                    <th className="py-3.5 px-4 font-medium">Type</th>
                    <th className="py-3.5 px-4 font-medium text-right">Interest (p.a.)</th>
                    <th className="py-3.5 px-4 font-medium text-right">Max Limit</th>
                    <th className="py-3.5 px-4 font-medium">Collateral-Free</th>
                    <th className="py-3.5 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/80 text-sm">
                  {filteredLoans.map((loan) => (
                    <tr key={loan.id} className="hover:bg-stone-50/70">
                      <td className="py-4 px-5">
                        <p className="font-semibold text-stone-900">{loan.lenderName}</p>
                        <p className="text-xs text-stone-700 mt-0.5">{loan.schemeName}</p>
                        <p className="text-xs text-stone-500 mt-1">{loan.effectiveRateNote}</p>
                      </td>
                      <td className="py-4 px-4 text-xs text-stone-700 whitespace-nowrap">
                        {loan.lenderType}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-emerald-800 whitespace-nowrap">
                        {loan.interestRateAnnual.toFixed(2)}%
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-stone-800 whitespace-nowrap">
                        ₹{loan.maxAmountLakhs}L
                      </td>
                      <td className="py-4 px-4 text-xs text-stone-600 whitespace-nowrap">
                        {loan.collateralThresholdLakhs > 0
                          ? `Up to ₹${loan.collateralThresholdLakhs}L`
                          : 'Gold Pledge'}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLoanId(loan.id);
                            setSubTab('planner');
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-stone-900 hover:bg-stone-800 text-white rounded-md transition-colors"
                        >
                          Simulate EMI
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Interactive Debt Relief & EMI Financial Planner */}
      {subTab === 'planner' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-800" />
              <h2 className="font-display text-lg font-semibold text-stone-900">
                Farm Loan & Debt Escape Calculator
              </h2>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-stone-700">Loan Amount Needed</label>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  ₹{loanPrincipal.toLocaleString('en-IN')}
                </span>
              </div>
              <input
                type="range"
                min={25000}
                max={1000000}
                step={25000}
                value={loanPrincipal}
                onChange={(e) => setLoanPrincipal(Number(e.target.value))}
                className="w-full accent-emerald-800"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-stone-700">Repayment Period</label>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {tenureMonths} months
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={60}
                step={6}
                value={tenureMonths}
                onChange={(e) => setTenureMonths(Number(e.target.value))}
                className="w-full accent-emerald-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Select Recommended Agri Loan
              </label>
              <select
                value={selectedLoanId}
                onChange={(e) => setSelectedLoanId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
              >
                {AGRI_LOAN_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lenderName} — {l.interestRateAnnual}% ({l.lenderType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label className="font-medium text-stone-700">
                  Compare vs Informal Moneylender Rate
                </label>
                <span className="font-mono tabular-nums font-semibold text-red-700">
                  {moneylenderRate}% p.a.
                </span>
              </div>
              <input
                type="range"
                min={18}
                max={48}
                step={2}
                value={moneylenderRate}
                onChange={(e) => setMoneylenderRate(Number(e.target.value))}
                className="w-full accent-red-700"
              />
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="pb-5 border-b border-stone-200/80">
                <p className="text-xs text-stone-500">
                  Total Interest Saved by Choosing {selectedLoan.lenderName}
                </p>
                <p className="font-mono tabular-nums text-4xl font-bold text-emerald-800 mt-1.5">
                  ₹{comparison.totalSavings.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-stone-600 mt-1">
                  Compared against informal village moneylender debt at {moneylenderRate}% p.a. over{' '}
                  {tenureMonths} months.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6">
                <div>
                  <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    {selectedLoan.lenderName} ({selectedLoan.interestRateAnnual}%)
                  </p>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-stone-600">Monthly EMI:</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        ₹{comparison.formalEmi.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Total Interest:</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-800">
                        ₹{comparison.formalInterest.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Total Repayment:</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        ₹{comparison.formalTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-red-700 flex items-center gap-1.5">
                    <Landmark className="w-4 h-4" />
                    Informal Moneylender ({moneylenderRate}%)
                  </p>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-stone-600">Monthly Burden:</span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        ₹{comparison.informalEmi.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Total Interest:</span>
                      <span className="font-mono tabular-nums font-semibold text-red-700">
                        ₹{comparison.informalInterest.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Best Use:</span>
                      <span className="text-xs text-stone-600 text-right max-w-[160px]">
                        Avoid — switch to PACCS / KCC
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-stone-200/80 text-xs text-stone-600 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
              <span>
                Tip: Repaying your Kisan Credit Card (KCC) or Tamil Nadu PACCS crop loan within 12
                months unlocks the 3%–7% government interest subvention, bringing net interest down
                to 0%–4%.
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

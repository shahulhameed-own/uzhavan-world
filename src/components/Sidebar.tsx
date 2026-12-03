import React from 'react';
import {
  CloudRain,
  Cpu,
  Sprout,
  Store,
  Tractor,
  Landmark,
  Droplets,
  LogIn,
  LogOut,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { FarmerProfile, NavTab, UiLang } from '../types';
import { UI_COPY } from '../i18n';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  uiLang: UiLang;
  onChangeUiLang: (lang: UiLang) => void;
  profile: FarmerProfile;
  authUser: User | null;
  authLoading: boolean;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_GROUPS: Array<{
  groupKey: 'natural' | 'economic' | 'technical';
  items: Array<{ id: NavTab; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    groupKey: 'natural',
    items: [
      { id: 'weather', icon: CloudRain },
      { id: 'hardware', icon: Cpu },
    ],
  },
  {
    groupKey: 'economic',
    items: [
      { id: 'network', icon: Sprout },
      { id: 'marketplace', icon: Store },
      { id: 'equipment', icon: Tractor },
      { id: 'finance', icon: Landmark },
    ],
  },
  {
    groupKey: 'technical',
    items: [{ id: 'irrigation', icon: Droplets }],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  uiLang,
  onChangeUiLang,
  profile,
  authUser,
  authLoading,
  onSignInGoogle,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const copy = UI_COPY[uiLang];

  const content = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-stone-200 overflow-y-auto">
      <div className="p-5">
        <div className="flex items-center justify-between pb-4 border-b border-stone-200">
          <button
            type="button"
            onClick={() => {
              onSelectTab('weather');
              onCloseMobile();
            }}
            className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            <span className="font-display text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap block">
              {copy.brand}
            </span>
            <span className="text-xs text-stone-500 block mt-0.5">
              {uiLang === 'ta' ? 'விவசாயிகள் உதவி தளம்' : 'Simple Farmer Helper'}
            </span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-2 text-stone-500 hover:text-stone-900 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Easy Language Switch at Top for Low-Educated Farmers */}
        <div className="mt-4">
          <span className="block text-xs font-medium text-stone-600 mb-1.5">
            {uiLang === 'ta' ? 'மொழி தேர்வு / Choose Language' : 'Choose Language / மொழி'}
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeUiLang('ta')}
              className={`min-h-[42px] px-3 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                uiLang === 'ta'
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              தமிழ்
            </button>
            <button
              type="button"
              onClick={() => onChangeUiLang('en')}
              className={`min-h-[42px] px-3 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                uiLang === 'en'
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:text-stone-950'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <nav className="mt-5 space-y-5" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupKey}>
              <p className="px-3 mb-1.5 text-xs font-medium text-stone-500">
                {copy.sectionHeaders[group.groupKey]}
              </p>
              <div className="space-y-1">
                {group.items.map(({ id, icon: Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onSelectTab(id);
                        onCloseMobile();
                      }}
                      className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                        isActive
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-800 hover:bg-stone-100 hover:text-stone-950'
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 shrink-0 ${
                          isActive ? 'text-emerald-200' : 'text-emerald-800'
                        }`}
                      />
                      <span className="truncate">{copy.nav[id]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Farmer Authentication & Cloud Sync Footer */}
      <div className="p-5 border-t border-stone-200 space-y-3 bg-[#F6F7F4]/60">
        <div>
          <p className="text-sm font-bold text-stone-900 truncate">{profile.name}</p>
          <p className="text-xs text-stone-600 mt-0.5 truncate">
            {profile.village} · {profile.district}
          </p>
          <p className="text-xs text-stone-500 mt-0.5 truncate">
            {profile.cropType} · <span className="font-mono tabular-nums">{profile.farmAreaAcres}</span>{' '}
            {copy.labels.acres}
          </p>
        </div>

        {authUser ? (
          <div className="pt-2 border-t border-stone-200/80 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {uiLang === 'ta' ? 'கிளவுட் கணக்கு இணைந்தது' : 'Cloud Account Connected'}
              </span>
            </div>
            <p className="text-[11px] text-stone-500 truncate">{authUser.email}</p>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              {uiLang === 'ta' ? 'வெளியேறு (Sign Out)' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <div className="pt-2 border-t border-stone-200/80 space-y-2">
            <p className="text-xs text-stone-600 leading-snug">
              {uiLang === 'ta'
                ? 'உங்கள் வயல் விவரம் & SMS எச்சரிக்கைகளை சேமிக்க உள்நுழையவும்:'
                : 'Sign in to save your farm profile & real-time SMS alerts in the cloud:'}
            </p>
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignInGoogle}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg transition-colors"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              {authLoading
                ? uiLang === 'ta'
                  ? 'இணைக்கிறது...'
                  : 'Signing in...'
                : uiLang === 'ta'
                  ? 'கூகுள் கணக்கில் உள்நுழைக'
                  : 'Farmer Google Sign-In'}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[272px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-stone-950/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[285px] max-w-[85vw] h-full z-10">{content}</aside>
        </div>
      )}
    </>
  );
};

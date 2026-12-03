import type { NavTab, UiLang } from './types';

export interface UiDictionary {
  brand: string;
  nav: Record<NavTab, string>;
  navSubtitle: Record<NavTab, string>;
  sectionHeaders: {
    natural: string;
    economic: string;
    technical: string;
  };
  actions: {
    runRiskScan: string;
    connectHardware: string;
    updateBio: string;
    listHarvest: string;
    shareEquipment: string;
    planLoan: string;
    askAssistant: string;
  };
  labels: {
    district: string;
    crop: string;
    soil: string;
    growthStage: string;
    sowingDate: string;
    farmArea: string;
    acres: string;
    language: string;
    aiLanguage: string;
  };
}

export const UI_COPY: Record<UiLang, UiDictionary> = {
  en: {
    brand: 'Uzhavan World',
    nav: {
      weather: 'Weather & Risk',
      hardware: 'Hardware & Sensors',
      network: 'Crop Network & Prices',
      marketplace: 'Direct Marketplace',
      equipment: 'Shared Equipment',
      finance: 'Loans & Schemes',
      irrigation: 'Smart Irrigation & AI',
    },
    navSubtitle: {
      weather: 'Rainfall, flood, drought, heat & pest risk intelligence',
      hardware: 'Live field sensors fused with Open-Meteo disaster prediction',
      network: 'Tamil Nadu farmer sowing coordination & AI price forecast',
      marketplace: 'Direct farmer-to-customer sales with zero middlemen',
      equipment: 'Rent tractors, harvesters & drones without high capital',
      finance: 'Government agricultural schemes & low-interest loans',
      irrigation: 'Automated soil moisture valve control & AI farming advisor',
    },
    sectionHeaders: {
      natural: 'Natural Protection',
      economic: 'Economic & Market',
      technical: 'Smart Farm Tech',
    },
    actions: {
      runRiskScan: 'Analyze Fused Risks',
      connectHardware: 'Refresh Open-Meteo',
      updateBio: 'Update Sowing Bio',
      listHarvest: 'Sell Direct Harvest',
      shareEquipment: 'List Equipment',
      planLoan: 'Calculate EMI Savings',
      askAssistant: 'Ask Uzhavan AI',
    },
    labels: {
      district: 'District',
      crop: 'Active Crop',
      soil: 'Soil Type',
      growthStage: 'Growth Stage',
      sowingDate: 'Sowing Date',
      farmArea: 'Farm Size',
      acres: 'acres',
      language: 'Interface',
      aiLanguage: 'Alert Language',
    },
  },
  ta: {
    brand: 'உழவன் உலகம்',
    nav: {
      weather: 'வானிலை & அபாய எச்சரிக்கை',
      hardware: 'வயல் சென்சார்கள் & பேரிடர்',
      network: 'பயிர் வலை & விலை கணிப்பு',
      marketplace: 'நேரடி விற்பனை சந்தை',
      equipment: 'பகிர்வு வேளாண் கருவிகள்',
      finance: 'கடன் & அரசு திட்டங்கள்',
      irrigation: 'நுண்ணீர் பாசனம் & AI',
    },
    navSubtitle: {
      weather: 'மழை, வெள்ளம், வறட்சி, வெப்பம் மற்றும் பூச்சி தாக்குதல் எச்சரிக்கை',
      hardware: 'நேரடி வயல் சென்சார் & Open-Meteo இணைந்த பேரிடர் கணிப்பு',
      network: 'தமிழ்நாடு விவசாயிகள் பயிர் விதைப்பு வரைபடம் & AI விலை கணிப்பு',
      marketplace: 'இடைத்தரகர் இன்றி விவசாயியிடமிருந்து நுகர்வோருக்கு நேரடி விற்பனை',
      equipment: 'அதிக முதலீடு இன்றி டிராக்டர், அறுவடை இயந்திரம் வாடகைக்கு',
      finance: 'அரசு வேளாண் மானிய திட்டங்கள் & குறைந்த வட்டி கடன்கள்',
      irrigation: 'மண் ஈரப்பதம் தானியங்கி நீர் பாசனம் & AI வேளாண் ஆலோசகர்',
    },
    sectionHeaders: {
      natural: 'இயற்கை பாதுகாப்பு',
      economic: 'பொருளாதாரம் & சந்தை',
      technical: 'நவீன வேளாண்மை',
    },
    actions: {
      runRiskScan: 'AI பேரிடர் ஆய்வு',
      connectHardware: 'Open-Meteo புதுப்பி',
      updateBio: 'விதைப்பு விவரம் சேர்',
      listHarvest: 'விளைபொருள் விற்பனை',
      shareEquipment: 'கருவி பதிவிடு',
      planLoan: 'வட்டி சேமிப்பு கணக்கிடு',
      askAssistant: 'AI ஆலோசனை கேள்',
    },
    labels: {
      district: 'மாவட்டம்',
      crop: 'தற்போதைய பயிர்',
      soil: 'மண் வகை',
      growthStage: 'வளர்ச்சி நிலை',
      sowingDate: 'விதைத்த தேதி',
      farmArea: 'நில அளவு',
      acres: 'ஏக்கர்',
      language: 'மொழி',
      aiLanguage: 'எச்சரிக்கை மொழி',
    },
  },
};

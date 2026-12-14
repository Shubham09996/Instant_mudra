import React from 'react';

/**
 * Normalizes bank name and IFSC code to identify the bank entity
 */
export function identifyBank(bankName = '', ifscCode = '') {
  const name = String(bankName || '').toLowerCase().trim();
  const ifsc = String(ifscCode || '').toUpperCase().trim();

  // 1. Check by IFSC prefix
  if (ifsc.startsWith('HDFC')) return 'HDFC';
  if (ifsc.startsWith('SBIN')) return 'SBI';
  if (ifsc.startsWith('ICIC')) return 'ICICI';
  if (ifsc.startsWith('UTIB') || ifsc.startsWith('AXIS')) return 'AXIS';
  if (ifsc.startsWith('KKBK')) return 'KOTAK';
  if (ifsc.startsWith('PUNB')) return 'PNB';
  if (ifsc.startsWith('BARB')) return 'BOB';
  if (ifsc.startsWith('CNRB')) return 'CANARA';
  if (ifsc.startsWith('UBIN')) return 'UNION';
  if (ifsc.startsWith('IDFB')) return 'IDFC';
  if (ifsc.startsWith('YESB')) return 'YES';
  if (ifsc.startsWith('INDB')) return 'INDUSIND';
  if (ifsc.startsWith('FDRL')) return 'FEDERAL';
  if (ifsc.startsWith('BKID')) return 'BOI';
  if (ifsc.startsWith('CBIN')) return 'CBI';
  if (ifsc.startsWith('IDIB')) return 'INDIAN';
  if (ifsc.startsWith('IOBA')) return 'IOB';
  if (ifsc.startsWith('UCOB')) return 'UCO';
  if (ifsc.startsWith('MAHB')) return 'MAHABANK';
  if (ifsc.startsWith('PSIB')) return 'PSB';
  if (ifsc.startsWith('BAND')) return 'BANDHAN';
  if (ifsc.startsWith('RBLN')) return 'RBL';
  if (ifsc.startsWith('AUBL')) return 'AU';
  if (ifsc.startsWith('PYTM')) return 'PAYTM';
  if (ifsc.startsWith('AIRP')) return 'AIRTEL';
  if (ifsc.startsWith('IPOS')) return 'IPPB';

  // 2. Check by Bank Name keywords
  if (name.includes('hdfc')) return 'HDFC';
  if (name.includes('state bank') || name.includes('sbi')) return 'SBI';
  if (name.includes('icici')) return 'ICICI';
  if (name.includes('axis')) return 'AXIS';
  if (name.includes('kotak')) return 'KOTAK';
  if (name.includes('punjab national') || name.includes('pnb')) return 'PNB';
  if (name.includes('baroda') || name.includes('bob')) return 'BOB';
  if (name.includes('canara')) return 'CANARA';
  if (name.includes('union bank')) return 'UNION';
  if (name.includes('idfc')) return 'IDFC';
  if (name.includes('yes bank') || name === 'yes') return 'YES';
  if (name.includes('indusind')) return 'INDUSIND';
  if (name.includes('federal')) return 'FEDERAL';
  if (name.includes('bank of india') || name === 'boi') return 'BOI';
  if (name.includes('central bank')) return 'CBI';
  if (name.includes('indian overseas')) return 'IOB';
  if (name.includes('indian bank')) return 'INDIAN';
  if (name.includes('uco')) return 'UCO';
  if (name.includes('maharashtra')) return 'MAHABANK';
  if (name.includes('punjab & sind') || name.includes('punjab and sind')) return 'PSB';
  if (name.includes('bandhan')) return 'BANDHAN';
  if (name.includes('rbl') || name.includes('ratnakar')) return 'RBL';
  if (name.includes('au small') || name.includes('au bank')) return 'AU';
  if (name.includes('paytm')) return 'PAYTM';
  if (name.includes('airtel')) return 'AIRTEL';
  if (name.includes('post payment') || name.includes('ippb')) return 'IPPB';

  return 'OTHER';
}

/**
 * Bank Metadata Config
 */
export const BANK_CONFIG = {
  HDFC: {
    code: 'HDFC',
    name: 'HDFC Bank',
    shortName: 'HDFC',
    bgColor: '#004c8f',
    textColor: '#ffffff',
    accentColor: '#ed232a',
    cardGradient: 'from-[#002f6c] to-[#004c8f]'
  },
  SBI: {
    code: 'SBI',
    name: 'State Bank of India',
    shortName: 'SBI',
    bgColor: '#280071',
    textColor: '#ffffff',
    accentColor: '#0080c6',
    cardGradient: 'from-[#1a004b] to-[#0080c6]'
  },
  ICICI: {
    code: 'ICICI',
    name: 'ICICI Bank',
    shortName: 'ICICI',
    bgColor: '#a01f24',
    textColor: '#ffffff',
    accentColor: '#f58220',
    cardGradient: 'from-[#7c1418] to-[#f58220]'
  },
  AXIS: {
    code: 'AXIS',
    name: 'Axis Bank',
    shortName: 'Axis Bank',
    bgColor: '#97144d',
    textColor: '#ffffff',
    accentColor: '#ae1c59',
    cardGradient: 'from-[#6e0b36] to-[#97144d]'
  },
  KOTAK: {
    code: 'KOTAK',
    name: 'Kotak Mahindra Bank',
    shortName: 'Kotak',
    bgColor: '#da251d',
    textColor: '#ffffff',
    accentColor: '#0a2e6f',
    cardGradient: 'from-[#a1150f] to-[#da251d]'
  },
  PNB: {
    code: 'PNB',
    name: 'Punjab National Bank',
    shortName: 'PNB',
    bgColor: '#9c1c38',
    textColor: '#ffffff',
    accentColor: '#fdb913',
    cardGradient: 'from-[#6d1024] to-[#9c1c38]'
  },
  BOB: {
    code: 'BOB',
    name: 'Bank of Baroda',
    shortName: 'Baroda',
    bgColor: '#f26522',
    textColor: '#ffffff',
    accentColor: '#0b2b68',
    cardGradient: 'from-[#d04b0d] to-[#f26522]'
  },
  CANARA: {
    code: 'CANARA',
    name: 'Canara Bank',
    shortName: 'Canara',
    bgColor: '#0090d0',
    textColor: '#ffffff',
    accentColor: '#fdb813',
    cardGradient: 'from-[#006ca0] to-[#0090d0]'
  },
  UNION: {
    code: 'UNION',
    name: 'Union Bank of India',
    shortName: 'Union Bank',
    bgColor: '#004b87',
    textColor: '#ffffff',
    accentColor: '#ed1c24',
    cardGradient: 'from-[#003460] to-[#004b87]'
  },
  IDFC: {
    code: 'IDFC',
    name: 'IDFC FIRST Bank',
    shortName: 'IDFC FIRST',
    bgColor: '#9d1d27',
    textColor: '#ffffff',
    accentColor: '#ffffff',
    cardGradient: 'from-[#73121a] to-[#9d1d27]'
  },
  YES: {
    code: 'YES',
    name: 'YES Bank',
    shortName: 'YES Bank',
    bgColor: '#003366',
    textColor: '#ffffff',
    accentColor: '#cc0000',
    cardGradient: 'from-[#002244] to-[#003366]'
  },
  INDUSIND: {
    code: 'INDUSIND',
    name: 'IndusInd Bank',
    shortName: 'IndusInd',
    bgColor: '#831619',
    textColor: '#ffffff',
    accentColor: '#d69e2e',
    cardGradient: 'from-[#5a0c0e] to-[#831619]'
  },
  FEDERAL: {
    code: 'FEDERAL',
    name: 'Federal Bank',
    shortName: 'Federal',
    bgColor: '#003974',
    textColor: '#ffffff',
    accentColor: '#fdb813',
    cardGradient: 'from-[#002246] to-[#003974]'
  },
  BOI: {
    code: 'BOI',
    name: 'Bank of India',
    shortName: 'BOI',
    bgColor: '#00539b',
    textColor: '#ffffff',
    accentColor: '#f37023',
    cardGradient: 'from-[#003768] to-[#00539b]'
  },
  CBI: {
    code: 'CBI',
    name: 'Central Bank of India',
    shortName: 'Central Bank',
    bgColor: '#00508a',
    textColor: '#ffffff',
    accentColor: '#e41b13',
    cardGradient: 'from-[#003660] to-[#00508a]'
  },
  INDIAN: {
    code: 'INDIAN',
    name: 'Indian Bank',
    shortName: 'Indian Bank',
    bgColor: '#0054a6',
    textColor: '#ffffff',
    accentColor: '#ed1c24',
    cardGradient: 'from-[#003870] to-[#0054a6]'
  },
  IOB: {
    code: 'IOB',
    name: 'Indian Overseas Bank',
    shortName: 'IOB',
    bgColor: '#00539f',
    textColor: '#ffffff',
    accentColor: '#ee3124',
    cardGradient: 'from-[#00376d] to-[#00539f]'
  },
  UCO: {
    code: 'UCO',
    name: 'UCO Bank',
    shortName: 'UCO Bank',
    bgColor: '#00488f',
    textColor: '#ffffff',
    accentColor: '#fab019',
    cardGradient: 'from-[#002f61] to-[#00488f]'
  },
  MAHABANK: {
    code: 'MAHABANK',
    name: 'Bank of Maharashtra',
    shortName: 'MahaBank',
    bgColor: '#0054a6',
    textColor: '#ffffff',
    accentColor: '#fdb813',
    cardGradient: 'from-[#003770] to-[#0054a6]'
  },
  PSB: {
    code: 'PSB',
    name: 'Punjab & Sind Bank',
    shortName: 'PSB',
    bgColor: '#f37023',
    textColor: '#ffffff',
    accentColor: '#0054a6',
    cardGradient: 'from-[#c25010] to-[#f37023]'
  },
  BANDHAN: {
    code: 'BANDHAN',
    name: 'Bandhan Bank',
    shortName: 'Bandhan',
    bgColor: '#c8102e',
    textColor: '#ffffff',
    accentColor: '#002d72',
    cardGradient: 'from-[#91071c] to-[#c8102e]'
  },
  RBL: {
    code: 'RBL',
    name: 'RBL Bank',
    shortName: 'RBL',
    bgColor: '#003865',
    textColor: '#ffffff',
    accentColor: '#dc241f',
    cardGradient: 'from-[#002240] to-[#003865]'
  },
  AU: {
    code: 'AU',
    name: 'AU Small Finance Bank',
    shortName: 'AU Bank',
    bgColor: '#6c205f',
    textColor: '#ffffff',
    accentColor: '#f37021',
    cardGradient: 'from-[#46123d] to-[#6c205f]'
  },
  PAYTM: {
    code: 'PAYTM',
    name: 'Paytm Payments Bank',
    shortName: 'Paytm',
    bgColor: '#002970',
    textColor: '#ffffff',
    accentColor: '#00baee',
    cardGradient: 'from-[#001740] to-[#002970]'
  },
  AIRTEL: {
    code: 'AIRTEL',
    name: 'Airtel Payments Bank',
    shortName: 'Airtel Bank',
    bgColor: '#e40000',
    textColor: '#ffffff',
    accentColor: '#ffffff',
    cardGradient: 'from-[#a10000] to-[#e40000]'
  },
  IPPB: {
    code: 'IPPB',
    name: 'India Post Payments Bank',
    shortName: 'IPPB',
    bgColor: '#d2232a',
    textColor: '#ffffff',
    accentColor: '#005baa',
    cardGradient: 'from-[#961217] to-[#d2232a]'
  },
  OTHER: {
    code: 'BANK',
    name: 'Verified Bank',
    shortName: 'Bank',
    bgColor: '#0f172a',
    textColor: '#ffffff',
    accentColor: '#3b82f6',
    cardGradient: 'from-[#0f172a] to-[#334155]'
  }
};

/**
 * Dedicated SVG Vector Icons for Banks
 */
function BankSvg({ bankKey, className = "w-full h-full" }) {
  switch (bankKey) {
    case 'HDFC':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#004c8f" />
          <rect x="18" y="18" width="64" height="64" rx="4" fill="#004c8f" stroke="#ed232a" strokeWidth="6" />
          <rect x="36" y="10" width="28" height="80" fill="#004c8f" />
          <rect x="10" y="36" width="80" height="28" fill="#004c8f" />
          <rect x="38" y="38" width="24" height="24" fill="#ed232a" rx="2" />
        </svg>
      );
    case 'SBI':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <circle cx="50" cy="50" r="48" fill="#0080c6" />
          <circle cx="50" cy="40" r="18" fill="#ffffff" />
          <rect x="44" y="40" width="12" height="42" fill="#ffffff" />
        </svg>
      );
    case 'ICICI':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#a01f24" />
          <circle cx="50" cy="50" r="38" stroke="#f58220" strokeWidth="8" />
          <circle cx="50" cy="30" r="7" fill="#f58220" />
          <path d="M44 44h12v30H44z" fill="#f58220" rx="2" />
        </svg>
      );
    case 'AXIS':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#97144d" />
          <path d="M50 18L18 80h24l16-32 8 16 16-16-16-30H50z" fill="#ffffff" />
        </svg>
      );
    case 'KOTAK':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#da251d" />
          <path d="M22 50c0-14 12-22 24-22s18 10 26 22c8 12 14 22 26 22s24-8 24-22-12-22-24-22-18 10-26 22c-8 12-14 22-26 22s-24-8-24-22z" stroke="#ffffff" strokeWidth="8" fill="none" transform="scale(0.68) translate(14, 18)" />
        </svg>
      );
    case 'PNB':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <circle cx="50" cy="50" r="48" fill="#9c1c38" />
          <circle cx="50" cy="50" r="34" stroke="#fdb913" strokeWidth="7" fill="none" />
          <path d="M38 32h14c8 0 14 5 14 12s-6 12-14 12H46v16H38V32zm8 16h6c4 0 6-2 6-4s-2-4-6-4h-6v8z" fill="#ffffff" />
        </svg>
      );
    case 'BOB':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#f26522" />
          <circle cx="50" cy="50" r="34" stroke="#ffffff" strokeWidth="7" fill="none" />
          <path d="M36 32h16c6 0 10 3 10 8 0 3-2 6-5 7 4 1 7 5 7 9 0 6-5 10-12 10H36V32zm8 14h7c2 0 4-1 4-3s-2-3-4-3h-7v6zm0 12h8c3 0 5-1 5-3s-2-3-5-3h-8v6z" fill="#ffffff" />
        </svg>
      );
    case 'CANARA':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#0090d0" />
          <polygon points="50,20 80,75 20,75" fill="#fdb813" />
          <polygon points="50,38 72,75 28,75" fill="#0090d0" />
          <polygon points="50,52 64,75 36,75" fill="#ffffff" />
        </svg>
      );
    case 'UNION':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#004b87" />
          <path d="M30 25v30c0 12 8 20 20 20s20-8 20-20V25h-10v30c0 6-4 10-10 10s-10-4-10-10V25H30z" fill="#ed1c24" />
        </svg>
      );
    case 'IDFC':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#9d1d27" />
          <rect x="24" y="24" width="22" height="22" rx="3" fill="#ffffff" />
          <rect x="54" y="24" width="22" height="22" rx="3" fill="#ffffff" />
          <rect x="24" y="54" width="22" height="22" rx="3" fill="#ffffff" />
          <rect x="54" y="54" width="22" height="22" rx="3" fill="#fdb813" />
        </svg>
      );
    case 'YES':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#003366" />
          <path d="M28 50l14 14 30-30" stroke="#cc0000" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M28 46l14 14 30-30" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'INDUSIND':
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#831619" />
          <path d="M26 65c6-14 18-24 34-24 14 0 24 8 28 20H72c-4-6-10-10-18-10-10 0-18 6-22 14h-6z" fill="#d69e2e" />
          <circle cx="44" cy="34" r="6" fill="#ffffff" />
        </svg>
      );
    default:
      // Generic Stylized Bank Landmark Icon
      return (
        <svg viewBox="0 0 100 100" className={className} fill="none">
          <rect width="100" height="100" rx="16" fill="#0f172a" />
          <polygon points="50,18 82,34 18,34" fill="#38bdf8" />
          <rect x="22" y="38" width="10" height="32" rx="2" fill="#ffffff" />
          <rect x="38" y="38" width="10" height="32" rx="2" fill="#ffffff" />
          <rect x="54" y="38" width="10" height="32" rx="2" fill="#ffffff" />
          <rect x="70" y="38" width="10" height="32" rx="2" fill="#ffffff" />
          <rect x="14" y="74" width="72" height="10" rx="2" fill="#38bdf8" />
        </svg>
      );
  }
}

/**
 * Main BankLogo Component
 * 
 * Props:
 * - bankName: string (e.g. "HDFC Bank", "State Bank of India")
 * - ifscCode: string (e.g. "HDFC0001234", "SBIN0002134")
 * - variant: 'card-badge' | 'icon' | 'watermark' | 'pill' | 'full'
 * - className: custom Tailwind classes
 */
export default function BankLogo({
  bankName = '',
  ifscCode = '',
  variant = 'card-badge',
  className = ''
}) {
  const bankKey = identifyBank(bankName, ifscCode);
  const config = BANK_CONFIG[bankKey] || BANK_CONFIG.OTHER;
  const displayName = bankName || config.name;

  // 1. Variant: Card Top-Right Badge (for Physical Debit/Credit Card)
  if (variant === 'card-badge') {
    return (
      <div 
        className={`flex items-center gap-2 bg-white/95 text-slate-900 px-3 py-1.5 rounded-xl shadow-lg border border-white/40 backdrop-blur-md transition-all ${className}`}
        title={`${displayName} (${ifscCode || ''})`}
      >
        <div className="w-5 h-5 shrink-0 rounded-md overflow-hidden shadow-xs">
          <BankSvg bankKey={bankKey} />
        </div>
        <div className="flex flex-col text-left">
          <span className="text-[11px] font-black uppercase tracking-tight text-slate-900 leading-tight font-display">
            {config.shortName}
          </span>
          {config.code !== 'OTHER' && (
            <span className="text-[7.5px] font-bold uppercase tracking-widest text-slate-500 font-mono -mt-0.5">
              BANK
            </span>
          )}
        </div>
      </div>
    );
  }

  // 2. Variant: Small Circular/Square Icon (for tables, lists, subtitle)
  if (variant === 'icon') {
    return (
      <div 
        className={`w-6 h-6 shrink-0 rounded-lg overflow-hidden shadow-sm inline-flex items-center justify-center border border-white/20 ${className}`}
        title={`${displayName}`}
      >
        <BankSvg bankKey={bankKey} />
      </div>
    );
  }

  // 3. Variant: Watermark in background of card
  if (variant === 'watermark') {
    return (
      <div className={`pointer-events-none opacity-20 select-none overflow-hidden ${className}`}>
        <div className="w-16 h-16 transform -rotate-12 filter grayscale contrast-200">
          <BankSvg bankKey={bankKey} />
        </div>
      </div>
    );
  }

  // 4. Variant: Sleek Pill Badge (Logo + Name + Tag)
  if (variant === 'pill') {
    return (
      <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold ${className}`}>
        <div className="w-4 h-4 rounded overflow-hidden shrink-0">
          <BankSvg bankKey={bankKey} />
        </div>
        <span>{displayName}</span>
      </div>
    );
  }

  // 5. Default Full View
  return (
    <div className={`flex items-center gap-3 p-3 rounded-2xl bg-white border border-slate-200 shadow-xs ${className}`}>
      <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-md">
        <BankSvg bankKey={bankKey} />
      </div>
      <div>
        <h4 className="text-sm font-bold text-slate-900 leading-tight">{displayName}</h4>
        {ifscCode && <p className="text-xs text-slate-500 font-mono mt-0.5">IFSC: {ifscCode}</p>}
      </div>
    </div>
  );
}

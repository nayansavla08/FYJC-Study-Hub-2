import type { SubjectItem } from '../constants/studyData';

export type SubjectLogoKey = SubjectItem['iconKey'] | 'evs' | 'hindi';

interface SubjectLogoProps {
  iconKey: SubjectLogoKey;
  size?: 'sm' | 'md';
}

export default function SubjectLogo({ iconKey, size = 'md' }: SubjectLogoProps) {
  const wrapperSize = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9 xl:w-10 xl:h-10';
  const svgSize = size === 'sm' ? 'w-[22px] h-[22px]' : 'w-[26px] h-[26px] xl:w-[28px] xl:h-[28px]';

  const renderGraphic = () => {
    switch (iconKey) {
      case 'bookkeeping':
        // Ledger Book + Mini Calculator Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            {/* Ledger book */}
            <rect x="4" y="6" width="17" height="24" rx="3" fill="#1D4ED8" />
            <rect x="7" y="6" width="14" height="24" rx="2.5" fill="#3B82F6" />
            <rect x="9.5" y="10" width="9" height="2.2" rx="1" fill="#FEF08A" />
            <rect x="9.5" y="14.5" width="7" height="1.8" rx="0.9" fill="#DBEAFE" />
            <rect x="9.5" y="18.2" width="6" height="1.8" rx="0.9" fill="#DBEAFE" />
            <rect x="9.5" y="21.9" width="7" height="1.8" rx="0.9" fill="#DBEAFE" />
            {/* Mini Calculator */}
            <rect x="17.5" y="13" width="14.5" height="18" rx="3" fill="#0F172A" />
            <rect x="19.5" y="15" width="10.5" height="4.2" rx="1.2" fill="#34D399" />
            <circle cx="21" cy="22" r="1.3" fill="#F8FAFC" />
            <circle cx="24.7" cy="22" r="1.3" fill="#F8FAFC" />
            <circle cx="28.4" cy="22" r="1.3" fill="#FBBF24" />
            <circle cx="21" cy="25.8" r="1.3" fill="#F8FAFC" />
            <circle cx="24.7" cy="25.8" r="1.3" fill="#F8FAFC" />
            <rect x="27.2" y="24.5" width="2.5" height="5" rx="1.1" fill="#F97316" />
            <circle cx="21" cy="29" r="1.2" fill="#F8FAFC" />
            <circle cx="24.7" cy="29" r="1.2" fill="#F8FAFC" />
          </svg>
        );

      case 'economics':
        // Growth Chart + Golden Rupee Coin Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <rect x="5" y="21" width="5" height="10" rx="1.5" fill="#10B981" />
            <rect x="12" y="16" width="5" height="15" rx="1.5" fill="#059669" />
            <rect x="19" y="12" width="5" height="19" rx="1.5" fill="#047857" />
            <path
              d="M6 17L14 11L20 13.5L29 6"
              stroke="#F59E0B"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M24.5 5.5H29.5V10.5"
              stroke="#F59E0B"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="27" cy="25" r="6" fill="#FBBF24" stroke="#B45309" strokeWidth="1.2" />
            <path
              d="M24.8 22.8H29.2M24.8 24.8H29.2M25.8 22.8C27.2 22.8 28 23.6 28 24.5C28 25.5 27 26.2 25.4 26.2L28.5 28.8"
              stroke="#78350F"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );

      case 'ocm':
        // Business Building & Management Network Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            {/* Briefcase / Corporate Tower */}
            <rect x="6" y="13" width="24" height="17" rx="3.5" fill="#7C3AED" />
            <path
              d="M13 13V10.5C13 9.1 14.1 8 15.5 8H20.5C21.9 8 23 9.1 23 10.5V13"
              stroke="#4C1D95"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path d="M6 19.5H30" stroke="#DDD6FE" strokeWidth="1.8" />
            <rect x="15.5" y="17.2" width="5" height="4.6" rx="1.2" fill="#FBBF24" />
            {/* Management nodes */}
            <circle cx="10.5" cy="25" r="2" fill="#34D399" />
            <circle cx="18" cy="25" r="2" fill="#38BDF8" />
            <circle cx="25.5" cy="25" r="2" fill="#FB7185" />
          </svg>
        );

      case 'sp':
        // Executive File / Official Document & Seal Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <path
              d="M8 6.5C8 5.4 8.9 4.5 10 4.5H21L27.5 11V29.5C27.5 30.6 26.6 31.5 25.5 31.5H10C8.9 31.5 8 30.6 8 29.5V6.5Z"
              fill="#FFF7ED"
              stroke="#EA580C"
              strokeWidth="2"
            />
            <path d="M21 4.5V11H27.5" fill="#FDBA74" />
            <rect x="11.5" y="12.5" width="9" height="2" rx="1" fill="#EA580C" />
            <rect x="11.5" y="16.5" width="12.5" height="2" rx="1" fill="#64748B" />
            <rect x="11.5" y="20.5" width="9" height="2" rx="1" fill="#64748B" />
            {/* Official Seal Badge */}
            <circle cx="24" cy="25" r="5" fill="#DC2626" />
            <path d="M22 25L23.5 26.5L26.5 23.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );

      case 'mathematics':
        // Numbers / Pi / Formula Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <rect x="5" y="5" width="12" height="12" rx="2.8" fill="#0891B2" />
            <rect x="19" y="5" width="12" height="12" rx="2.8" fill="#2563EB" />
            <rect x="5" y="19" width="12" height="12" rx="2.8" fill="#F59E0B" />
            <rect x="19" y="19" width="12" height="12" rx="2.8" fill="#10B981" />
            {/* Plus */}
            <path d="M11 8.2V13.8M8.2 11H13.8" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
            {/* Pi symbol */}
            <path d="M21.8 8.8H28.2M23.5 8.8V13.6M26.5 8.8V13.6" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
            {/* Multiply */}
            <path d="M8.7 22.7L13.3 27.3M13.3 22.7L8.7 27.3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
            {/* Equals */}
            <path d="M22.2 23.5H27.8M22.2 26.7H27.8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );

      case 'english':
        // Open Book with A-B-C Alphabet Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <path
              d="M4.5 10C4.5 8.6 5.6 7.5 7 7.5H15.5C16.9 7.5 18 8.6 18 10V28.5C16.5 27.4 14.5 27 12.5 27H7C5.6 27 4.5 25.9 4.5 24.5V10Z"
              fill="#EC4899"
            />
            <path
              d="M31.5 10C31.5 8.6 30.4 7.5 29 7.5H20.5C19.1 7.5 18 8.6 18 10V28.5C19.5 27.4 21.5 27 23.5 27H29C30.4 27 31.5 25.9 31.5 24.5V10Z"
              fill="#BE185D"
            />
            <text
              x="11.2"
              y="19.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              A
            </text>
            <text
              x="24.8"
              y="19.5"
              textAnchor="middle"
              fill="#FDE047"
              fontSize="8.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              B
            </text>
            <path d="M7.5 22.8H14.5M21.5 22.8H28.5" stroke="#FBCFE8" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );

      case 'it':
        // Computer Monitor & Code </> Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <rect x="4" y="6.5" width="28" height="19" rx="3.2" fill="#1E1B4B" stroke="#4F46E5" strokeWidth="1.6" />
            <rect x="6.5" y="9" width="23" height="14" rx="1.8" fill="#0F172A" />
            {/* Code brackets */}
            <path d="M13.5 13L10.2 16L13.5 19" stroke="#38BDF8" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M22.5 13L25.8 16L22.5 19" stroke="#38BDF8" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M19.5 12.2L16.5 19.8" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
            {/* Laptop base */}
            <path d="M2.5 27.5H33.5L31.5 30.5H4.5L2.5 27.5Z" fill="#6366F1" />
            <rect x="14.5" y="25.5" width="7" height="2" rx="1" fill="#4338CA" />
          </svg>
        );

      case 'pe':
        // Sports Runner + Gold Trophy/Medal Icon (High-Contrast on Yellow)
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            {/* Motion track ring */}
            <circle cx="18" cy="18" r="13" fill="#FEF3C7" stroke="#EA580C" strokeWidth="1.8" strokeDasharray="4 2.5" />
            {/* Dynamic Runner */}
            <circle cx="21" cy="10.2" r="2.6" fill="#0F172A" />
            <path
              d="M13.5 15.5L18.5 13.5L22.5 16.5L26 15.2"
              stroke="#EA580C"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M18.5 14L16.5 20.5L21.5 23L20.5 28"
              stroke="#0F172A"
              strokeWidth="2.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M16.5 20.5L12 24.5L9.5 23.2"
              stroke="#2563EB"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Gold Star / Trophy Spark */}
            <circle cx="26.8" cy="24.8" r="3.4" fill="#F59E0B" />
            <path d="M26.8 22.8V26.8M24.8 24.8H28.8" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );

      case 'evs':
        // Eco Leaf & Earth Globe Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <circle cx="16.5" cy="19.5" r="10.5" fill="#0EA5E9" />
            <path
              d="M10.5 14C12.5 13 15 14 15.5 16.5C16 18.5 13.5 20.5 11 21C9 21.4 7.8 23.2 8.8 25C10.8 28 16 29.2 20.5 27.5C22.5 26.8 22 23.5 19.5 22.5C17 21.5 17 18.5 19 17.5C21.5 16.2 24 17 25.5 18.5"
              fill="#34D399"
            />
            {/* Prominent Leaf */}
            <path
              d="M16 18C16 10.5 22.5 6 30.5 6.5C30.5 14.5 26 20 18.5 20C17.2 20 16.4 19.2 16 18Z"
              fill="#16A34A"
            />
            <path d="M17.5 18.5L27 9.5" stroke="#BBF7D0" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        );

      case 'hindi':
        // Hindi Open Book Icon
        return (
          <svg viewBox="0 0 36 36" fill="none" className={svgSize} aria-hidden="true">
            <rect x="6" y="6" width="24" height="24" rx="4" fill="#EA580C" />
            <rect x="9" y="8.5" width="18" height="19" rx="2.5" fill="#FFF7ED" />
            <text
              x="18"
              y="22.5"
              textAnchor="middle"
              fill="#C2410C"
              fontSize="14"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              अ
            </text>
          </svg>
        );
    }
  };

  return (
    <div
      className={`${wrapperSize} rounded-xl bg-white/95 shadow-[0_2px_8px_rgba(15,23,42,0.16)] ring-1 ring-white/50 flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {renderGraphic()}
    </div>
  );
}

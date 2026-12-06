import { useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  BarChart3,
  Trophy,
  ShieldCheck,
  Lock,
  Star,
  GraduationCap,
} from 'lucide-react';

const STUDENT_IMAGE_PATH = '/src/assets/images/fyjc_student_campus_1795869998307.jpg';

function FyjcLogo() {
  return (
    <svg
      viewBox="0 0 116 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-[40px] h-[33px] md:w-[48px] md:h-[40px] lg:w-[58px] lg:h-[48px] shrink-0"
    >
      {/* Graduation Cap */}
      <path
        d="M52 10L20 23L52 36L84 23L52 10Z"
        fill="#FFFFFF"
      />
      <path
        d="M32 29V41C32 45.5 41 50 52 50C63 50 72 45.5 72 41V29L52 37.5L32 29Z"
        fill="#E5ECFF"
      />
      <path
        d="M25 25V41"
        stroke="#FBBF24"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="25" cy="43" r="3" fill="#FBBF24" />
      {/* Gold Star */}
      <path
        d="M88 12L90.4 17.2L96 17.9L91.9 21.8L92.9 27.4L88 24.7L83.1 27.4L84.1 21.8L80 17.9L85.6 17.2L88 12Z"
        fill="#FBBF24"
      />
      {/* FYJC Wordmark */}
      <text
        x="24"
        y="78"
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize="30"
        letterSpacing="1"
      >
        FYJC
      </text>
      {/* Golden Swoosh */}
      <path
        d="M14 78C6 60 12 40 24 30C15 44 13 62 20 75C29 88 60 88 98 68C64 91 25 94 14 78Z"
        fill="#FBBF24"
      />
    </svg>
  );
}

export default function LeftShowcase() {
  const [imageError, setImageError] = useState(false);

  return (
    <section
      aria-label="FYJC Study Hub Overview"
      className="relative w-full md:w-[58%] lg:w-[58%] lg:h-full flex flex-col justify-start md:justify-between px-3.5 py-2.5 md:px-4 md:py-3.5 lg:px-7 xl:px-10 lg:py-4 xl:py-6 text-white overflow-hidden select-none"
      style={{
        background:
          'linear-gradient(135deg, #091652 0%, #162b85 45%, #372999 78%, #572da6 100%)',
      }}
    >
      {/* Soft ambient radial highlights matching reference sky glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full opacity-35 blur-3xl"
        style={{ background: 'radial-gradient(circle, #3b82f6 0%, transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 left-1/3 w-80 h-80 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #f59e0b 0%, transparent 70%)' }}
      />

      {/* Top: FYJC Logo + "FYJC Study Hub" */}
      <div className="relative z-10 flex items-center gap-2.5 md:gap-3 lg:gap-3.5 shrink-0">
        <FyjcLogo />
        <div className="h-6 md:h-7 lg:h-9 w-px bg-white/25" aria-hidden="true" />
        <span className="text-[17px] md:text-[19px] lg:text-2xl xl:text-[26px] font-bold tracking-tight text-white whitespace-nowrap">
          FYJC Study Hub
        </span>
      </div>

      {/* Headline + Subtitle + Quote Box */}
      <div className="relative z-10 mt-1.5 md:mt-2 lg:mt-1.5 xl:mt-2.5 flex flex-col items-start shrink-0">
        <h1 className="font-script text-[24px] md:text-[28px] lg:text-[34px] xl:text-[42px] font-bold leading-none tracking-wide whitespace-nowrap text-white drop-shadow-sm">
          Learn • Prepare •{' '}
          <span className="text-[#FBBF24]">Excel</span>
        </h1>
        {/* Subtle curved underline accent */}
        <svg
          className="w-48 md:w-56 lg:w-64 xl:w-80 h-2 lg:h-2.5 mt-0.5"
          viewBox="0 0 320 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 9C90 2 220 2 316 7"
            stroke="url(#headlineArc)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="headlineArc" x1="4" y1="9" x2="316" y2="7" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F59E0B" />
              <stop offset="0.55" stopColor="#EC4899" />
              <stop offset="1" stopColor="#FBBF24" />
            </linearGradient>
          </defs>
        </svg>

        <p className="font-script text-[18px] md:text-[21px] lg:text-[24px] xl:text-[28px] font-semibold leading-tight mt-0.5 text-white">
          Your Success{' '}
          <span className="text-[#D8B4FE]">Our Mission...</span>
        </p>

        {/* Quote Box (hidden on mobile, shown on tablet & desktop) */}
        <div className="hidden md:block mt-1.5 lg:mt-1.5 xl:mt-2.5 w-full rounded-xl bg-white/10 backdrop-blur-md border border-white/20 px-3 py-1.5 lg:px-3.5 lg:py-2 shadow-sm">
          <p className="text-[11.5px] lg:text-[13px] xl:text-[13.5px] font-medium text-blue-50 leading-snug">
            &ldquo;Every Topper Was Once A Beginner - Start Your Journey Today!&rdquo;
          </p>
        </div>
      </div>

      {/* Middle Showcase: Student Image + Features Grid */}
      <div className="relative z-10 my-2 md:my-2.5 lg:my-2 xl:my-3 flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-2.5 lg:gap-3.5 xl:gap-5 items-center">
        {/* Student Image */}
        <div className="md:col-span-5 lg:col-span-6 h-[220px] md:h-[220px] lg:h-full max-h-[220px] md:max-h-[220px] lg:max-h-[285px] xl:max-h-[360px] w-full flex items-center justify-center">
          <div className="relative h-full w-full max-w-[200px] md:max-w-[210px] lg:max-w-[270px] xl:max-w-[310px] rounded-2xl overflow-hidden border border-white/20 shadow-[0_18px_40px_rgba(6,10,40,0.45)] bg-gradient-to-b from-blue-900/60 to-purple-950/80">
            {!imageError ? (
              <img
                src={STUDENT_IMAGE_PATH}
                alt="Happy Indian college student boy in blue FYJC hoodie holding books in front of college campus at sunrise"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-gradient-to-br from-blue-800/80 to-purple-900/80">
                <GraduationCap className="w-12 h-12 text-[#FBBF24]" />
                <span className="text-sm font-semibold text-white">FYJC Study Hub</span>
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#121e68]/65 to-transparent"
            />
          </div>
        </div>

        {/* Features Grid: 4 in one line on mobile, 2x2 on tablet & desktop */}
        <div className="md:col-span-7 lg:col-span-6 grid grid-cols-4 md:grid-cols-2 gap-1.5 md:gap-2 lg:gap-2.5 xl:gap-3.5">
          <div className="flex flex-col items-center justify-center text-center rounded-xl lg:rounded-2xl bg-[#101e62]/70 backdrop-blur-md border border-white/15 px-1 py-2 md:px-2 md:py-2.5 lg:px-3 lg:py-3.5 xl:py-5 shadow-md">
            <div className="w-7 h-7 md:w-8 md:h-8 lg:w-9 lg:h-9 xl:w-11 xl:h-11 rounded-lg lg:rounded-xl bg-white/10 flex items-center justify-center mb-1 md:mb-1.5 lg:mb-2">
              <BookOpen className="w-3.5 h-3.5 md:w-4 md:h-4 lg:w-5 lg:h-5 xl:w-6 xl:h-6 text-white" />
            </div>
            <span className="text-[10px] md:text-[11px] lg:text-[12.5px] xl:text-[14px] font-semibold text-white leading-tight">
              Study Materials
            </span>
          </div>

          <div className="flex flex-col items-center justify-center text-center rounded-xl lg:rounded-2xl bg-[#101e62]/70 backdrop-blur-md border border-white/15 px-1 py-2 md:px-2 md:py-2.5 lg:px-3 lg:py-3.5 xl:py-5 shadow-md">
            <div className="w-7 h-7 md:w-8 md:h-8 lg:w-9 lg:h-9 xl:w-11 xl:h-11 rounded-lg lg:rounded-xl bg-white/10 flex items-center justify-center mb-1 md:mb-1.5 lg:mb-2">
              <ClipboardCheck className="w-3.5 h-3.5 md:w-4 md:h-4 lg:w-5 lg:h-5 xl:w-6 xl:h-6 text-white" />
            </div>
            <span className="text-[10px] md:text-[11px] lg:text-[12.5px] xl:text-[14px] font-semibold text-white leading-tight">
              Previous Papers
            </span>
          </div>

          <div className="flex flex-col items-center justify-center text-center rounded-xl lg:rounded-2xl bg-[#101e62]/70 backdrop-blur-md border border-white/15 px-1 py-2 md:px-2 md:py-2.5 lg:px-3 lg:py-3.5 xl:py-5 shadow-md">
            <div className="w-7 h-7 md:w-8 md:h-8 lg:w-9 lg:h-9 xl:w-11 xl:h-11 rounded-lg lg:rounded-xl bg-white/10 flex items-center justify-center mb-1 md:mb-1.5 lg:mb-2">
              <BarChart3 className="w-3.5 h-3.5 md:w-4 md:h-4 lg:w-5 lg:h-5 xl:w-6 xl:h-6 text-white" />
            </div>
            <span className="text-[10px] md:text-[11px] lg:text-[12.5px] xl:text-[14px] font-semibold text-white leading-tight">
              Online Tests
            </span>
          </div>

          <div className="flex flex-col items-center justify-center text-center rounded-xl lg:rounded-2xl bg-[#101e62]/70 backdrop-blur-md border border-white/15 px-1 py-2 md:px-2 md:py-2.5 lg:px-3 lg:py-3.5 xl:py-5 shadow-md">
            <div className="w-7 h-7 md:w-8 md:h-8 lg:w-9 lg:h-9 xl:w-11 xl:h-11 rounded-lg lg:rounded-xl bg-white/10 flex items-center justify-center mb-1 md:mb-1.5 lg:mb-2">
              <Trophy className="w-3.5 h-3.5 md:w-4 md:h-4 lg:w-5 lg:h-5 xl:w-6 xl:h-6 text-[#FBBF24]" />
            </div>
            <span className="text-[10px] md:text-[11px] lg:text-[12.5px] xl:text-[14px] font-semibold text-white leading-tight">
              Track Progress
            </span>
          </div>
        </div>
      </div>

      {/* Footer Badges in ONE row, full text visible */}
      <div className="relative z-10 shrink-0 rounded-xl bg-[#0a1345]/75 backdrop-blur-md border border-white/15 px-2.5 py-1.5 md:px-2.5 md:py-2 lg:px-3 xl:px-4 lg:py-2.5 flex flex-wrap md:flex-nowrap items-center justify-center md:justify-between gap-x-2.5 gap-y-1 md:gap-1.5 lg:gap-2">
        <div className="flex items-center gap-1.5 lg:gap-2 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 lg:w-[18px] lg:h-[18px] text-[#22C55E] shrink-0" />
          <span className="text-[10px] md:text-[9.5px] lg:text-[11px] xl:text-[12.5px] font-medium text-white whitespace-nowrap">
            Your Data is Safe &amp; Secure
          </span>
        </div>

        <div className="hidden md:block h-3.5 lg:h-4 w-px bg-white/20 shrink-0" aria-hidden="true" />

        <div className="flex items-center gap-1.5 lg:gap-2 min-w-0">
          <Lock className="w-3.5 h-3.5 lg:w-[17px] lg:h-[17px] text-[#CBD5E1] shrink-0" />
          <span className="text-[10px] md:text-[9.5px] lg:text-[11px] xl:text-[12.5px] font-medium text-white whitespace-nowrap">
            Admin Approval Required
          </span>
        </div>

        <div className="hidden md:block h-3.5 lg:h-4 w-px bg-white/20 shrink-0" aria-hidden="true" />

        <div className="flex items-center gap-1.5 lg:gap-2 min-w-0">
          <Star className="w-3.5 h-3.5 lg:w-[17px] lg:h-[17px] text-[#FBBF24] fill-[#FBBF24] shrink-0" />
          <span className="text-[10px] md:text-[9.5px] lg:text-[11px] xl:text-[12.5px] font-medium text-white whitespace-nowrap">
            Trusted by FYJC Students
          </span>
        </div>
      </div>
    </section>
  );
}

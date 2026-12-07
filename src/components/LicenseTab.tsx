import type { ClipboardEvent, MouseEvent } from "react";
import { Check } from "lucide-react";
import type { StudentLicenseView } from "../types/license";
import {
  DEFAULT_LICENSE_VALID_TILL,
  formatLicenseValidityDisplay,
} from "../lib/license";

interface LicenseTabProps {
  student: StudentLicenseView;
}

export function LicenseTab({ student }: LicenseTabProps) {
  const isActivated = student.status === "ACTIVATED";
  const isAwaiting = student.status === "AWAITING";
  const isRejected = student.status === "REJECTED";

  // STRICT DISPLAY RULE: Key & Validity Date ONLY shown when status === 'ACTIVATED'
  const showDashes = !isActivated || !student.licenseKey;
  const displayKey = showDashes ? "----" : student.licenseKey;
  const displayValidTill = !isActivated
    ? "----"
    : formatLicenseValidityDisplay(student.validTill) ||
      DEFAULT_LICENSE_VALID_TILL;

  const statusLabel = isActivated
    ? "Activated"
    : isAwaiting
      ? "Awaiting"
      : isRejected
        ? "Rejected"
        : "Deactivated";

  const statusColorClass = isActivated
    ? "text-emerald-400 font-bold"
    : isAwaiting
      ? "text-amber-400 font-bold"
      : "text-red-400 font-bold";

  const blockCopy = (e: ClipboardEvent<HTMLElement>) => {
    e.preventDefault();
  };

  const blockContextMenu = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
  };

  return (
    <div className="py-16 sm:py-24 px-2 flex items-center justify-center">
      <div className="relative w-full max-w-[490px] flex items-center justify-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-72 w-72 sm:h-80 sm:w-80 rounded-full bg-blue-500/18 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        >
          <svg
            viewBox="0 0 360 400"
            className="w-[300px] h-[334px] sm:w-[350px] sm:h-[390px] drop-shadow-[0_24px_48px_rgba(3,10,32,0.92)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="shieldBodyGrad" x1="40" y1="20" x2="320" y2="380" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2A58B8" stopOpacity="0.92" />
                <stop offset="45%" stopColor="#122B64" stopOpacity="0.94" />
                <stop offset="100%" stopColor="#071330" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient id="shieldRightDepth" x1="180" y1="20" x2="320" y2="360" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#06102A" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#030918" stopOpacity="0.52" />
              </linearGradient>
              <linearGradient id="shieldOuterRim" x1="180" y1="12" x2="180" y2="388" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#3B82F6" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.55" />
              </linearGradient>
              <linearGradient id="shieldInnerRim" x1="180" y1="30" x2="180" y2="366" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#DBEAFE" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.12" />
              </linearGradient>
              <linearGradient id="shieldGloss" x1="80" y1="24" x2="220" y2="190" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M180 16L322 62C326 190 282 308 180 384C78 308 34 190 38 62L180 16Z"
              fill="url(#shieldBodyGrad)"
              stroke="url(#shieldOuterRim)"
              strokeWidth="2.2"
            />
            <path
              d="M180 16L322 62C326 190 282 308 180 384V16Z"
              fill="url(#shieldRightDepth)"
            />
            <path
              d="M180 18L40 63C38 118 45 168 62 214C102 140 162 96 298 60L180 18Z"
              fill="url(#shieldGloss)"
            />
            <path
              d="M180 32L305 73C308 188 269 294 180 364C91 294 52 188 55 73L180 32Z"
              stroke="url(#shieldInnerRim)"
              strokeWidth="1.25"
            />
            <circle cx="180" cy="67" r="18" fill="#071534" fillOpacity="0.72" stroke="#60A5FA" strokeOpacity="0.45" strokeWidth="1.4" />
            <path d="M172.5 67.5L177.5 72.5L188 61.5" stroke="#BFDBFE" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M180 302V346" stroke="#60A5FA" strokeOpacity="0.28" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </div>

        <section
          aria-label="Account License Details"
          onCopy={blockCopy}
          onCut={blockCopy}
          onContextMenu={blockContextMenu}
          style={{ WebkitUserSelect: "none", userSelect: "none", WebkitTouchCallout: "none" }}
          className="relative z-10 w-full select-none overflow-hidden rounded-2xl bg-[#081635]/72 backdrop-blur-md border border-blue-300/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_22px_50px_-12px_rgba(3,10,30,0.92),0_0_24px_-8px_rgba(59,130,246,0.28)] px-6 py-7 sm:px-8 sm:py-8"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-blue-400/[0.04]"
          />

          <div className="relative grid grid-cols-[auto_auto_1fr] gap-x-3 gap-y-4 sm:gap-y-5 items-baseline text-left text-sm sm:text-base">
            <span className="text-slate-200 font-medium whitespace-nowrap">License Status</span>
            <span className="text-slate-400 font-medium" aria-hidden="true">:</span>
            <span role="status" className={`inline-flex items-center gap-1.5 whitespace-nowrap ${statusColorClass}`}>
              {isActivated && <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />}
              <span>{statusLabel}</span>
            </span>

            <span className="text-slate-200 font-medium whitespace-nowrap">License Key</span>
            <span className="text-slate-400 font-medium" aria-hidden="true">:</span>
            <span
              onCopy={blockCopy}
              onCut={blockCopy}
              onContextMenu={blockContextMenu}
              draggable={false}
              style={{ WebkitUserSelect: "none", userSelect: "none", WebkitTouchCallout: "none" }}
              className="font-mono tabular-nums whitespace-nowrap text-xs sm:text-[15px] font-semibold tracking-wider text-white select-none"
            >
              {displayKey}
            </span>

            <span className="text-slate-200 font-medium whitespace-nowrap">Valid Till</span>
            <span className="text-slate-400 font-medium" aria-hidden="true">:</span>
            <span className="font-semibold text-white tabular-nums whitespace-nowrap">
              {displayValidTill}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

export default LicenseTab;

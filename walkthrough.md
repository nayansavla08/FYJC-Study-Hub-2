# Security Summary

Completed a stability, performance, cross-device PDF viewing, view-only protection, and full-stack security hardening pass across the FYJC Study Hub frontend, Express server, production build assets, and Supabase database/storage integration without altering visual design, colors, fonts, or existing workflows.

### Key Protections Implemented & Verified
1. **View-Only Document & Image Streaming (`src/lib/pdfUtils.ts`, `src/lib/pdfjsClient.ts`, `src/components/ProtectedCanvasImage.tsx`, `src/components/PdfViewerModal.tsx`, `src/components/Dashboard.tsx`)**:
   - Student document and image viewing resolves strictly through in-memory byte streaming (`pdfmem://` ephemeral token store) and `POST /api/classroom/stream-chunk`, so direct Supabase Storage URLs, signed URLs, and raw `blob:` download URLs are never placed in student DOM attributes (`<img>`, `<iframe>`, or `<a>`).
   - Student image attachments (including Doubt Desk image previews and uploaded image study files) render directly onto an HTML5 `<canvas>` via `ProtectedCanvasImage` with right-click, drag, and touch-callout disabled.
   - Removed the student attachment Download button from Dashboard Announcements while preserving Admin Download/Edit/Delete/Reorder actions, and enforced fail-closed admin role checks (`isCurrentSessionAdmin()`) inside `downloadSubjectPaper`, `downloadHubFile`, and `downloadPyqItemPdf`.
2. **Backend Stream, Registration & Exam Route Hardening (`server.ts`)**:
   - Expanded `ALLOWED_CLASSROOM_BUCKETS` (`pdfs`, `fyjc-study-hub`, `files`, `public`, etc.) and replaced overly restrictive filename regex rules with safe path traversal, query/fragment, and control-character checks so legacy filenames (with spaces or parentheses) stream cleanly on all devices.
   - Enforced `approval_status = 'approved'`, `!is_blocked`, and `license_status !== 'deactivated'` checks across `/api/classroom/stream-chunk`, `/api/audio-clip/stream`, and `/api/subject-audio/stream`.
   - Hardened `POST /api/student/submissions` with IP-scoped rate limiting (`30` per `10` min), strict `paperId`/`seatNo`/`answers` validation, bounded `timeTakenSeconds`, and capped stored submission/notification history sizes.
   - Added rate limiting and trusted same-origin validation for `emailRedirectTo` on `POST /api/auth/register`, and replaced internal exception details with safe fixed error messages on admin license routes.
3. **Database & Storage Access Control (`supabase/migrations/`)**:
   - Row Level Security remains enabled across all application tables with `anon` privileges revoked and authenticated read policies requiring verified admin status (`public.is_admin()`) or approved, unblocked student status (`public.is_approved_student()`).
   - Private storage buckets enforce authenticated reads and server-enforced profile protection triggers prevent non-admins from elevating roles or approval/license fields.
4. **Deterministic Ordering & Mobile Smoothness (`src/lib/pdfOrder.ts`, `src/components/SubjectDetailView.tsx`, `src/index.css`)**:
   - Eliminated post-render sample paper reordering/auto-swap by hydrating saved order synchronously from an in-memory cache (`getInstantPdfOrder`), prefetching DB order alongside papers, and sorting un-ordered Sample Papers with Practice/Sample Papers above Solutions (`sortSamplePapersDefault`).
   - Added `.touch-scroll-smooth` momentum scrolling and `requestAnimationFrame`-throttled page tracking in the PDF viewer for fluid mobile, tablet, and desktop rendering.
   - *Limitation*: Client-side right-click, copy, print, and shortcut deterrents are UI-level safeguards; authoritative document confidentiality relies on authenticated private storage policies and server-side access checks.

## PoC Verification

| Check | Scope | Result |
| --- | --- | --- |
| Production Bundle & Asset Hygiene | `npm run build` (`vite` production build) | Verified clean build, zero `.map` source maps, and zero exposed secrets or server credentials in `dist/` |
| View-Only Student Isolation | Student document, image & announcement flows | Zero signed/storage URLs or Download buttons exposed in student UI; `ProtectedCanvasImage` & `pdfmem://` verified |
| Server Route Validation & Auth | Streaming, auth registration & exam routes | Bucket allowlist, deactivated license rejection, rate limiting, same-origin redirect validation, and bounded submission storage verified |
| TypeScript & Code Quality | `compile_applet` & `lint_applet` | Passed cleanly with 0 errors |

# Security Summary

Completed a full health, speed, and security hardening pass across the FYJC Study Hub frontend, Express server, production build assets, and Supabase database/storage configuration without modifying any UI design, colors, fonts, subjects, or workflows.

### Key Protections Implemented & Verified
1. **Private Storage & Blocked-Student Access Control (`supabase/migrations/20261205_018_health_security_hardening.sql`, `src/lib/pdfUtils.ts`)**:
   - Locked the `fyfc-files` and `papers` Supabase Storage buckets to private (`public = false`) so files cannot be fetched anonymously via static public URLs.
   - Enforced authenticated read policies requiring either verified admin status (`public.is_admin()`) or an approved, non-blocked student account (`public.is_approved_student()`).
   - Updated client file resolution (`resolveReliableStorageViewUrl`) to prioritize short-lived signed URLs and authenticated downloads before any fallback.
2. **Database Row-Level Security & Index Optimization (`supabase/migrations/20261205_018_health_security_hardening.sql`)**:
   - Confirmed Row Level Security is enabled with `anon` privileges revoked across all 21 application tables (`profiles`, `admin_audit_logs`, `announcements`, `announcement_reads`, `holidays`, `rules_regulations`, `evs_project_items`, `examination_timetables`, `exam_portions`, `content_drafts`, `student_queries`, `mcq_tests`, `mcq_questions`, `mcq_results`, `mcq_test_attempts`, `my_result_records`, `my_result_subject_rows`, `student_subject_results`, `result_admin_instructions`, `passpulse_marks`, `student_approval_audit`).
   - Hardened `resources`, `test_results`, and `insider_news` read policies to require approved, unblocked student status.
   - Added composite database indexes on student approval/lookup, announcements, exam portions, resources, and private queries, and ensured all 17 real-time tables are included in `supabase_realtime`.
3. **Server Endpoint & Credential Hardening (`server.ts`, `src/components/SuperAdminView.tsx`, `src/lib/supabase.ts`)**:
   - Removed hardcoded personal admin email addresses from both client source and backend configuration fallbacks, and removed `adminEmail` from the unauthenticated `GET /api/admin/status` response.
   - Protected `GET /api/student/submissions` with request verification (`verifyStudentResultRequest`) and strict seat number format validation (`^[A-Z0-9_-]{1,32}$`).
   - Added IP-scoped rate limiting (`25` requests per `10` minutes -> HTTP `429`) across admin login/bootstrap endpoints and exam code verification routes (`/api/student/verify-invigilator`, `/api/student/verify-finish`).
   - Updated `logoutAccount()` to wipe active session storage, cached PDF blob/signed URLs, shared query caches (`clearAllPortalCaches()`), and local student result caches before signing out of Supabase.
4. **Public Build Hygiene & Browser Deterrents (`public/assets/`, `vite.config.ts`, `src/components/BrowserProtection.tsx`)**:
   - Removed unreferenced schema CSV snippets, full source export text files, and oversized scratch images from `public/assets/aistudio/` so database metadata is never shipped in production builds, and added a `404` route guard for `/assets/aistudio` in `server.ts`.
   - Disabled production source maps (`sourcemap: false`), enabled Oxc identifier mangling and `dropConsole`/`dropDebugger`, split heavy PDF/export/React vendor bundles, and compressed portal artwork to WebP/progressive JPEG.
   - *Limitation*: Client-side right-click/shortcut deterrents are UI-level protections only; actual data confidentiality relies on Supabase RLS, private storage buckets, and authenticated API checks.

## PoC Verification

| Check | Scope | Result |
| --- | --- | --- |
| Entry Bundle & Chunk Splitting | `npm run build` (`vite` production build) | Initial entry JS reduced from `2,050.96 kB` to `47 kB` (`dist/assets/index-*.js`), with lazy sub-views (`Dashboard` `305 kB`, `SubjectDetailView` `70 kB`, `vendor-pdf` `434 kB` deferred until needed) |
| Image Compression & Asset Cleanup | `public/assets/` & `src/assets/images/` | Hero/campus artwork reduced by ~85–90% (`fyjc_portal_showcase` `1.4 MB` -> `105 KB` WebP; campus JPEGs `2.25 MB` -> `229 KB`); 8.7 MB of unreferenced dumps removed |
| Source Maps & Secret Scan | `dist/` full output scan | Zero `.map` files; zero hardcoded personal admin emails, `service_role` tokens, `ADMIN_PASSCODE`, `ADMIN_SESSION_SECRET`, or `GEMINI_API_KEY` in bundle |
| Dependency Vulnerability Audit | `bun audit --audit-level=moderate` (`306` packages) | 0 vulnerabilities found |
| TypeScript & Build Verification | `compile_applet` & `lint_applet` | Passed cleanly with 0 errors |

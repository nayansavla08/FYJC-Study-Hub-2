import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { FYJC_PAPERS } from './src/constants/fyjcPapers.ts';
import { evaluateExamSubmission } from './src/utils/examEvaluator.ts';
import { registerMeetingRoutes } from './src/server/meetingRoutes.ts';
import type {
  AdminNotification,
  ExamAnswersMap,
  ExamAttemptResult,
  ExamPaper,
  StreamOption,
} from './src/types/exam.ts';

dotenv.config();

type TableSubjectId = 'english' | 'economics' | 'ocm' | 'bk' | 'sp' | 'it';
type ExamColumnKey = 'ut1' | 'terminal' | 'ut2' | 'annual' | 'internal';

interface LoggedInStudentProfile {
  name: string;
  rollNo: string;
  division: string;
  batch?: string;
  studentId?: string;
  email?: string;
}

type TableMarksState = Record<TableSubjectId, Record<ExamColumnKey, string>>;

interface UpdateHistoryEntry {
  id: string;
  updateNumber: number;
  updatedBy: string;
  updatedAt: string;
  note: string;
  marksSnapshot: TableMarksState;
}

interface StoredStudentRecord {
  id: string;
  student: LoggedInStudentProfile;
  marks: TableMarksState;
  updateCount: number;
  lastUpdatedBy: string;
  lastUpdatedAt: string;
  history: UpdateHistoryEntry[];
}

interface AdminAuthFile {
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface ResultUpdateNotification {
  id: string;
  studentKey: string;
  studentName: string;
  rollNo: string;
  division: string;
  batch?: string;
  examNames: string[];
  message: string;
  updatedAt: string;
  createdAtIso: string;
  read: boolean;
}

const SUBJECT_IDS: readonly TableSubjectId[] = [
  'english',
  'economics',
  'ocm',
  'bk',
  'sp',
  'it',
];

const EXAM_LIMITS: Record<ExamColumnKey, number> = {
  ut1: 25,
  terminal: 50,
  ut2: 25,
  annual: 80,
  internal: 20,
};

const DEFAULT_INTERNAL_MARKS = '15';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_NAME = (process.env.ADMIN_NAME || 'Super Admin').trim();
const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();
const SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const AUTH_ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 25;
const authAttemptTracker = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function checkAuthRateLimit(
  req: Request,
  scope: string,
  maxAttempts = AUTH_MAX_ATTEMPTS
): boolean {
  const key = `${scope}:${getClientIp(req)}`;
  const now = Date.now();
  if (authAttemptTracker.size > 5000) {
    for (const [k, v] of authAttemptTracker.entries()) {
      if (v.resetAt <= now) {
        authAttemptTracker.delete(k);
      }
    }
    if (authAttemptTracker.size > 5000) {
      authAttemptTracker.clear();
    }
  }
  const existing = authAttemptTracker.get(key);
  if (!existing || existing.resetAt <= now) {
    authAttemptTracker.set(key, { count: 1, resetAt: now + AUTH_ATTEMPT_WINDOW_MS });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const RESULTS_FILE = path.resolve(DATA_DIR, 'results.json');
const RESULT_NOTIFICATIONS_FILE = path.resolve(
  DATA_DIR,
  'result-notifications.json'
);
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const ADVERTISEMENTS_FILE = path.resolve(DATA_DIR, 'advertisements.json');
const REGISTRATION_BANNERS_FILE = path.resolve(DATA_DIR, 'registration-banners.json');
const LOGIN_TRACKING_MIRROR_FILE = path.resolve(DATA_DIR, 'login-tracking-mirror.json');

const DEFAULT_FREEZE_POPUP_ID = 'ad_freeze_registration_notice';

interface SiteAdvertisementRecord {
  id: string;
  text: string;
  isPublished: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AdvertisementStoreFile {
  initializedDefault: boolean;
  advertisements: SiteAdvertisementRecord[];
}

interface RegistrationClosedBannerRecord {
  id: string;
  text: string;
  bannerDate: string;
  bannerTime: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RegistrationBannerStoreFile {
  initializedDefault: boolean;
  banners: RegistrationClosedBannerRecord[];
}

const EXAM_DATA_DIR = path.resolve(process.cwd(), 'data');
const EXAM_DB_PATH = path.resolve(EXAM_DATA_DIR, 'portal-db.json');
const EXAM_AUTH_PATH = path.resolve(EXAM_DATA_DIR, 'admin-auth.json');

interface ExamPortalDatabase {
  exams: ExamPaper[];
  submissions: ExamAttemptResult[];
  notifications: AdminNotification[];
}

interface ExamAdminAuthRecord {
  salt: string;
  hash: string;
  claimedAt: string;
}

function assertInsideExamDataDir(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(EXAM_DATA_DIR + path.sep)) {
    throw new Error('Invalid exam storage path');
  }
  return resolved;
}

function ensureExamDataDir(): void {
  if (!fs.existsSync(EXAM_DATA_DIR)) {
    fs.mkdirSync(EXAM_DATA_DIR, { recursive: true });
  }
}

function readExamDatabase(): ExamPortalDatabase {
  ensureExamDataDir();
  const safeDbPath = assertInsideExamDataDir(EXAM_DB_PATH);
  if (!fs.existsSync(safeDbPath)) {
    const initialDb: ExamPortalDatabase = {
      exams: FYJC_PAPERS.map((p) => ({
        ...p,
        status: p.status || 'published',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })),
      submissions: [],
      notifications: [],
    };
    fs.writeFileSync(safeDbPath, JSON.stringify(initialDb, null, 2), 'utf8');
    return initialDb;
  }

  try {
    const raw = fs.readFileSync(safeDbPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ExamPortalDatabase>;
    return {
      exams:
        Array.isArray(parsed.exams) && parsed.exams.length > 0
          ? parsed.exams
          : FYJC_PAPERS,
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch {
    return {
      exams: FYJC_PAPERS,
      submissions: [],
      notifications: [],
    };
  }
}

function writeExamDatabase(db: ExamPortalDatabase): void {
  ensureExamDataDir();
  const safeDbPath = assertInsideExamDataDir(EXAM_DB_PATH);
  fs.writeFileSync(safeDbPath, JSON.stringify(db, null, 2), 'utf8');
}

function readExamAdminAuth(): ExamAdminAuthRecord | null {
  ensureExamDataDir();
  const safeAuthPath = assertInsideExamDataDir(EXAM_AUTH_PATH);
  if (!fs.existsSync(safeAuthPath)) return null;
  try {
    const raw = fs.readFileSync(safeAuthPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ExamAdminAuthRecord>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        claimedAt: parsed.claimedAt || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeExamAdminAuth(record: ExamAdminAuthRecord): void {
  ensureExamDataDir();
  const safeAuthPath = assertInsideExamDataDir(EXAM_AUTH_PATH);
  fs.writeFileSync(safeAuthPath, JSON.stringify(record, null, 2), 'utf8');
}

function assertInsideDataDir(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    const safePath = assertInsideDataDir(filePath);
    if (!fs.existsSync(safePath)) return fallback;
    const raw = fs.readFileSync(safePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  ensureDataDir();
  const safePath = assertInsideDataDir(filePath);
  fs.writeFileSync(safePath, JSON.stringify(data, null, 2), 'utf8');
}

function readAdvertisementStore(): AdvertisementStoreFile {
  const existing = readJsonFile<Partial<AdvertisementStoreFile> | null>(
    ADVERTISEMENTS_FILE,
    null
  );
  if (existing && Array.isArray(existing.advertisements)) {
    let changed = false;
    const cleaned = existing.advertisements
      .filter(
        (item): item is SiteAdvertisementRecord =>
          Boolean(item && typeof item.id === 'string' && typeof item.text === 'string')
      )
      .map((item) => {
        if (item.id === DEFAULT_FREEZE_POPUP_ID && item.isPublished) {
          changed = true;
          return {
            ...item,
            isPublished: false,
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      });
    const nextStore = {
      initializedDefault: true,
      advertisements: cleaned,
    };
    if (changed) {
      writeJsonFile(ADVERTISEMENTS_FILE, nextStore);
    }
    return nextStore;
  }

  const seeded: AdvertisementStoreFile = {
    initializedDefault: true,
    advertisements: [],
  };
  writeJsonFile(ADVERTISEMENTS_FILE, seeded);
  return seeded;
}

let cachedAdStore: { expiresAtMs: number; value: AdvertisementStoreFile } | null = null;
let cachedBannerStore: { expiresAtMs: number; value: RegistrationBannerStoreFile } | null = null;

function writeAdvertisementStore(store: AdvertisementStoreFile): void {
  const normalized = {
    initializedDefault: true,
    advertisements: store.advertisements,
  };
  writeJsonFile(ADVERTISEMENTS_FILE, normalized);
  cachedAdStore = { expiresAtMs: Date.now() + 3000, value: normalized };
}

function getActiveAdvertisementFromStore(): SiteAdvertisementRecord | null {
  const nowMs = Date.now();
  const store =
    cachedAdStore && cachedAdStore.expiresAtMs > nowMs
      ? cachedAdStore.value
      : (() => {
          const fresh = readAdvertisementStore();
          cachedAdStore = { expiresAtMs: nowMs + 3000, value: fresh };
          return fresh;
        })();
  const activeList = store.advertisements
    .filter((ad) => {
      if (!ad.isPublished || !ad.text.trim()) return false;
      if (ad.expiresAt) {
        const expMs = Date.parse(ad.expiresAt);
        if (Number.isFinite(expMs) && expMs <= nowMs) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      const timeB = Date.parse(b.updatedAt || b.createdAt || '') || 0;
      const timeA = Date.parse(a.updatedAt || a.createdAt || '') || 0;
      return timeB - timeA;
    });

  return activeList[0] ?? null;
}

const DEFAULT_REG_BANNER_ID = 'banner_registration_closed_default';

function readRegistrationBannerStore(): RegistrationBannerStoreFile {
  const existing = readJsonFile<Partial<RegistrationBannerStoreFile> | null>(
    REGISTRATION_BANNERS_FILE,
    null
  );
  if (existing && Array.isArray(existing.banners)) {
    let changed = false;
    const cleaned = existing.banners
      .filter(
        (item): item is RegistrationClosedBannerRecord =>
          Boolean(item && typeof item.id === 'string' && typeof item.text === 'string')
      )
      .map((item) => {
        if (item.id === DEFAULT_REG_BANNER_ID && item.isPublished) {
          changed = true;
          return {
            ...item,
            isPublished: false,
            updatedAt: new Date().toISOString(),
          };
        }
        return item;
      });
    const nextStore = {
      initializedDefault: true,
      banners: cleaned,
    };
    if (changed) {
      writeJsonFile(REGISTRATION_BANNERS_FILE, nextStore);
    }
    return nextStore;
  }

  const seeded: RegistrationBannerStoreFile = {
    initializedDefault: true,
    banners: [],
  };
  writeJsonFile(REGISTRATION_BANNERS_FILE, seeded);
  return seeded;
}

function writeRegistrationBannerStore(store: RegistrationBannerStoreFile): void {
  const normalized = {
    initializedDefault: true,
    banners: store.banners,
  };
  writeJsonFile(REGISTRATION_BANNERS_FILE, normalized);
  cachedBannerStore = { expiresAtMs: Date.now() + 3000, value: normalized };
}

function getActiveRegistrationBannerFromStore(): RegistrationClosedBannerRecord | null {
  const nowMs = Date.now();
  const store =
    cachedBannerStore && cachedBannerStore.expiresAtMs > nowMs
      ? cachedBannerStore.value
      : (() => {
          const fresh = readRegistrationBannerStore();
          cachedBannerStore = { expiresAtMs: nowMs + 3000, value: fresh };
          return fresh;
        })();
  const published = store.banners
    .filter((b) => b.isPublished && b.text.trim().length > 0)
    .sort((a, b) => {
      const timeB = Date.parse(b.updatedAt || b.createdAt || '') || 0;
      const timeA = Date.parse(a.updatedAt || a.createdAt || '') || 0;
      return timeB - timeA;
    });
  return published[0] ?? null;
}

async function computeAuthoritativeAccessStatus(): Promise<{
  serverNow: string;
  isFrozen: boolean;
  registeredCount: number;
  maxStudents: number | null;
  limitReached: boolean;
  canRegister: boolean;
  message: string;
}> {
  return {
    serverNow: new Date().toISOString(),
    isFrozen: false,
    registeredCount: 0,
    maxStudents: null,
    limitReached: false,
    canRegister: true,
    message: 'Registration is open',
  };
}

function getBearerTokenFromRequest(req: Request): string {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
}

async function syncAdvertisementToSupabase(
  bearerToken: string,
  action: 'upsert' | 'delete',
  ad?: SiteAdvertisementRecord,
  deleteId?: string
): Promise<void> {
  if (
    !bearerToken ||
    verifyAdminToken(bearerToken) ||
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    SUPABASE_URL === 'YOUR_SUPABASE_URL' ||
    SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY'
  ) {
    return;
  }

  const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
  try {
    if (action === 'delete' && deleteId) {
      await fetch(
        `${baseUrl}/rest/v1/site_advertisements?id=eq.${encodeURIComponent(deleteId)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${bearerToken}`,
          },
        }
      );
      return;
    }

    if (action === 'upsert' && ad) {
      await fetch(`${baseUrl}/rest/v1/site_advertisements?on_conflict=id`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          id: ad.id,
          text: ad.text,
          is_published: ad.isPublished,
          expires_at: ad.expiresAt,
          updated_at: ad.updatedAt,
        }),
      });
    }
  } catch {
    // Non-fatal mirror failure; local server store stays authoritative
  }
}

function createEmptyMarks(): TableMarksState {
  const out = {} as TableMarksState;
  for (const subj of SUBJECT_IDS) {
    out[subj] = {
      ut1: '',
      terminal: '',
      ut2: '',
      annual: '',
      internal: DEFAULT_INTERNAL_MARKS,
    };
  }
  return out;
}

function validateMarkValue(raw: unknown, max: number): string | null {
  if (raw === undefined || raw === null) return '';
  const str = String(raw).trim();
  if (str === '') return '';
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0 || num > max) return null;
  return String(Math.round(num));
}

function sanitizeMarks(
  rawMarks: unknown,
  existingMarks: TableMarksState | null,
  allowLockedColumns: boolean
): { ok: true; marks: TableMarksState } | { ok: false; error: string } {
  if (!rawMarks || typeof rawMarks !== 'object') {
    return { ok: false, error: 'Invalid marks payload.' };
  }
  const inputObj = rawMarks as Record<string, unknown>;
  const base = createEmptyMarks();

  for (const subj of SUBJECT_IDS) {
    const rawSubj = inputObj[subj];
    const subjObj =
      rawSubj && typeof rawSubj === 'object'
        ? (rawSubj as Record<string, unknown>)
        : {};
    const prevSubj = existingMarks?.[subj];

    for (const col of Object.keys(EXAM_LIMITS) as ExamColumnKey[]) {
      const isLockedForStudent =
        col === 'ut2' || col === 'annual' || col === 'internal';

      if (!allowLockedColumns && isLockedForStudent) {
        if (col === 'internal') {
          const prevVal = prevSubj?.[col];
          const prevNum = prevVal ? Number(prevVal) : NaN;
          base[subj][col] =
            prevVal &&
            Number.isFinite(prevNum) &&
            prevNum <= EXAM_LIMITS.internal &&
            prevVal !== '20'
              ? prevVal
              : DEFAULT_INTERNAL_MARKS;
        } else {
          base[subj][col] = prevSubj?.[col] ?? '';
        }
        continue;
      }

      const validated = validateMarkValue(subjObj[col], EXAM_LIMITS[col]);
      if (validated === null) {
        return {
          ok: false,
          error: `Invalid marks for ${subj} (${col}). Allowed range is 0 to ${EXAM_LIMITS[col]}.`,
        };
      }
      base[subj][col] =
        col === 'internal' && validated === ''
          ? DEFAULT_INTERNAL_MARKS
          : validated;
    }
  }

  return { ok: true, marks: base };
}

function makeRecordId(student: LoggedInStudentProfile): string {
  if (student.studentId && student.studentId.trim()) {
    const cleaned = student.studentId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleaned) return `uid:${cleaned}`;
  }
  const slug = (v: string) =>
    v
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'na';
  return `${slug(student.name)}__${slug(student.rollNo)}__${slug(
    student.division
  )}`;
}

function formatTimestampNow(): string {
  return new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function createAdminToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      role: 'super_admin',
      exp: Date.now() + 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function getEffectiveAdminEmail(): string {
  if (ADMIN_EMAIL) return ADMIN_EMAIL;
  const storedAuth = readJsonFile<AdminAuthFile | null>(ADMIN_AUTH_FILE, null);
  return (storedAuth?.email || '').trim().toLowerCase();
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  if (!constantTimeStringMatch(sigB64, expectedSig)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as { email?: string; role?: string; exp?: number };
    const effectiveEmail = getEffectiveAdminEmail();
    return (
      decoded.role === 'super_admin' &&
      Boolean(decoded.email) &&
      Boolean(effectiveEmail) &&
      decoded.email === effectiveEmail &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function getConfiguredEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match || !verifyAdminToken(match[1].trim())) {
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return;
  }
  next();
}

async function requireAdminOrDashboardAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const token = match ? match[1].trim() : '';

  if (token && verifyAdminToken(token)) {
    next();
    return;
  }

  const supabaseServerConfigured =
    SUPABASE_URL.length > 0 &&
    SUPABASE_ANON_KEY.length > 0 &&
    SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
    SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

  if (token && supabaseServerConfigured) {
    try {
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
      const authRes = await fetch(`${baseUrl}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (authRes.ok) {
        const userData = (await authRes.json()) as { id?: string; email?: string };
        const effectiveEmail = getEffectiveAdminEmail();
        if (
          effectiveEmail &&
          typeof userData?.email === 'string' &&
          userData.email.trim().toLowerCase() === effectiveEmail
        ) {
          next();
          return;
        }
        if (userData?.id) {
          const profRes = await fetch(
            `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=role&limit=1`,
            {
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${token}`,
              },
            }
          );
          if (profRes.ok) {
            const profRows = (await profRes.json()) as Array<{ role?: string }>;
            const role = (profRows[0]?.role || '').trim().toLowerCase();
            if (role === 'super_admin' || role === 'admin') {
              next();
              return;
            }
          }
        }
      }
    } catch {
      // Fall through to 401
    }
  }

  res.status(401).json({ ok: false, error: 'Unauthorized' });
}

function hashExamPasscode(passcode: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyExamPasscodeAgainstRecord(
  passcode: string,
  record: ExamAdminAuthRecord
): boolean {
  const derived = crypto.scryptSync(passcode, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signExamAdminToken(): string {
  const payload = {
    role: 'exam_superadmin',
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyExamAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!constantTimeStringMatch(sig, expectedSig)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    if (payload.role !== 'exam_superadmin') return false;
    if (!payload.exp || Date.now() > payload.exp) return false;
    return true;
  } catch {
    return false;
  }
}

function requireExamAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match || !verifyExamAdminToken(match[1].trim())) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

function sanitizeExamForStudent(paper: ExamPaper): ExamPaper {
  return {
    ...paper,
    invigilatorCode: undefined,
    invigilatorPassword: '',
    sections: paper.sections.map((sec) => ({
      ...sec,
      questions: sec.questions.map((q) => ({
        id: q.id,
        label: q.label,
        prompt: q.prompt,
        options: q.options,
        matchLeft: q.matchLeft,
        matchRight: q.matchRight,
      })),
    })),
  };
}

function normalizeExamPayload(input: Partial<ExamPaper>): ExamPaper {
  const rawSections = Array.isArray(input.sections) ? input.sections : [];
  let computedPaperTotal = 0;

  const sections = rawSections.map((sec, idx) => {
    const questions = Array.isArray(sec.questions) ? sec.questions : [];
    const marksPerQ =
      Number(sec.markingScheme?.marksPerCorrect ?? sec.marksPerQuestion) || 1;
    const count = sec.type === 'match' ? 4 : questions.length;
    const secTotal = Number((count * marksPerQ).toFixed(2));
    computedPaperTotal += secTotal;

    return {
      ...sec,
      id: sec.id || `Q${idx + 1}`,
      shortLabel: sec.shortLabel || `Q${idx + 1}`,
      title: sec.title || `Question No ${idx + 1}`,
      marksPerQuestion: marksPerQ,
      questionCount: count,
      totalMarks: secTotal,
      marksFormula: `${count} x ${marksPerQ} = ${secTotal} Marks`,
      markingScheme: {
        marksPerCorrect: marksPerQ,
        wrongMarks: Number(sec.markingScheme?.wrongMarks ?? 0),
        negativeMarkingEnabled: Boolean(sec.markingScheme?.negativeMarkingEnabled),
        negativeMarks: Math.abs(Number(sec.markingScheme?.negativeMarks ?? 0)),
      },
      questions,
    };
  });

  const batchPrefix = (input.batchPrefix || input.batch || 'B1').trim() || 'B1';
  const isPublished =
    typeof input.isPublished === 'boolean'
      ? input.isPublished
      : input.status === 'published';
  const isActive = input.isActive !== false;
  const board = (input.board || 'HSC').trim().toUpperCase() || 'HSC';
  const className = (input.className || 'FYJC').trim().toUpperCase() || 'FYJC';

  return {
    paperId: (input.paperId || `FYJC_TEST_${Date.now()}`).trim(),
    title: (input.title || 'FYJC PRACTICE PAPER').trim(),
    subtitle: (input.subtitle || 'Online Examination Paper').trim(),
    boardTitle: (
      input.boardTitle ||
      'Maharashtra State Board of Secondary & Higher Secondary Education'
    ).trim(),
    examHeading: (input.examHeading || 'Online Examination Std-XI (FYJC)').trim(),
    board,
    className,
    subject: (input.subject || 'IT').trim(),
    subjectCode: (input.subjectCode || '99').trim(),
    collegeIndexNo: (input.collegeIndexNo || '3304004').trim(),
    batch: batchPrefix,
    batchPrefix,
    placementSection: (input.placementSection || 'Mock Tests').trim(),
    durationMinutes: Math.max(5, Number(input.durationMinutes) || 180),
    totalMarks: Number(computedPaperTotal.toFixed(2)),
    passPercentage: Math.min(100, Math.max(1, Number(input.passPercentage) || 35)),
    invigilatorCode: (input.invigilatorCode || 'INV2026').trim(),
    invigilatorPassword: (input.invigilatorPassword || '1234').trim(),
    status: isPublished ? 'published' : 'draft',
    isPublished,
    isActive,
    visibleToStudents: isPublished && isActive,
    createdAt: input.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    sections,
  };
}

type VerifiedStudentAuthResult =
  | { ok: true; mode: 'admin' }
  | { ok: true; mode: 'student'; userId: string }
  | { ok: true; mode: 'local_fallback' }
  | { ok: false; status: number; error: string };

async function verifyStudentResultRequest(
  req: Request
): Promise<VerifiedStudentAuthResult> {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const token = match ? match[1].trim() : '';

  if (token && verifyAdminToken(token)) {
    return { ok: true, mode: 'admin' };
  }

  const supabaseServerConfigured =
    SUPABASE_URL.length > 0 &&
    SUPABASE_ANON_KEY.length > 0 &&
    SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
    SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

  if (token && supabaseServerConfigured) {
    try {
      const authRes = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!authRes.ok) {
        return { ok: false, status: 401, error: 'Unauthorized' };
      }
      const userData = (await authRes.json()) as { id?: string };
      if (!userData?.id || typeof userData.id !== 'string') {
        return { ok: false, status: 401, error: 'Unauthorized' };
      }
      return { ok: true, mode: 'student', userId: userData.id };
    } catch {
      return { ok: false, status: 401, error: 'Unable to verify session.' };
    }
  }

  if (process.env.NODE_ENV === 'production' && supabaseServerConfigured) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  return { ok: true, mode: 'local_fallback' };
}

function normalizeStoredInternalRecord(
  record: StoredStudentRecord
): StoredStudentRecord {
  const adminEdited = (record.history || []).some((h) =>
    (h.updatedBy || '').toLowerCase().includes('super admin')
  );
  const updatedMarks = { ...record.marks };
  for (const subj of SUBJECT_IDS) {
    const subjRow = updatedMarks[subj];
    if (!subjRow) continue;
    const rawInt = (subjRow.internal ?? '').trim();
    const numInt = Number(rawInt);
    if (
      !rawInt ||
      (Number.isFinite(numInt) && numInt > EXAM_LIMITS.internal) ||
      (!adminEdited && rawInt === '20')
    ) {
      updatedMarks[subj] = {
        ...subjRow,
        internal: DEFAULT_INTERNAL_MARKS,
      };
    }
  }
  return {
    ...record,
    marks: updatedMarks,
  };
}

function loadAllRecords(): StoredStudentRecord[] {
  const list = readJsonFile<StoredStudentRecord[]>(RESULTS_FILE, []);
  return Array.isArray(list) ? list.map(normalizeStoredInternalRecord) : [];
}

function saveAllRecords(records: StoredStudentRecord[]): void {
  writeJsonFile(RESULTS_FILE, records);
}

function loadResultNotifications(): ResultUpdateNotification[] {
  const list = readJsonFile<ResultUpdateNotification[]>(
    RESULT_NOTIFICATIONS_FILE,
    []
  );
  return Array.isArray(list) ? list : [];
}

function saveResultNotifications(list: ResultUpdateNotification[]): void {
  writeJsonFile(RESULT_NOTIFICATIONS_FILE, list.slice(0, 200));
}

function detectUpdatedStudentExams(
  nextMarks: TableMarksState,
  prevMarks: TableMarksState | null
): string[] {
  const labels: string[] = [];
  const ut1Changed = SUBJECT_IDS.some(
    (s) => nextMarks[s].ut1.trim() !== (prevMarks?.[s]?.ut1 ?? '').trim()
  );
  const terminalChanged = SUBJECT_IDS.some(
    (s) =>
      nextMarks[s].terminal.trim() !==
      (prevMarks?.[s]?.terminal ?? '').trim()
  );

  if (ut1Changed) labels.push('Unit Test 1');
  if (terminalChanged) labels.push('Terminal Exam');

  if (labels.length === 0) {
    const hasUt1 = SUBJECT_IDS.some((s) => nextMarks[s].ut1.trim() !== '');
    const hasTerm = SUBJECT_IDS.some(
      (s) => nextMarks[s].terminal.trim() !== ''
    );
    if (hasUt1) labels.push('Unit Test 1');
    if (hasTerm) labels.push('Terminal Exam');
  }

  return labels.length > 0 ? labels : ['Unit Test 1'];
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use('/assets/aistudio', (_req: Request, res: Response) => {
    res.status(404).end();
  });
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Stream private Google Classroom media bytes via POST + application/octet-stream
  // so raw Supabase storage URLs and media MIME headers are never exposed to downloaders/IDM.
  const ALLOWED_CLASSROOM_BUCKETS = new Set([
    'google-classroom-videos',
    'dashboard-audio',
    'subject-audio',
    'fyfc-files',
    'papers',
    'subject-pdfs',
    'study-materials',
    'pdfs',
    'fyjc-study-hub',
    'files',
    'public',
  ]);
  app.post('/api/classroom/stream-chunk', async (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'classroom_stream', 300)) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }

    const supabaseServerConfigured =
      SUPABASE_URL.length > 0 &&
      SUPABASE_ANON_KEY.length > 0 &&
      SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
      SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

    if (!supabaseServerConfigured) {
      res.status(503).json({ error: 'Direct stream proxy unavailable' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match ? match[1].trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const body = (req.body || {}) as { bucket?: unknown; path?: unknown };
    const bucket = typeof body.bucket === 'string' ? body.bucket.trim() : '';
    const rawPath = typeof body.path === 'string' ? body.path.trim() : '';

    if (!ALLOWED_CLASSROOM_BUCKETS.has(bucket)) {
      res.status(400).json({ error: 'Invalid media bucket' });
      return;
    }
    const pathSegments = rawPath.split('/');
    const hasInvalidPath =
      !rawPath ||
      rawPath.length > 512 ||
      rawPath.startsWith('/') ||
      rawPath.includes('..') ||
      rawPath.includes('\\') ||
      rawPath.includes('?') ||
      rawPath.includes('#') ||
      /[\x00-\x1f\x7f]/.test(rawPath) ||
      pathSegments.some((seg) => !seg || seg === '.' || seg === '..');
    if (hasInvalidPath) {
      res.status(400).json({ error: 'Invalid media path' });
      return;
    }

    try {
      const baseSupabase = SUPABASE_URL.replace(/\/+$/, '');
      const authRes = await fetch(`${baseSupabase}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!authRes.ok) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const userData = (await authRes.json()) as { id?: string };
      if (!userData?.id || typeof userData.id !== 'string') {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Verify caller profile is either admin/super_admin OR approved, non-blocked, non-deactivated student
      const profRes = await fetch(
        `${baseSupabase}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=role,approval_status,is_blocked,license_status`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!profRes.ok) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const profiles = (await profRes.json()) as Array<{
        role?: string;
        approval_status?: string;
        is_blocked?: boolean;
        license_status?: string;
      }>;
      const profile = profiles?.[0];
      const role = (profile?.role || '').trim().toLowerCase();
      const status = (profile?.approval_status || '').trim().toLowerCase();
      const licenseStatus = (profile?.license_status || '').trim().toLowerCase();
      const isBlocked = Boolean(profile?.is_blocked);
      const isAdminRole = role === 'admin' || role === 'super_admin';
      const isApprovedStudent =
        role === 'student' &&
        status === 'approved' &&
        !isBlocked &&
        licenseStatus !== 'deactivated' &&
        licenseStatus !== 'awaiting';
      if (!profile || (!isAdminRole && !isApprovedStudent)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const encodedPath = rawPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');

      const storageRes = await fetch(
        `${baseSupabase}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!storageRes.ok || !storageRes.body) {
        res.status(storageRes.status || 404).json({ error: 'Media unavailable' });
        return;
      }

      const contentLength = storageRes.headers.get('content-length');
      res.status(200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Robots-Tag', 'noindex, noarchive, nosnippet');
      if (contentLength) {
        res.setHeader('X-Media-Length', contentLength);
        res.setHeader('Content-Length', contentLength);
      }

      const reader = storageRes.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            if (!res.write(Buffer.from(value))) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
      } finally {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Stream error' });
      } else {
        res.end();
      }
    }
  });

  // Stream Dashboard Audio Clip bytes securely via POST + application/octet-stream
  // so raw Supabase storage URLs and direct audio links are never exposed to students.
  const ALLOWED_AUDIO_BUCKETS = new Set([
    'dashboard-audio',
    'fyfc-files',
    'papers',
    'google-classroom-videos',
  ]);
  app.post('/api/audio-clip/stream', async (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'audio_clip_stream', 300)) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }

    const supabaseServerConfigured =
      SUPABASE_URL.length > 0 &&
      SUPABASE_ANON_KEY.length > 0 &&
      SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
      SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

    if (!supabaseServerConfigured) {
      res.status(503).json({ error: 'Audio stream proxy unavailable' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match ? match[1].trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const body = (req.body || {}) as { bucket?: unknown; path?: unknown };
    const bucket = typeof body.bucket === 'string' ? body.bucket.trim() : '';
    const rawPath = typeof body.path === 'string' ? body.path.trim() : '';

    if (!ALLOWED_AUDIO_BUCKETS.has(bucket)) {
      res.status(400).json({ error: 'Invalid audio bucket' });
      return;
    }
    if (
      !rawPath ||
      rawPath.startsWith('/') ||
      rawPath.includes('..') ||
      rawPath.includes('\\') ||
      !/^audio-clip\/[a-zA-Z0-9._-]+$/.test(rawPath)
    ) {
      res.status(400).json({ error: 'Invalid audio path' });
      return;
    }

    try {
      const baseSupabase = SUPABASE_URL.replace(/\/+$/, '');
      const authRes = await fetch(`${baseSupabase}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!authRes.ok) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const userData = (await authRes.json()) as { id?: string };
      if (!userData?.id || typeof userData.id !== 'string') {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const profRes = await fetch(
        `${baseSupabase}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=role,approval_status,is_blocked,license_status`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!profRes.ok) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const profiles = (await profRes.json()) as Array<{
        role?: string;
        approval_status?: string;
        is_blocked?: boolean;
        license_status?: string;
      }>;
      const profile = profiles?.[0];
      const role = (profile?.role || '').trim().toLowerCase();
      const status = (profile?.approval_status || '').trim().toLowerCase();
      const licenseStatus = (profile?.license_status || '').trim().toLowerCase();
      const isBlocked = Boolean(profile?.is_blocked);
      const isAdminRole = role === 'admin' || role === 'super_admin';
      const isApprovedStudent =
        role === 'student' &&
        status === 'approved' &&
        !isBlocked &&
        licenseStatus !== 'deactivated' &&
        licenseStatus !== 'awaiting';
      if (!profile || (!isAdminRole && !isApprovedStudent)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const encodedPath = rawPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');

      const storageRes = await fetch(
        `${baseSupabase}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!storageRes.ok || !storageRes.body) {
        res.status(storageRes.status || 404).json({ error: 'Audio unavailable' });
        return;
      }

      const contentLength = storageRes.headers.get('content-length');
      res.status(200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Robots-Tag', 'noindex, noarchive, nosnippet');
      if (contentLength) {
        res.setHeader('X-Media-Length', contentLength);
        res.setHeader('Content-Length', contentLength);
      }

      const reader = storageRes.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            if (!res.write(Buffer.from(value))) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
      } finally {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Audio stream error' });
      } else {
        res.end();
      }
    }
  });

  // Stream per-subject Audio Message bytes securely via POST + application/octet-stream
  // so raw Supabase storage URLs and direct MP3/WAV/M4A links are never exposed to students.
  const ALLOWED_SUBJECT_AUDIO_BUCKETS = new Set([
    'subject-audio',
    'dashboard-audio',
    'fyfc-files',
    'papers',
    'google-classroom-videos',
  ]);
  app.post('/api/subject-audio/stream', async (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'subject_audio_stream', 300)) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }

    const supabaseServerConfigured =
      SUPABASE_URL.length > 0 &&
      SUPABASE_ANON_KEY.length > 0 &&
      SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
      SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

    if (!supabaseServerConfigured) {
      res.status(503).json({ error: 'Audio stream proxy unavailable' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match ? match[1].trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const body = (req.body || {}) as { bucket?: unknown; path?: unknown };
    const bucket = typeof body.bucket === 'string' ? body.bucket.trim() : '';
    const rawPath = typeof body.path === 'string' ? body.path.trim() : '';

    if (!ALLOWED_SUBJECT_AUDIO_BUCKETS.has(bucket)) {
      res.status(400).json({ error: 'Invalid audio bucket' });
      return;
    }
    if (
      !rawPath ||
      rawPath.startsWith('/') ||
      rawPath.includes('..') ||
      rawPath.includes('\\') ||
      !/^subject-audio\/[a-zA-Z0-9._/-]+$/.test(rawPath)
    ) {
      res.status(400).json({ error: 'Invalid audio path' });
      return;
    }

    try {
      const baseSupabase = SUPABASE_URL.replace(/\/+$/, '');
      const authRes = await fetch(`${baseSupabase}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!authRes.ok) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const userData = (await authRes.json()) as { id?: string };
      if (!userData?.id || typeof userData.id !== 'string') {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const profRes = await fetch(
        `${baseSupabase}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=role,approval_status,is_blocked,license_status`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!profRes.ok) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const profiles = (await profRes.json()) as Array<{
        role?: string;
        approval_status?: string;
        is_blocked?: boolean;
        license_status?: string;
      }>;
      const profile = profiles?.[0];
      const role = (profile?.role || '').trim().toLowerCase();
      const status = (profile?.approval_status || '').trim().toLowerCase();
      const licenseStatus = (profile?.license_status || '').trim().toLowerCase();
      const isBlocked = Boolean(profile?.is_blocked);
      const isAdminRole = role === 'admin' || role === 'super_admin';
      const isApprovedStudent =
        role === 'student' &&
        status === 'approved' &&
        !isBlocked &&
        licenseStatus === 'activated';
      if (!profile || (!isAdminRole && !isApprovedStudent)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const encodedPath = rawPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');

      const storageRes = await fetch(
        `${baseSupabase}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!storageRes.ok || !storageRes.body) {
        res.status(storageRes.status || 404).json({ error: 'Audio unavailable' });
        return;
      }

      const contentLength = storageRes.headers.get('content-length');
      res.status(200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (contentLength) {
        res.setHeader('X-Media-Length', contentLength);
        res.setHeader('Content-Length', contentLength);
      }

      const reader = storageRes.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            if (!res.write(Buffer.from(value))) {
              await new Promise<void>((resolve) => res.once('drain', resolve));
            }
          }
        }
      } finally {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Subject audio stream error' });
      } else {
        res.end();
      }
    }
  });

  // ============================================================================
  // Google Classroom Smart 720p HD Video Optimizer + Auto-Chunked Storage Upload
  // Handles 150 MB - 500 MB videos cleanly on Supabase Free Plan (50 MB object limit)
  // while preserving crisp 720p HD clarity and clear AAC audio.
  // ============================================================================
  const MAX_OPTIMIZE_FILE_BYTES = 500 * 1024 * 1024;
  const OPTIMIZE_UPLOAD_CHUNK_BYTES = 16 * 1024 * 1024;
  const SUPABASE_SINGLE_FILE_SAFE_BYTES = 46 * 1024 * 1024;
  const SUPABASE_SPLIT_PART_BYTES = 38 * 1024 * 1024;
  const JOB_TTL_MS = 25 * 60 * 1000;
  const STALE_UPLOADING_MS = 90 * 1000;

  interface VideoOptimizeJob {
    id: string;
    adminUserId: string;
    dir: string;
    inputPath: string;
    outputPath: string;
    originalName: string;
    originalSize: number;
    receivedBytes: number;
    nextChunkIndex: number;
    status: 'uploading' | 'processing' | 'ready' | 'error';
    stage: 'uploading' | 'analyzing' | 'optimizing' | 'saving' | 'ready' | 'error';
    progressPct: number;
    message: string;
    filePath?: string;
    bucket?: string;
    fileSize?: number;
    width?: number;
    height?: number;
    durationSec?: number;
    isChunked?: boolean;
    error?: string;
    createdAt: number;
    updatedAt: number;
  }

  const videoOptimizeJobs = new Map<string, VideoOptimizeJob>();
  const verifiedClassroomAdminCache = new Map<
    string,
    { userId: string; expiresAt: number }
  >();

  function cleanupExpiredOptimizeJobs(): void {
    const now = Date.now();
    for (const [id, job] of videoOptimizeJobs.entries()) {
      const isStaleUploading =
        job.status === 'uploading' && now - job.updatedAt > STALE_UPLOADING_MS;
      if (isStaleUploading || now - job.updatedAt > JOB_TTL_MS) {
        try {
          fs.rmSync(job.dir, { recursive: true, force: true });
        } catch {
          // Ignore cleanup errors
        }
        videoOptimizeJobs.delete(id);
      }
    }
  }

  async function verifyClassroomAdminBearer(
    req: Request
  ): Promise<
    | { ok: true; userId: string; token: string }
    | { ok: false; status: number; error: string }
  > {
    const supabaseServerConfigured =
      SUPABASE_URL.length > 0 &&
      SUPABASE_ANON_KEY.length > 0 &&
      SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
      SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

    if (!supabaseServerConfigured) {
      return { ok: false, status: 503, error: 'Optimizer service unavailable' };
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match ? match[1].trim() : '';
    if (!token) {
      return { ok: false, status: 401, error: 'Authentication required' };
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const cachedAdmin = verifiedClassroomAdminCache.get(tokenHash);
    if (cachedAdmin && cachedAdmin.expiresAt > Date.now()) {
      return { ok: true, userId: cachedAdmin.userId, token };
    }

    try {
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
      const authRes = await fetch(`${baseUrl}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!authRes.ok) {
        verifiedClassroomAdminCache.delete(tokenHash);
        return { ok: false, status: 401, error: 'Unauthorized' };
      }
      const userData = (await authRes.json()) as { id?: string; email?: string };
      if (!userData?.id || typeof userData.id !== 'string') {
        return { ok: false, status: 401, error: 'Unauthorized' };
      }

      const effectiveEmail = getEffectiveAdminEmail();
      if (
        effectiveEmail &&
        typeof userData.email === 'string' &&
        userData.email.trim().toLowerCase() === effectiveEmail
      ) {
        verifiedClassroomAdminCache.set(tokenHash, {
          userId: userData.id,
          expiresAt: Date.now() + 90_000,
        });
        return { ok: true, userId: userData.id, token };
      }

      const profRes = await fetch(
        `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=role&limit=1`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (profRes.ok) {
        const rows = (await profRes.json()) as Array<{ role?: string }>;
        const role = (rows[0]?.role || '').trim().toLowerCase();
        if (role === 'admin' || role === 'super_admin') {
          verifiedClassroomAdminCache.set(tokenHash, {
            userId: userData.id,
            expiresAt: Date.now() + 90_000,
          });
          return { ok: true, userId: userData.id, token };
        }
      }
      return { ok: false, status: 403, error: 'Admin access required' };
    } catch {
      return { ok: false, status: 500, error: 'Unable to verify admin session' };
    }
  }

  function probeVideoMetadata(inputPath: string): Promise<{
    durationSec: number;
    width: number;
    height: number;
    hasAudio: boolean;
  }> {
    return new Promise((resolve, reject) => {
      const proc = spawn(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration:stream=codec_type,width,height',
          '-of',
          'json',
          inputPath,
        ],
        { shell: false }
      );
      let out = '';
      let errOut = '';
      proc.stdout.on('data', (d: Buffer) => {
        out += d.toString();
      });
      proc.stderr.on('data', (d: Buffer) => {
        errOut += d.toString();
      });
      proc.on('error', (err) => reject(err));
      proc.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(errOut || `ffprobe exited with ${code}`));
          return;
        }
        try {
          const parsed = JSON.parse(out) as {
            format?: { duration?: string | number };
            streams?: Array<{
              codec_type?: string;
              width?: number;
              height?: number;
            }>;
          };
          const durationSec = Math.max(0, Number(parsed.format?.duration || 0));
          const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
          const hasAudio = Boolean(
            parsed.streams?.some((s) => s.codec_type === 'audio')
          );
          resolve({
            durationSec,
            width: Number(videoStream?.width || 1280),
            height: Number(videoStream?.height || 720),
            hasAudio,
          });
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  function parseFfmpegTimeSeconds(line: string): number | null {
    const match = /time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(line);
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    const s = Number(match[3]);
    if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) {
      return null;
    }
    return h * 3600 + m * 60 + s;
  }

  async function uploadBufferToSupabaseStorage(params: {
    token: string;
    bucket: string;
    objectPath: string;
    body: Buffer | Uint8Array;
    contentType: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const encodedPath = params.objectPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const url = `${baseUrl}/storage/v1/object/${encodeURIComponent(params.bucket)}/${encodedPath}`;
    const payload = Buffer.from(params.body);

    let lastError = 'Storage upload failed.';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${params.token}`,
            'Content-Type': params.contentType,
            'x-upsert': 'true',
            'cache-control': '3600',
          },
          body: payload,
          signal: AbortSignal.timeout(120_000),
        });

        if (res.ok) {
          return { ok: true };
        }

        let msg = `Storage upload failed (${res.status})`;
        try {
          const errJson = (await res.json()) as { message?: string; error?: string };
          msg = errJson.message || errJson.error || msg;
        } catch {
          // Ignore parse error
        }
        lastError = msg;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          return { ok: false, error: msg };
        }
      } catch (err) {
        lastError =
          err instanceof Error && err.message
            ? err.message
            : 'Network error while saving video.';
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      }
    }

    return { ok: false, error: lastError };
  }

  async function runClassroomVideoOptimization(
    job: VideoOptimizeJob,
    params: { bucket: string; targetPath: string; token: string }
  ): Promise<void> {
    try {
      job.status = 'processing';
      job.stage = 'analyzing';
      job.progressPct = 5;
      job.message = 'Analyzing video resolution & audio...';
      job.updatedAt = Date.now();

      const meta = await probeVideoMetadata(job.inputPath);
      job.durationSec = meta.durationSec;

      const targetTotalBytes = 44 * 1024 * 1024;
      const safeDuration = Math.max(5, meta.durationSec || 60);
      const audioBps = meta.hasAudio ? 96_000 : 0;
      const rawVideoKbps = Math.floor(
        ((targetTotalBytes * 8) / safeDuration - audioBps) / 1000
      );
      // Maintain crisp 720p HD floor at 260 kbps so board/slide text stays sharp
      const targetVideoKbps = Math.max(260, Math.min(1400, rawVideoKbps));

      job.stage = 'optimizing';
      job.progressPct = 10;
      job.message = 'Optimizing to crisp 720p HD...';
      job.updatedAt = Date.now();

      const vf =
        "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2";

      // Cap FFmpeg to 1 encoding/filter thread so Node.js & Cloud Run health checks never starve
      const ffmpegArgs = [
        '-y',
        '-threads',
        '1',
        '-filter_threads',
        '1',
        '-i',
        job.inputPath,
        '-vf',
        vf,
        '-c:v',
        'libx264',
        '-preset',
        'superfast',
        '-profile:v',
        'high',
        '-level',
        '4.0',
        '-pix_fmt',
        'yuv420p',
        '-b:v',
        `${targetVideoKbps}k`,
        '-maxrate',
        `${Math.round(targetVideoKbps * 1.25)}k`,
        '-bufsize',
        `${targetVideoKbps * 2}k`,
        ...(meta.hasAudio
          ? ['-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-ar', '44100']
          : ['-an']),
        '-max_muxing_queue_size',
        '1024',
        '-movflags',
        '+faststart',
        job.outputPath,
      ];

      await new Promise<void>((resolve, reject) => {
        const proc = spawn('ffmpeg', ffmpegArgs, { shell: false });
        if (typeof proc.pid === 'number') {
          try {
            os.setPriority(proc.pid, os.constants.priority.PRIORITY_LOW);
          } catch {
            // Ignore priority errors on restricted runtimes
          }
        }
        let lastStderr = '';
        proc.stderr.on('data', (chunk: Buffer) => {
          const text = chunk.toString();
          lastStderr = (lastStderr + text).slice(-2000);
          if (meta.durationSec > 0) {
            const sec = parseFfmpegTimeSeconds(text);
            if (sec !== null) {
              const ratio = Math.max(0, Math.min(1, sec / meta.durationSec));
              job.progressPct = Math.round(10 + ratio * 72);
              job.updatedAt = Date.now();
            }
          }
        });
        proc.on('error', (err) => reject(err));
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(lastStderr || `FFmpeg exited with code ${code}`));
        });
      });

      // Remove raw source immediately to free /tmp memory
      try {
        if (fs.existsSync(job.inputPath)) await fs.promises.unlink(job.inputPath);
      } catch {
        // Ignore
      }

      const outStat = await fs.promises.stat(job.outputPath);
      const outputSize = outStat.size;
      if (outputSize <= 0) {
        throw new Error('Optimized video output was empty.');
      }

      const outMeta = await probeVideoMetadata(job.outputPath).catch(() => ({
        width: Math.min(1280, meta.width),
        height: Math.min(720, meta.height),
        durationSec: meta.durationSec,
        hasAudio: meta.hasAudio,
      }));
      job.width = outMeta.width;
      job.height = outMeta.height;
      job.fileSize = outputSize;

      job.stage = 'saving';
      job.progressPct = 85;
      job.message = 'Saving optimized HD video to secure storage...';
      job.updatedAt = Date.now();

      if (outputSize <= SUPABASE_SINGLE_FILE_SAFE_BYTES) {
        const fileBuf = await fs.promises.readFile(job.outputPath);
        const up = await uploadBufferToSupabaseStorage({
          token: params.token,
          bucket: params.bucket,
          objectPath: params.targetPath,
          body: fileBuf,
          contentType: 'video/mp4',
        });
        if (!up.ok) {
          throw new Error(up.error || 'Failed to upload optimized video.');
        }
        job.filePath = params.targetPath;
        job.isChunked = false;
      } else {
        // Extra-long HD lecture (>46 MB even at crisp 720p): split into <40 MB chunks
        const totalParts = Math.ceil(outputSize / SUPABASE_SPLIT_PART_BYTES);
        const parts: string[] = [];
        const fh = await fs.promises.open(job.outputPath, 'r');
        try {
          for (let i = 0; i < totalParts; i++) {
            const offset = i * SUPABASE_SPLIT_PART_BYTES;
            const len = Math.min(SUPABASE_SPLIT_PART_BYTES, outputSize - offset);
            const buf = Buffer.allocUnsafe(len);
            await fh.read(buf, 0, len, offset);

            const partName = `${params.targetPath}.part${String(i).padStart(3, '0')}`;
            const up = await uploadBufferToSupabaseStorage({
              token: params.token,
              bucket: params.bucket,
              objectPath: partName,
              body: buf,
              contentType: 'application/octet-stream',
            });
            if (!up.ok) {
              throw new Error(up.error || `Failed to upload part ${i + 1}.`);
            }
            parts.push(partName);
            job.progressPct = Math.min(97, Math.round(85 + ((i + 1) / totalParts) * 12));
            job.updatedAt = Date.now();
          }
        } finally {
          await fh.close();
        }

        const manifestPath = `${params.targetPath}.gcmanifest.json`;
        const manifestBody = Buffer.from(
          JSON.stringify({
            __gc_chunked: true,
            mimeType: 'video/mp4',
            totalSize: outputSize,
            parts,
          })
        );
        const mUp = await uploadBufferToSupabaseStorage({
          token: params.token,
          bucket: params.bucket,
          objectPath: manifestPath,
          body: manifestBody,
          contentType: 'application/json',
        });
        if (!mUp.ok) {
          throw new Error(mUp.error || 'Failed to upload video manifest.');
        }
        job.filePath = manifestPath;
        job.isChunked = true;
      }

      job.bucket = params.bucket;
      job.status = 'ready';
      job.stage = 'ready';
      job.progressPct = 100;
      job.message = 'Optimized 720p HD video ready.';
      job.updatedAt = Date.now();
    } catch (err) {
      job.status = 'error';
      job.stage = 'error';
      job.error =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to optimize video.';
      job.message = job.error;
      job.updatedAt = Date.now();
    } finally {
      try {
        await fs.promises.rm(job.dir, { recursive: true, force: true });
      } catch {
        // Ignore temp cleanup error
      }
    }
  }

  app.post('/api/classroom/optimize-init', async (req: Request, res: Response) => {
    cleanupExpiredOptimizeJobs();
    if (!checkAuthRateLimit(req, 'classroom_opt_init', 60)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const admin = await verifyClassroomAdminBearer(req);
    if (!admin.ok) {
      res.status(admin.status).json({ ok: false, error: admin.error });
      return;
    }

    const activeCount = Array.from(videoOptimizeJobs.values()).filter(
      (j) => j.status === 'uploading' || j.status === 'processing'
    ).length;
    if (activeCount >= 3) {
      res.status(429).json({
        ok: false,
        error: 'Server is busy optimizing another video. Switching to direct HD upload...',
      });
      return;
    }

    const body = (req.body || {}) as { fileName?: unknown; fileSize?: unknown };
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : 'video.mp4';
    const fileSize = Number(body.fileSize || 0);
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_OPTIMIZE_FILE_BYTES) {
      res.status(400).json({ ok: false, error: 'Video file size must be between 1 byte and 500 MB.' });
      return;
    }

    const jobId = crypto.randomUUID();
    const dir = path.join(os.tmpdir(), `gc_opt_${jobId}`);
    await fs.promises.mkdir(dir, { recursive: true });

    const job: VideoOptimizeJob = {
      id: jobId,
      adminUserId: admin.userId,
      dir,
      inputPath: path.join(dir, 'input.bin'),
      outputPath: path.join(dir, 'output.mp4'),
      originalName: fileName,
      originalSize: fileSize,
      receivedBytes: 0,
      nextChunkIndex: 0,
      status: 'uploading',
      stage: 'uploading',
      progressPct: 0,
      message: 'Receiving video chunks...',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    videoOptimizeJobs.set(jobId, job);

    res.json({
      ok: true,
      jobId,
      chunkSize: OPTIMIZE_UPLOAD_CHUNK_BYTES,
    });
  });

  app.post(
    '/api/classroom/optimize-chunk',
    express.raw({ type: 'application/octet-stream', limit: '20mb' }),
    async (req: Request, res: Response) => {
      const admin = await verifyClassroomAdminBearer(req);
      if (!admin.ok) {
        res.status(admin.status).json({ ok: false, error: admin.error });
        return;
      }

      const jobId = typeof req.query.jobId === 'string' ? req.query.jobId.trim() : '';
      const index = Number(req.query.index);
      if (!/^[0-9a-f-]{36}$/i.test(jobId) || !Number.isInteger(index) || index < 0) {
        res.status(400).json({ ok: false, error: 'Invalid upload chunk parameters' });
        return;
      }

      const job = videoOptimizeJobs.get(jobId);
      if (!job || job.adminUserId !== admin.userId || job.status !== 'uploading') {
        res.status(404).json({ ok: false, code: 'JOB_LOST', error: 'Upload session not found or expired' });
        return;
      }

      // Idempotent duplicate chunk retry support
      if (index === job.nextChunkIndex - 1) {
        job.updatedAt = Date.now();
        res.json({ ok: true, receivedBytes: job.receivedBytes });
        return;
      }

      if (index !== job.nextChunkIndex) {
        res.status(409).json({ ok: false, error: 'Unexpected chunk order' });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.byteLength === 0 || job.receivedBytes + buf.byteLength > MAX_OPTIMIZE_FILE_BYTES) {
        res.status(400).json({ ok: false, error: 'Invalid chunk size' });
        return;
      }

      try {
        await fs.promises.appendFile(job.inputPath, buf);
        job.receivedBytes += buf.byteLength;
        job.nextChunkIndex += 1;
        job.updatedAt = Date.now();
        res.json({ ok: true, receivedBytes: job.receivedBytes });
      } catch {
        res.status(500).json({ ok: false, error: 'Failed to store video chunk' });
      }
    }
  );

  app.post('/api/classroom/optimize-start', async (req: Request, res: Response) => {
    const admin = await verifyClassroomAdminBearer(req);
    if (!admin.ok) {
      res.status(admin.status).json({ ok: false, error: admin.error });
      return;
    }

    const body = (req.body || {}) as {
      jobId?: unknown;
      bucket?: unknown;
      targetPath?: unknown;
    };
    const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : '';
    const bucket = typeof body.bucket === 'string' ? body.bucket.trim() : '';
    const targetPath = typeof body.targetPath === 'string' ? body.targetPath.trim() : '';

    if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
      res.status(400).json({ ok: false, error: 'Invalid job ID' });
      return;
    }
    if (!ALLOWED_CLASSROOM_BUCKETS.has(bucket)) {
      res.status(400).json({ ok: false, error: 'Invalid storage bucket' });
      return;
    }
    if (
      targetPath.includes('..') ||
      !/^(google-classroom\/[a-z0-9_-]+\/videos|evs-project\/[a-z0-9_/-]+|examination\/[a-z0-9_/-]+|exam-portion\/[a-z0-9_/-]+|results\/[a-z0-9_/-]+|subject-resources\/[a-z0-9_/-]+|custom-tabs\/[a-z0-9_/-]+|pyq\/[a-z0-9_/-]+|announcements|drafts\/[a-z0-9_/-]+|uploads\/[a-z0-9_/-]+)\/[a-zA-Z0-9._-]+$/i.test(
        targetPath
      )
    ) {
      res.status(400).json({ ok: false, error: 'Invalid target storage path' });
      return;
    }

    const job = videoOptimizeJobs.get(jobId);
    if (!job || job.adminUserId !== admin.userId) {
      res.status(404).json({ ok: false, code: 'JOB_LOST', error: 'Upload session not found' });
      return;
    }
    if (job.status !== 'uploading') {
      res.json({ ok: true, status: job.status });
      return;
    }
    if (!fs.existsSync(job.inputPath) || job.receivedBytes <= 0) {
      res.status(400).json({ ok: false, error: 'No uploaded video bytes found' });
      return;
    }

    void runClassroomVideoOptimization(job, {
      bucket,
      targetPath,
      token: admin.token,
    });

    res.json({ ok: true, status: 'processing' });
  });

  app.get('/api/classroom/optimize-status/:jobId', async (req: Request, res: Response) => {
    const admin = await verifyClassroomAdminBearer(req);
    if (!admin.ok) {
      res.status(admin.status).json({ ok: false, error: admin.error });
      return;
    }

    const jobId = typeof req.params.jobId === 'string' ? req.params.jobId.trim() : '';
    const job = /^[0-9a-f-]{36}$/i.test(jobId) ? videoOptimizeJobs.get(jobId) : undefined;
    if (!job || job.adminUserId !== admin.userId) {
      res.status(404).json({ ok: false, code: 'JOB_LOST', error: 'Job not found' });
      return;
    }

    res.json({
      ok: true,
      status: job.status,
      stage: job.stage,
      progressPct: job.progressPct,
      message: job.message,
      filePath: job.filePath,
      bucket: job.bucket,
      fileSize: job.fileSize,
      originalSize: job.originalSize,
      width: job.width,
      height: job.height,
      isChunked: job.isChunked,
      error: job.error,
    });
  });

  // Student result read
  app.get('/api/student/result', async (req: Request, res: Response) => {
    const authCheck = await verifyStudentResultRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const name = String(req.query.name || '').trim();
    const rollNo = String(req.query.rollNo || '').trim();
    const division = String(req.query.division || '').trim();
    const studentId =
      authCheck.mode === 'student'
        ? authCheck.userId
        : String(req.query.studentId || '').trim();

    if (!name && !studentId) {
      res.status(400).json({ ok: false, error: 'Student identifier required.' });
      return;
    }

    const records = loadAllRecords();
    const idKey = makeRecordId({ name, rollNo, division, studentId });
    const found =
      authCheck.mode === 'student'
        ? records.find((r) => r.id === idKey) || null
        : records.find((r) => r.id === idKey) ||
          records.find(
            (r) =>
              r.student.name.trim().toLowerCase() === name.toLowerCase() &&
              r.student.rollNo.trim().toLowerCase() === rollNo.toLowerCase()
          ) ||
          null;

    res.json({ ok: true, record: found });
  });

  // Student result save (ONLY UT1 & Terminal editable)
  app.post('/api/student/result', async (req: Request, res: Response) => {
    const authCheck = await verifyStudentResultRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const body = (req.body || {}) as {
      student?: Partial<LoggedInStudentProfile>;
      marks?: unknown;
    };

    const studentName = String(body.student?.name || '').trim();
    const rollNo = String(body.student?.rollNo || '').trim();
    const division = String(body.student?.division || '').trim();
    const batch = String(body.student?.batch || '').trim();
    const studentId =
      authCheck.mode === 'student'
        ? authCheck.userId
        : body.student?.studentId
          ? String(body.student.studentId).trim()
          : undefined;

    if (!studentName || studentName.length > 120) {
      res.status(400).json({ ok: false, error: 'Valid student name required.' });
      return;
    }

    const records = loadAllRecords();
    const provisionalStudent: LoggedInStudentProfile = {
      name: studentName,
      rollNo: rollNo.slice(0, 32) || '--',
      division: division.slice(0, 16) || '--',
      batch: batch ? batch.slice(0, 16) : undefined,
      studentId,
    };
    const targetId = makeRecordId(provisionalStudent);
    const existingIdx = records.findIndex((r) => r.id === targetId);
    const existing = existingIdx >= 0 ? records[existingIdx] : null;

    const cleanStudent: LoggedInStudentProfile = {
      ...provisionalStudent,
      batch: provisionalStudent.batch || existing?.student?.batch,
    };

    const sanitized = sanitizeMarks(
      body.marks,
      existing ? existing.marks : null,
      false
    );
    if (!sanitized.ok) {
      res.status(400).json({ ok: false, error: sanitized.error });
      return;
    }

    const hasAnyInput = SUBJECT_IDS.some(
      (subj) =>
        sanitized.marks[subj].ut1.trim() !== '' ||
        sanitized.marks[subj].terminal.trim() !== ''
    );
    if (!hasAnyInput) {
      res
        .status(400)
        .json({ ok: false, error: 'Please enter your marks before saving.' });
      return;
    }

    const nowText = formatTimestampNow();
    const nextCount = (existing?.updateCount ?? 0) + 1;
    const updatedBy = `${cleanStudent.name} (Student)`;
    const updatedExams = detectUpdatedStudentExams(
      sanitized.marks,
      existing ? existing.marks : null
    );
    const examLabelText = updatedExams.join(' & ');
    const historyEntry: UpdateHistoryEntry = {
      id: crypto.randomUUID(),
      updateNumber: nextCount,
      updatedBy,
      updatedAt: nowText,
      note: `Student updated ${examLabelText} marks.`,
      marksSnapshot: sanitized.marks,
    };

    const nextRecord: StoredStudentRecord = {
      id: targetId,
      student: cleanStudent,
      marks: sanitized.marks,
      updateCount: nextCount,
      lastUpdatedBy: updatedBy,
      lastUpdatedAt: nowText,
      history: [historyEntry, ...(existing?.history || [])],
    };

    if (existingIdx >= 0) {
      records[existingIdx] = nextRecord;
    } else {
      records.unshift(nextRecord);
    }
    saveAllRecords(records);

    const notification: ResultUpdateNotification = {
      id: crypto.randomUUID(),
      studentKey: targetId,
      studentName: cleanStudent.name,
      rollNo: cleanStudent.rollNo,
      division: cleanStudent.division,
      batch: cleanStudent.batch,
      examNames: updatedExams,
      message: `${cleanStudent.name} (${cleanStudent.rollNo}) ne ${examLabelText} ke Marks Update kiye`,
      updatedAt: nowText,
      createdAtIso: new Date().toISOString(),
      read: false,
    };
    const existingNotifications = loadResultNotifications();
    saveResultNotifications([notification, ...existingNotifications]);

    res.json({ ok: true, record: nextRecord, notification });
  });

  // Super Admin status (never leaks personal admin email publicly)
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envPass = getConfiguredEnvPasscode();
    const storedAuth = readJsonFile<AdminAuthFile | null>(ADMIN_AUTH_FILE, null);
    const needsBootstrap = !envPass && !storedAuth?.passwordHash;

    res.json({
      adminName: ADMIN_NAME,
      needsBootstrap,
    });
  });

  // First-run Super Admin password bootstrap
  app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'admin_bootstrap')) {
      res.status(429).json({
        ok: false,
        error: 'Too many setup attempts. Please wait a few minutes.',
      });
      return;
    }

    const envPass = getConfiguredEnvPasscode();
    const existingAuth = readJsonFile<AdminAuthFile | null>(
      ADMIN_AUTH_FILE,
      null
    );
    if (envPass || existingAuth?.passwordHash) {
      res.status(403).json({
        ok: false,
        error: 'Super Admin account is already configured.',
      });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (ADMIN_EMAIL && email !== ADMIN_EMAIL) {
      res.status(403).json({
        ok: false,
        error: 'Email does not match configured Super Admin account.',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid Super Admin email address.',
      });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password must be between 8 and 128 characters.',
      });
      return;
    }

    const targetEmail = ADMIN_EMAIL || email;
    const record: AdminAuthFile = {
      email: targetEmail,
      passwordHash: hashPasswordScrypt(password),
      createdAt: new Date().toISOString(),
    };
    writeJsonFile(ADMIN_AUTH_FILE, record);

    const token = createAdminToken(targetEmail);
    res.json({ ok: true, token });
  });

  // Super Admin login
  app.post('/api/admin/login', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'admin_login')) {
      res.status(429).json({
        ok: false,
        error: 'Too many login attempts. Please wait a few minutes.',
      });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const effectiveEmail = getEffectiveAdminEmail();

    if (!effectiveEmail || email !== effectiveEmail || !password) {
      res.status(401).json({ ok: false, error: 'Invalid credentials.' });
      return;
    }

    const envPass = getConfiguredEnvPasscode();
    if (envPass) {
      if (!constantTimeStringMatch(password, envPass)) {
        res.status(401).json({ ok: false, error: 'Invalid credentials.' });
        return;
      }
      res.json({ ok: true, token: createAdminToken(effectiveEmail) });
      return;
    }

    const storedAuth = readJsonFile<AdminAuthFile | null>(ADMIN_AUTH_FILE, null);
    if (!storedAuth?.passwordHash) {
      res.status(403).json({
        ok: false,
        error: 'Please complete first-time password setup.',
      });
      return;
    }

    if (!verifyPasswordScrypt(password, storedAuth.passwordHash)) {
      res.status(401).json({ ok: false, error: 'Invalid credentials.' });
      return;
    }

    res.json({ ok: true, token: createAdminToken(effectiveEmail) });
  });

  // Super Admin list student results
  app.get(
    '/api/admin/students',
    requireAdminOrDashboardAuth,
    (_req: Request, res: Response) => {
      res.json({ ok: true, students: loadAllRecords() });
    }
  );

  // Super Admin live notifications when students update My Result
  app.get(
    '/api/admin/result-notifications',
    requireAdminOrDashboardAuth,
    (_req: Request, res: Response) => {
      res.json({ ok: true, notifications: loadResultNotifications() });
    }
  );

  app.post(
    '/api/admin/result-notifications/mark-read',
    requireAdminOrDashboardAuth,
    (req: Request, res: Response) => {
      const targetId =
        typeof req.body?.id === 'string' ? req.body.id.trim() : '';
      const updated = loadResultNotifications().map((n) =>
        !targetId || n.id === targetId ? { ...n, read: true } : n
      );
      saveResultNotifications(updated);
      res.json({ ok: true, notifications: updated });
    }
  );

  // Super Admin create/update full 5-column student result
  app.put(
    '/api/admin/students/:id',
    requireAdminOrDashboardAuth,
    (req: Request, res: Response) => {
      const rawId = String(req.params.id || '').trim();
      if (!rawId || rawId.length > 160) {
        res.status(400).json({ ok: false, error: 'Invalid student record ID.' });
        return;
      }

      const body = (req.body || {}) as {
        student?: Partial<LoggedInStudentProfile>;
        marks?: unknown;
      };
      const name = String(body.student?.name || '').trim();
      const rollNo = String(body.student?.rollNo || '').trim();
      const division = String(body.student?.division || '').trim();
      const batch = String(body.student?.batch || '').trim();

      if (!name || !rollNo || !division) {
        res.status(400).json({
          ok: false,
          error: 'Student Name, Roll No, and Division are required.',
        });
        return;
      }

      const records = loadAllRecords();
      const existingIdx = records.findIndex((r) => r.id === rawId);
      const existing = existingIdx >= 0 ? records[existingIdx] : null;

      const sanitized = sanitizeMarks(
        body.marks,
        existing ? existing.marks : null,
        true
      );
      if (!sanitized.ok) {
        res.status(400).json({ ok: false, error: sanitized.error });
        return;
      }

      const cleanStudent: LoggedInStudentProfile = {
        name: name.slice(0, 120),
        rollNo: rollNo.slice(0, 32),
        division: division.slice(0, 16),
        batch: batch ? batch.slice(0, 16) : existing?.student.batch,
        studentId: existing?.student.studentId || body.student?.studentId,
      };

      const nowText = formatTimestampNow();
      const nextCount = (existing?.updateCount ?? 0) + 1;
      const updatedBy = `${ADMIN_NAME} (Super Admin)`;
      const historyEntry: UpdateHistoryEntry = {
        id: crypto.randomUUID(),
        updateNumber: nextCount,
        updatedBy,
        updatedAt: nowText,
        note: 'Super Admin updated full exam marks.',
        marksSnapshot: sanitized.marks,
      };

      const nextRecord: StoredStudentRecord = {
        id: rawId,
        student: cleanStudent,
        marks: sanitized.marks,
        updateCount: nextCount,
        lastUpdatedBy: updatedBy,
        lastUpdatedAt: nowText,
        history: [historyEntry, ...(existing?.history || [])],
      };

      if (existingIdx >= 0) {
        records[existingIdx] = nextRecord;
      } else {
        records.unshift(nextRecord);
      }
      saveAllRecords(records);

      res.json({ ok: true, record: nextRecord });
    }
  );

  // =========================================================================
  // FYJC IT ONLINE EXAM PORTAL ENDPOINTS (data/portal-db.json & data/admin-auth.json)
  // =========================================================================

  app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
    const envCode = getConfiguredEnvPasscode();
    if (envCode.length > 0) {
      res.json({ configured: true, envOverride: true });
      return;
    }
    const existing = readExamAdminAuth();
    res.json({ configured: Boolean(existing), envOverride: false });
  });

  app.post('/api/admin/auth/claim', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'exam_claim')) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }
    const envCode = getConfiguredEnvPasscode();
    if (envCode.length > 0) {
      res.status(409).json({
        error: 'Admin passcode is already managed via environment secrets.',
      });
      return;
    }
    if (readExamAdminAuth()) {
      res.status(409).json({ error: 'Admin passcode has already been claimed.' });
      return;
    }
    const passcode =
      typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be between 6 and 128 characters.' });
      return;
    }
    const { salt, hash } = hashExamPasscode(passcode);
    writeExamAdminAuth({ salt, hash, claimedAt: new Date().toISOString() });
    res.json({ token: signExamAdminToken() });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'exam_login')) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }
    const passcode =
      typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envCode = getConfiguredEnvPasscode();
    if (envCode.length > 0) {
      if (!constantTimeStringMatch(passcode, envCode)) {
        res.status(401).json({ error: 'Invalid credentials.' });
        return;
      }
      res.json({ token: signExamAdminToken() });
      return;
    }

    const record = readExamAdminAuth();
    if (!record) {
      res.status(400).json({ error: 'Admin access not configured yet.' });
      return;
    }
    if (!verifyExamPasscodeAgainstRecord(passcode, record)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    res.json({ token: signExamAdminToken() });
  });

  app.get('/api/student/exams', (_req: Request, res: Response) => {
    const db = readExamDatabase();
    const published = db.exams
      .filter((e) => {
        const isPub =
          typeof e.isPublished === 'boolean'
            ? e.isPublished
            : e.status === 'published';
        const isAct = e.isActive !== false;
        return isPub && isAct;
      })
      .map((e) => sanitizeExamForStudent(normalizeExamPayload(e)));
    res.json({ exams: published });
  });

  app.post('/api/student/verify-invigilator', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'invigilator_code')) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }
    const paperId =
      typeof req.body?.paperId === 'string' ? req.body.paperId.trim() : '';
    const code =
      typeof req.body?.invigilatorCode === 'string'
        ? req.body.invigilatorCode.trim()
        : '';

    const db = readExamDatabase();
    const exam = db.exams.find((e) => {
      if (e.paperId !== paperId) return false;
      const isPub =
        typeof e.isPublished === 'boolean' ? e.isPublished : e.status === 'published';
      return isPub && e.isActive !== false;
    });
    if (!exam) {
      res.status(404).json({ error: 'Exam not found or not published.' });
      return;
    }
    const expected = (exam.invigilatorCode || '').trim();
    if (!expected || !constantTimeStringMatch(code, expected)) {
      res.status(401).json({ error: 'Invalid Invigilator Code. Contact Admin.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/student/verify-finish', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'invigilator_finish')) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }
    const paperId =
      typeof req.body?.paperId === 'string' ? req.body.paperId.trim() : '';
    const pwd =
      typeof req.body?.finishPassword === 'string'
        ? req.body.finishPassword.trim()
        : '';

    const db = readExamDatabase();
    const exam = db.exams.find((e) => {
      if (e.paperId !== paperId) return false;
      const isPub =
        typeof e.isPublished === 'boolean' ? e.isPublished : e.status === 'published';
      return isPub && e.isActive !== false;
    });
    if (!exam) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }
    const expectedPwd = (exam.invigilatorPassword || '1234').trim();
    if (!constantTimeStringMatch(pwd, expectedPwd)) {
      res
        .status(401)
        .json({ error: 'Invalid Invigilator Password. Contact Admin.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/student/submissions', async (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, 'exam_submission', 30)) {
      res.status(429).json({ error: 'Too many submissions. Please try again shortly.' });
      return;
    }

    const paperId =
      typeof req.body?.paperId === 'string' ? req.body.paperId.trim() : '';
    const seatNo =
      typeof req.body?.seatNo === 'string'
        ? req.body.seatNo.trim().toUpperCase()
        : '';
    if (!paperId || paperId.length > 64 || !/^[a-zA-Z0-9._-]+$/.test(paperId)) {
      res.status(400).json({ error: 'Invalid exam paper ID.' });
      return;
    }
    if (!seatNo || !/^[A-Z0-9_-]{1,32}$/.test(seatNo)) {
      res.status(400).json({ error: 'Invalid seat number.' });
      return;
    }

    const studentId =
      typeof req.body?.studentId === 'string'
        ? req.body.studentId.trim().slice(0, 64)
        : undefined;
    const studentName =
      typeof req.body?.studentName === 'string'
        ? req.body.studentName.trim().slice(0, 120)
        : 'Student';
    const division =
      typeof req.body?.division === 'string'
        ? req.body.division.trim().slice(0, 24)
        : '-';
    const rollNumber =
      typeof req.body?.rollNumber === 'string'
        ? req.body.rollNumber.trim().slice(0, 32)
        : '';
    const rawStream = req.body?.stream;
    const stream: StreamOption =
      rawStream === 'Science' || rawStream === 'Arts' ? rawStream : 'Commerce';

    const rawAnswers = req.body?.answers;
    const sanitizedAnswers: ExamAnswersMap = {};
    if (rawAnswers && typeof rawAnswers === 'object' && !Array.isArray(rawAnswers)) {
      const sectionEntries = Object.entries(rawAnswers as Record<string, unknown>);
      if (sectionEntries.length > 50) {
        res.status(400).json({ error: 'Too many answer sections submitted.' });
        return;
      }
      for (const [sectionId, sectionVal] of sectionEntries) {
        if (
          !sectionId ||
          sectionId.length > 64 ||
          !sectionVal ||
          typeof sectionVal !== 'object' ||
          Array.isArray(sectionVal)
        ) {
          continue;
        }
        const subEntries = Object.entries(sectionVal as Record<string, unknown>);
        if (subEntries.length > 200) {
          res.status(400).json({ error: 'Too many answer entries submitted.' });
          return;
        }
        const cleanSection: Record<string, string | string[] | Record<string, string>> = {};
        for (const [qId, ansVal] of subEntries) {
          if (!qId || qId.length > 64) continue;
          if (typeof ansVal === 'string') {
            cleanSection[qId] = ansVal.slice(0, 5000);
          } else if (Array.isArray(ansVal)) {
            cleanSection[qId] = ansVal
              .slice(0, 32)
              .map((item) =>
                typeof item === 'string'
                  ? item.slice(0, 500)
                  : String(item ?? '').slice(0, 500)
              );
          } else if (ansVal && typeof ansVal === 'object') {
            const pairEntries = Object.entries(ansVal as Record<string, unknown>).slice(0, 32);
            const cleanPairs: Record<string, string> = {};
            for (const [pk, pv] of pairEntries) {
              if (!pk || pk.length > 32) continue;
              cleanPairs[pk] =
                typeof pv === 'string' ? pv.slice(0, 200) : String(pv ?? '').slice(0, 200);
            }
            cleanSection[qId] = cleanPairs;
          } else if (typeof ansVal === 'number' || typeof ansVal === 'boolean') {
            cleanSection[qId] = String(ansVal);
          }
        }
        sanitizedAnswers[sectionId] = cleanSection;
      }
    }

    const rawSeconds = Number(req.body?.timeTakenSeconds);
    const timeTakenSeconds = Number.isFinite(rawSeconds)
      ? Math.min(14400, Math.max(1, Math.round(rawSeconds)))
      : 1;

    const db = readExamDatabase();
    const authHeader = req.headers.authorization || '';
    const tokenMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
    const bearerToken = tokenMatch ? tokenMatch[1].trim() : '';
    let isVerifiedAdmin = Boolean(bearerToken && verifyAdminToken(bearerToken));
    if (!isVerifiedAdmin && bearerToken) {
      const supabaseServerConfigured =
        SUPABASE_URL.length > 0 &&
        SUPABASE_ANON_KEY.length > 0 &&
        SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
        SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';
      if (supabaseServerConfigured) {
        try {
          const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
          const authRes = await fetch(`${baseUrl}/auth/v1/user`, {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${bearerToken}`,
            },
          });
          if (authRes.ok) {
            const userData = (await authRes.json()) as { id?: string; email?: string };
            const effectiveEmail = getEffectiveAdminEmail();
            if (
              effectiveEmail &&
              typeof userData?.email === 'string' &&
              userData.email.trim().toLowerCase() === effectiveEmail
            ) {
              isVerifiedAdmin = true;
            } else if (userData?.id) {
              const profRes = await fetch(
                `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userData.id)}&select=role&limit=1`,
                {
                  headers: {
                    apikey: SUPABASE_ANON_KEY,
                    Authorization: `Bearer ${bearerToken}`,
                  },
                }
              );
              if (profRes.ok) {
                const profRows = (await profRes.json()) as Array<{ role?: string }>;
                const role = (profRows[0]?.role || '').trim().toLowerCase();
                if (role === 'super_admin' || role === 'admin') {
                  isVerifiedAdmin = true;
                }
              }
            }
          }
        } catch {
          // treat as non-admin on lookup error
        }
      }
    }

    const exam = db.exams.find((e) => {
      if (e.paperId !== paperId) return false;
      if (isVerifiedAdmin) return true;
      const isPub =
        typeof e.isPublished === 'boolean' ? e.isPublished : e.status === 'published';
      return isPub && e.isActive !== false;
    });
    if (!exam) {
      res.status(404).json({ error: 'Exam paper not found or not published.' });
      return;
    }

    if (!isVerifiedAdmin) {
      const existingAttempt = db.submissions.find((s) => {
        if (s.paperId !== paperId) return false;
        if (studentId && s.studentId && s.studentId === studentId) return true;
        return s.seatNo.toUpperCase() === seatNo;
      });
      if (existingAttempt) {
        res.status(409).json({
          ok: false,
          alreadyAttempted: true,
          error: 'You have already attempted this test.',
          existingResult: existingAttempt,
        });
        return;
      }
    }

    const result = evaluateExamSubmission(
      exam,
      sanitizedAnswers,
      seatNo,
      stream,
      timeTakenSeconds,
      {
        studentId,
        studentName: studentName || 'Student',
        division: division || '-',
        rollNumber: rollNumber || seatNo.replace('FYJC_', ''),
        batch: `${exam.batchPrefix || 'B1'} (${studentName || 'Student'})`,
      }
    );

    const maxEvaluated =
      result.autoGradedMax > 0 ? result.autoGradedMax : result.totalPaperMarks;
    const notification: AdminNotification = {
      id: `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      message: `${result.studentName} (${result.seatNo}) has submitted ${result.paperId} - Marks ${result.autoGradedScore}/${maxEvaluated} - ${result.percentage}%`,
      studentName: result.studentName || 'Student',
      seatNo: result.seatNo,
      paperId: result.paperId,
      score: result.autoGradedScore,
      maxScore: maxEvaluated,
      percentage: result.percentage,
      createdAt: result.completedAt,
      read: false,
    };

    db.submissions.unshift(result);
    if (db.submissions.length > 2000) {
      db.submissions.length = 2000;
    }
    db.notifications.unshift(notification);
    if (db.notifications.length > 500) {
      db.notifications.length = 500;
    }
    writeExamDatabase(db);

    res.json({ result });
  });

  app.get('/api/student/submissions', async (req: Request, res: Response) => {
    const authCheck = await verifyStudentResultRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }
    let seatNo =
      typeof req.query.seatNo === 'string'
        ? req.query.seatNo.trim().toUpperCase()
        : '';
    if (seatNo && !/^[A-Z0-9_-]{1,32}$/.test(seatNo)) {
      res.status(400).json({ error: 'Invalid seat number.' });
      return;
    }

    if (authCheck.mode === 'student') {
      const authHeader = req.headers.authorization || '';
      const tokenMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
      const userToken = tokenMatch ? tokenMatch[1].trim() : '';
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
      if (baseUrl && SUPABASE_ANON_KEY && userToken) {
        try {
          const profRes = await fetch(
            `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authCheck.userId)}&select=roll_no,seat_no,role&limit=1`,
            {
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${userToken}`,
              },
            }
          );
          if (profRes.ok) {
            const profRows = (await profRes.json()) as Array<{
              roll_no?: string;
              seat_no?: string;
              role?: string;
            }>;
            const prof = profRows[0];
            const role = (prof?.role || '').trim().toLowerCase();
            if (role !== 'admin' && role !== 'super_admin') {
              const allowedSeats = new Set(
                [prof?.seat_no, prof?.roll_no]
                  .map((v) => String(v || '').trim().toUpperCase())
                  .filter(Boolean)
              );
              if (seatNo && allowedSeats.size > 0 && !allowedSeats.has(seatNo)) {
                res.status(403).json({ error: 'Forbidden: cannot view another student submission.' });
                return;
              }
              if (!seatNo && allowedSeats.size > 0) {
                seatNo = Array.from(allowedSeats)[0];
              }
            }
          }
        } catch {
          // Non-fatal fallback: do not leak other seat data
        }
      }
    }

    const db = readExamDatabase();
    const list = seatNo
      ? db.submissions.filter((s) => s.seatNo.toUpperCase() === seatNo)
      : [];
    res.json({ submissions: list });
  });

  app.get('/api/admin/exams', requireExamAdmin, (_req: Request, res: Response) => {
    const db = readExamDatabase();
    res.json({ exams: db.exams.map(normalizeExamPayload) });
  });

  app.post('/api/admin/exams', requireExamAdmin, (req: Request, res: Response) => {
    const db = readExamDatabase();
    const paper = normalizeExamPayload(req.body || {});
    if (db.exams.some((e) => e.paperId === paper.paperId)) {
      res.status(409).json({ error: `Paper ID "${paper.paperId}" already exists.` });
      return;
    }
    db.exams.unshift(paper);
    writeExamDatabase(db);
    res.status(201).json({ exam: paper });
  });

  app.put('/api/admin/exams/:paperId', requireExamAdmin, (req: Request, res: Response) => {
    const targetId = String(req.params.paperId || '');
    const db = readExamDatabase();
    const idx = db.exams.findIndex((e) => e.paperId === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Exam not found.' });
      return;
    }
    const existing = db.exams[idx];
    const updated = normalizeExamPayload({
      ...existing,
      ...(req.body || {}),
      createdAt: existing.createdAt,
    });

    if (
      updated.paperId !== targetId &&
      db.exams.some((e) => e.paperId === updated.paperId)
    ) {
      res.status(409).json({ error: `Paper ID "${updated.paperId}" already exists.` });
      return;
    }

    db.exams[idx] = updated;
    writeExamDatabase(db);
    res.json({ exam: updated });
  });

  app.post(
    '/api/admin/exams/:paperId/publish',
    requireExamAdmin,
    (req: Request, res: Response) => {
      const targetId = String(req.params.paperId || '');
      const db = readExamDatabase();
      const idx = db.exams.findIndex((e) => e.paperId === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      const existing = normalizeExamPayload(db.exams[idx]);
      const nextPublished =
        typeof req.body?.publish === 'boolean'
          ? req.body.publish
          : typeof req.body?.isPublished === 'boolean'
            ? req.body.isPublished
            : existing.isPublished;
      const nextActive =
        typeof req.body?.isActive === 'boolean'
          ? req.body.isActive
          : typeof req.body?.active === 'boolean'
            ? req.body.active
            : existing.isActive !== false;
      const updated = normalizeExamPayload({
        ...existing,
        status: nextPublished ? 'published' : 'draft',
        isPublished: nextPublished,
        isActive: nextActive,
        visibleToStudents: Boolean(nextPublished && nextActive),
        updatedAt: new Date().toISOString(),
      });
      db.exams[idx] = updated;
      writeExamDatabase(db);
      res.json({ exam: updated });
    }
  );

  app.delete(
    '/api/admin/exams/:paperId',
    requireExamAdmin,
    (req: Request, res: Response) => {
      const targetId = String(req.params.paperId || '');
      const db = readExamDatabase();
      const before = db.exams.length;
      db.exams = db.exams.filter((e) => e.paperId !== targetId);
      if (db.exams.length === before) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      writeExamDatabase(db);
      res.json({ ok: true });
    }
  );

  const requireExamOrDashboardAdmin = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match ? match[1].trim() : '';
    if (token && (verifyExamAdminToken(token) || verifyAdminToken(token))) {
      next();
      return;
    }
    await requireAdminOrDashboardAuth(req, res, next);
  };

  app.get(
    '/api/admin/submissions',
    requireExamOrDashboardAdmin,
    (_req: Request, res: Response) => {
      const db = readExamDatabase();
      res.json({ submissions: db.submissions });
    }
  );

  app.delete(
    '/api/admin/submissions/:attemptId',
    requireExamOrDashboardAdmin,
    (req: Request, res: Response) => {
      const attemptId =
        typeof req.params?.attemptId === 'string'
          ? decodeURIComponent(req.params.attemptId).trim()
          : '';
      if (!attemptId) {
        res.status(400).json({ ok: false, error: 'Attempt ID is required.' });
        return;
      }
      const db = readExamDatabase();
      const targetIdx = db.submissions.findIndex((s) => s.attemptId === attemptId);
      if (targetIdx === -1) {
        res.status(404).json({ ok: false, error: 'Student test attempt not found.' });
        return;
      }
      const [deleted] = db.submissions.splice(targetIdx, 1);
      writeExamDatabase(db);
      res.json({
        ok: true,
        deletedAttemptId: deleted.attemptId,
        paperId: deleted.paperId,
        seatNo: deleted.seatNo,
      });
    }
  );

  app.post(
    '/api/admin/submissions/reset-all',
    requireExamOrDashboardAdmin,
    (req: Request, res: Response) => {
      const paperId =
        typeof req.body?.paperId === 'string' ? req.body.paperId.trim() : '';
      const db = readExamDatabase();
      const before = db.submissions.length;
      db.submissions = paperId
        ? db.submissions.filter((s) => s.paperId !== paperId)
        : [];
      const deletedCount = before - db.submissions.length;
      writeExamDatabase(db);
      res.json({ ok: true, deletedCount });
    }
  );

  app.get(
    '/api/admin/notifications',
    requireExamAdmin,
    (_req: Request, res: Response) => {
      const db = readExamDatabase();
      res.json({ notifications: db.notifications });
    }
  );

  app.post(
    '/api/admin/notifications/mark-read',
    requireExamAdmin,
    (req: Request, res: Response) => {
      const id = typeof req.body?.id === 'string' ? req.body.id : '';
      const db = readExamDatabase();
      db.notifications = db.notifications.map((n) =>
        !id || n.id === id ? { ...n, read: true } : n
      );
      writeExamDatabase(db);
      res.json({ notifications: db.notifications });
    }
  );

  // =========================================================================
  // ACCOUNT LICENSE MANAGEMENT & GEMINI AI KEY GENERATION ENDPOINTS
  // =========================================================================

  const LICENSE_KEY_REGEX =
    /^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$/;
  const DEFAULT_LICENSE_VALID_TILL = '10 April 2027';
  const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  type ServerLicenseStatus = 'AWAITING' | 'ACTIVATED' | 'REJECTED' | 'DEACTIVATED';

  function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, private'
    );
    res.setHeader('Pragma', 'no-cache');
  }

  function containsUnsafeHtmlInput(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    return (
      /[<>]/.test(value) ||
      /<\s*script/i.test(value) ||
      /javascript\s*:/i.test(value) ||
      /\bon[a-z]+\s*=/i.test(value)
    );
  }

  function isValidLicenseKeyFormat(key: string): boolean {
    if (!LICENSE_KEY_REGEX.test(key)) return false;
    const hasUpper = /[A-HJ-NP-Z]/.test(key);
    const hasLower = /[a-hj-np-z]/.test(key);
    const hasDigit = /[2-9]/.test(key);
    return hasUpper && hasLower && hasDigit;
  }

  function isMissingTableResponse(status: number, bodyText: string): boolean {
    const lower = bodyText.toLowerCase();
    return (
      status === 404 ||
      lower.includes('42p01') ||
      lower.includes('pgrst205') ||
      lower.includes('does not exist') ||
      lower.includes('schema cache')
    );
  }

  interface VerifiedSupabaseUserContext {
    userId: string;
    email: string;
    token: string;
    isAdmin: boolean;
    profile: Record<string, unknown>;
  }

  async function verifySupabaseCaller(
    req: Request
  ): Promise<
    | { ok: true; ctx: VerifiedSupabaseUserContext }
    | { ok: false; status: number; error: string }
  > {
    const supabaseServerConfigured =
      SUPABASE_URL.length > 0 &&
      SUPABASE_ANON_KEY.length > 0 &&
      SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
      SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

    if (!supabaseServerConfigured) {
      return { ok: false, status: 503, error: 'Authentication service unavailable.' };
    }

    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match ? match[1].trim() : '';
    if (!token) {
      return { ok: false, status: 401, error: 'Authentication required.' };
    }

    try {
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
      const authRes = await fetch(`${baseUrl}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!authRes.ok) {
        return { ok: false, status: 401, error: 'Invalid or expired session.' };
      }

      const authUser = (await authRes.json()) as { id?: string; email?: string };
      if (!authUser?.id || typeof authUser.id !== 'string') {
        return { ok: false, status: 401, error: 'Unauthorized.' };
      }

      let profile: Record<string, unknown> = {};
      const profRes = await fetch(
        `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=*&limit=1`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (profRes.ok) {
        const rows = (await profRes.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(rows) && rows[0]) {
          profile = rows[0];
        }
      }

      // Fallback: match profile by verified Auth email when legacy profiles.id !== auth.uid()
      const authEmail = typeof authUser.email === 'string' ? authUser.email.trim().toLowerCase() : '';
      if (!profile.id && authEmail) {
        const escapedEmail = authEmail.replace(/[\\%_]/g, '\\$&');
        const byEmailRes = await fetch(
          `${baseUrl}/rest/v1/profiles?email=ilike.${encodeURIComponent(escapedEmail)}&select=*&limit=1`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (byEmailRes.ok) {
          const emailRows = (await byEmailRes.json()) as Array<Record<string, unknown>>;
          const matched = Array.isArray(emailRows) ? emailRows[0] : undefined;
          if (
            matched &&
            String(matched.email || '')
              .trim()
              .toLowerCase() === authEmail
          ) {
            profile = matched;
          }
        }
      }

      const role = String(profile.role || '').trim().toLowerCase();
      const email = (
        typeof profile.email === 'string' && profile.email
          ? profile.email
          : authUser.email || ''
      )
        .trim()
        .toLowerCase();
      const effectiveEmail = getEffectiveAdminEmail();
      const isAdmin =
        role === 'admin' ||
        role === 'super_admin' ||
        Boolean(effectiveEmail && email === effectiveEmail);

      return {
        ok: true,
        ctx: {
          userId: authUser.id,
          email,
          token,
          isAdmin,
          profile,
        },
      };
    } catch {
      return { ok: false, status: 500, error: 'Unable to verify caller session.' };
    }
  }

  const LICENSE_UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const LICENSE_LOWER_CHARS = 'abcdefghijkmnpqrstuvwxyz';
  const LICENSE_DIGIT_CHARS = '23456789';
  const LICENSE_ALL_CHARS =
    LICENSE_UPPER_CHARS + LICENSE_LOWER_CHARS + LICENSE_DIGIT_CHARS;

  function pickRandomChar(alphabet: string): string {
    return alphabet[crypto.randomInt(0, alphabet.length)];
  }

  function generateFallbackUniqueLicenseKey(existingKeys: Set<string>): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      const chars: string[] = [
        pickRandomChar(LICENSE_UPPER_CHARS),
        pickRandomChar(LICENSE_LOWER_CHARS),
        pickRandomChar(LICENSE_DIGIT_CHARS),
      ];
      for (let i = 3; i < 16; i++) {
        chars.push(pickRandomChar(LICENSE_ALL_CHARS));
      }
      for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        const tmp = chars[i];
        chars[i] = chars[j];
        chars[j] = tmp;
      }
      const candidate = `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
      if (isValidLicenseKeyFormat(candidate) && !existingKeys.has(candidate)) {
        return candidate;
      }
    }
    throw new Error('Unable to generate unique student license key.');
  }

  function deriveDeterministicValidKey(seedInput: string): string {
    const digest = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`fyjc-license:${seedInput}`)
      .digest();
    const chars: string[] = [];
    for (let i = 0; i < 16; i++) {
      chars.push(LICENSE_ALL_CHARS[digest[i] % LICENSE_ALL_CHARS.length]);
    }
    if (!/[A-HJ-NP-Z]/.test(chars.join(''))) {
      chars[0] = LICENSE_UPPER_CHARS[digest[16] % LICENSE_UPPER_CHARS.length];
    }
    if (!/[a-hj-np-z]/.test(chars.join(''))) {
      chars[5] = LICENSE_LOWER_CHARS[digest[17] % LICENSE_LOWER_CHARS.length];
    }
    if (!/[2-9]/.test(chars.join(''))) {
      chars[10] = LICENSE_DIGIT_CHARS[digest[18] % LICENSE_DIGIT_CHARS.length];
    }
    return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
  }

  async function generateUniqueAiLicenseKey(
    existingKeys: Set<string>,
    studentMeta: { name: string; email: string }
  ): Promise<string> {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return generateFallbackUniqueLicenseKey(existingKeys);
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    for (let attempt = 0; attempt < 3; attempt++) {
      const entropyHex = crypto.randomBytes(24).toString('hex');
      const nonceUuid = crypto.randomUUID();
      const prompt = [
        'Generate one high-entropy unique student account license key for FYJC Study Hub.',
        `Entropy Seed: ${entropyHex}-${nonceUuid}`,
        `Student Reference Hash: ${crypto
          .createHash('sha256')
          .update(`${studentMeta.email}|${studentMeta.name}|${attempt}|${entropyHex}`)
          .digest('hex')
          .slice(0, 16)}`,
        'Strict Rules:',
        '1) Exact format: XXXX-XXXX-XXXX-XXXX (four groups of 4 characters separated by hyphens).',
        '2) Allowed charset ONLY: ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789',
        '3) Strictly EXCLUDE confusing characters: 0, O, o, 1, l, I.',
        '4) Must include at least 1 uppercase letter, at least 1 lowercase letter, and at least 1 digit.',
        'Return only valid JSON matching the schema.',
      ].join('\n');

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                licenseKey: {
                  type: Type.STRING,
                  description:
                    'Unique 16-character alphanumeric license key in XXXX-XXXX-XXXX-XXXX format using only non-ambiguous characters.',
                },
              },
              required: ['licenseKey'],
            },
          },
        });

        const rawText = (response.text || '').trim();
        const parsed = JSON.parse(rawText) as { licenseKey?: unknown };
        const candidate =
          typeof parsed?.licenseKey === 'string' ? parsed.licenseKey.trim() : '';

        if (isValidLicenseKeyFormat(candidate) && !existingKeys.has(candidate)) {
          return candidate;
        }
      } catch {
        // Fallback to CSPRNG license key generator below so approval never blocks
        break;
      }
    }

    return generateFallbackUniqueLicenseKey(existingKeys);
  }

  async function writeLicenseAuditLog(params: {
    token: string;
    adminId: string;
    adminEmail: string;
    action: 'APPROVE' | 'REJECT' | 'DEACTIVATE' | 'ACTIVATE' | 'UPDATE_VALID_TILL';
    targetStudentId: string;
    targetStudentName: string;
    targetStudentEmail: string;
    details: string;
  }): Promise<void> {
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    try {
      await fetch(`${baseUrl}/rest/v1/license_audit_logs`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${params.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          {
            admin_id: params.adminId,
            admin_email: params.adminEmail,
            action: params.action,
            target_student_id: params.targetStudentId,
            target_student_name: params.targetStudentName,
            target_student_email: params.targetStudentEmail,
            details: params.details,
          },
        ]),
      });
    } catch {
      // Non-fatal if audit table insert fails
    }

    // Also mirror approve/reject/block/unblock/edit to admin_audit_logs for Dashboard unified log
    const mappedAction =
      params.action === 'APPROVE'
        ? 'approve'
        : params.action === 'REJECT'
        ? 'reject'
        : params.action === 'DEACTIVATE'
        ? 'block'
        : params.action === 'ACTIVATE'
        ? 'unblock'
        : 'edit';
    try {
      await fetch(`${baseUrl}/rest/v1/admin_audit_logs`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${params.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          {
            admin_id: params.adminId,
            admin_email: params.adminEmail,
            action: mappedAction,
            target_student_id: params.targetStudentId,
            target_student_email: params.targetStudentEmail,
            target_student_name: params.targetStudentName,
            details: params.details,
          },
        ]),
      });
    } catch {
      // Non-fatal
    }
  }

  const DEFAULT_LICENSE_VALIDITY_ISO = '2027-04-10';

  function formatLicenseValidityDisplay(raw: unknown): string {
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      if (val === DEFAULT_LICENSE_VALIDITY_ISO) {
        return DEFAULT_LICENSE_VALID_TILL;
      }
      const parsed = new Date(`${val}T00:00:00Z`);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        });
      }
    }
    return val;
  }

  function toLicenseValidityIso(raw: unknown): string {
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    if (!val || val.toLowerCase() === '10 april 2027') {
      return DEFAULT_LICENSE_VALIDITY_ISO;
    }
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return DEFAULT_LICENSE_VALIDITY_ISO;
  }

  function deriveInitialLicenseStatusFromProfile(
    profile: Record<string, unknown>
  ): ServerLicenseStatus {
    if (Boolean(profile.is_blocked)) {
      return 'DEACTIVATED';
    }
    const explicit = String(profile.license_status || '').trim().toLowerCase();
    if (explicit === 'deactivated') return 'DEACTIVATED';
    if (explicit === 'activated') return 'ACTIVATED';
    if (explicit === 'awaiting') return 'AWAITING';

    const approval = String(profile.approval_status || '').trim().toLowerCase();
    if (approval === 'rejected') {
      return 'DEACTIVATED';
    }
    if (approval === 'approved') {
      return 'ACTIVATED';
    }
    return 'AWAITING';
  }

  app.get('/api/student/license', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);

    // Strictly reject any studentId parameter tampering
    if (
      req.query.studentId !== undefined ||
      req.query.id !== undefined ||
      req.query.userId !== undefined
    ) {
      res.status(400).json({ ok: false, error: 'Student ID parameter is not allowed.' });
      return;
    }

    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const { ctx } = authCheck;
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const isBlocked = Boolean(ctx.profile.is_blocked);
    const approval = String(ctx.profile.approval_status || '').trim().toLowerCase();
    const profileLicStatus = String(ctx.profile.license_status || '').trim().toLowerCase();
    const profileLicKey = String(ctx.profile.license_key || '').trim();
    const profileValidityDisplay = formatLicenseValidityDisplay(ctx.profile.license_validity);
    const isApproved =
      !isBlocked &&
      profileLicStatus !== 'deactivated' &&
      profileLicStatus !== 'awaiting' &&
      (profileLicStatus === 'activated' || approval === 'approved');

    const ensureApprovedSelfHeal = async (
      fallbackKeySeed: string,
      existingValidTill?: string
    ): Promise<{ status: ServerLicenseStatus; licenseKey: string; validTill: string }> => {
      const candidateKey = isValidLicenseKeyFormat(profileLicKey)
        ? profileLicKey
        : await generateUniqueAiLicenseKey(new Set(), {
            name: String(ctx.profile.full_name || ctx.profile.first_name || 'Student'),
            email: ctx.email,
          }).catch(() => deriveDeterministicValidKey(fallbackKeySeed));
      const candidateValidTill =
        formatLicenseValidityDisplay(existingValidTill || profileValidityDisplay) ||
        DEFAULT_LICENSE_VALID_TILL;

      try {
        const rpcRes = await fetch(
          `${baseUrl}/rest/v1/rpc/ensure_my_approved_license`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              p_license_key: candidateKey,
              p_valid_till: candidateValidTill,
            }),
          }
        );
        if (rpcRes.ok) {
          const rpcData = (await rpcRes.json()) as Array<{
            license_status?: string;
            license_key?: string;
            valid_till?: string;
          }>;
          const healed = Array.isArray(rpcData) ? rpcData[0] : undefined;
          if (healed?.license_key && isValidLicenseKeyFormat(healed.license_key)) {
            return {
              status: 'ACTIVATED',
              licenseKey: healed.license_key,
              validTill:
                formatLicenseValidityDisplay(healed.valid_till) ||
                DEFAULT_LICENSE_VALID_TILL,
            };
          }
        }
      } catch {
        // Fallback below if RPC isn't executed yet
      }

      return {
        status: 'ACTIVATED',
        licenseKey: isValidLicenseKeyFormat(profileLicKey)
          ? profileLicKey
          : deriveDeterministicValidKey(fallbackKeySeed),
        validTill: candidateValidTill,
      };
    };

    try {
      const licRes = await fetch(
        `${baseUrl}/rest/v1/student_licenses?student_id=eq.${encodeURIComponent(ctx.userId)}&select=license_status,license_key,valid_till&limit=1`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }
      );

      if (!licRes.ok) {
        const errBody = await licRes.text().catch(() => '');
        if (isMissingTableResponse(licRes.status, errBody)) {
          if (isApproved) {
            res.json({
              ok: true,
              license: {
                status: 'ACTIVATED',
                licenseKey: isValidLicenseKeyFormat(profileLicKey)
                  ? profileLicKey
                  : deriveDeterministicValidKey(ctx.userId),
                validTill: profileValidityDisplay || DEFAULT_LICENSE_VALID_TILL,
              },
            });
            return;
          }
          res.json({
            ok: true,
            license: {
              status: deriveInitialLicenseStatusFromProfile(ctx.profile),
              licenseKey: '',
              validTill: '',
            },
          });
          return;
        }
        res.status(500).json({ ok: false, error: 'Unable to load account license.' });
        return;
      }

      const rows = (await licRes.json()) as Array<{
        license_status?: string;
        license_key?: string;
        valid_till?: string;
      }>;

      const row = rows?.[0];
      if (!row) {
        if (isApproved) {
          const healed = await ensureApprovedSelfHeal(ctx.userId);
          res.json({ ok: true, license: healed });
          return;
        }
        res.json({
          ok: true,
          license: {
            status: deriveInitialLicenseStatusFromProfile(ctx.profile),
            licenseKey: '',
            validTill: '',
          },
        });
        return;
      }

      let status = (String(row.license_status || 'AWAITING').toUpperCase()) as ServerLicenseStatus;
      let licenseKey = String(row.license_key || profileLicKey || '').trim();
      let validTill = formatLicenseValidityDisplay(row.valid_till || profileValidityDisplay);

      if (isBlocked || profileLicStatus === 'deactivated') {
        status = 'DEACTIVATED';
      } else if (profileLicStatus === 'awaiting') {
        status = 'AWAITING';
      } else if (profileLicStatus === 'activated') {
        status = 'ACTIVATED';
      } else if (approval === 'rejected') {
        status = 'DEACTIVATED';
      }

      if (
        status === 'ACTIVATED' &&
        !isValidLicenseKeyFormat(licenseKey)
      ) {
        const healed = await ensureApprovedSelfHeal(ctx.userId, validTill);
        status = healed.status;
        licenseKey = healed.licenseKey;
        validTill = healed.validTill;
      } else if (
        isApproved &&
        status === 'AWAITING' &&
        profileLicStatus !== 'awaiting'
      ) {
        const healed = await ensureApprovedSelfHeal(ctx.userId, validTill);
        status = healed.status;
        licenseKey = healed.licenseKey;
        validTill = healed.validTill;
      }

      // STRICT DISPLAY RULE: ONLY ACTIVATED accounts ever expose licenseKey & validTill
      const hideSensitiveValues = status !== 'ACTIVATED';
      res.json({
        ok: true,
        license: {
          status,
          licenseKey: hideSensitiveValues ? '' : licenseKey,
          validTill: hideSensitiveValues
            ? ''
            : validTill || DEFAULT_LICENSE_VALID_TILL,
        },
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to load account license.' });
    }
  });

  app.get('/api/admin/licenses', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);

    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    if (!authCheck.ctx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Forbidden: Super Admin access required.' });
      return;
    }

    const { ctx } = authCheck;
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

    try {
      let profRes = await fetch(
        `${baseUrl}/rest/v1/profiles?select=id,role,email,first_name,surname,full_name,roll_no,division,phone,profile_completed,approval_status,is_blocked,license_status,license_key,license_validity,created_at&order=created_at.desc`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }
      );

      if (!profRes.ok) {
        profRes = await fetch(
          `${baseUrl}/rest/v1/profiles?select=id,role,email,first_name,surname,full_name,roll_no,division,phone,profile_completed,approval_status,is_blocked,created_at&order=created_at.desc`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
            },
          }
        );
      }

      const licRes = await fetch(
        `${baseUrl}/rest/v1/student_licenses?select=student_id,license_status,license_key,valid_till,approved_at,updated_at,created_at`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }
      );

      if (!profRes.ok) {
        res.status(500).json({ ok: false, error: 'Unable to fetch students list.' });
        return;
      }

      const allProfiles = (await profRes.json()) as Array<Record<string, unknown>>;
      const profiles = allProfiles.filter((p) => {
        const r = String(p.role || '').trim().toLowerCase();
        return r !== 'admin' && r !== 'super_admin';
      });

      let migrationRequired = false;
      const licenseMap = new Map<string, Record<string, unknown>>();
      const existingKeys = new Set<string>();

      for (const p of allProfiles) {
        const pk = typeof p.license_key === 'string' ? p.license_key.trim() : '';
        if (pk) existingKeys.add(pk);
      }

      if (licRes.ok) {
        const licRows = (await licRes.json()) as Array<Record<string, unknown>>;
        for (const r of licRows) {
          if (r.student_id) {
            licenseMap.set(String(r.student_id), r);
          }
          if (typeof r.license_key === 'string' && r.license_key.trim()) {
            existingKeys.add(r.license_key.trim());
          }
        }
      } else {
        const errText = await licRes.text().catch(() => '');
        if (isMissingTableResponse(licRes.status, errText)) {
          migrationRequired = true;
        } else {
          res.status(500).json({ ok: false, error: 'Unable to fetch license records.' });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const autoHealRows: Array<Record<string, unknown>> = [];

      const records = profiles.map((p) => {
        const studentId = String(p.id || '');
        const lic = licenseMap.get(studentId);
        const firstName = String(p.first_name || '').trim();
        const surname = String(p.surname || '').trim();
        const fullName =
          [firstName, surname].filter(Boolean).join(' ') ||
          String(p.full_name || '').trim() ||
          'Student';
        const isBlocked = Boolean(p.is_blocked);
        const rawApproval = String(p.approval_status || 'pending').trim().toLowerCase();
        const approvalStatus: 'pending' | 'approved' | 'rejected' =
          rawApproval === 'approved' || rawApproval === 'rejected'
            ? rawApproval
            : 'pending';

        const pLicStatus = String(p.license_status || '').trim().toLowerCase();
        let status: ServerLicenseStatus =
          pLicStatus === 'deactivated'
            ? 'DEACTIVATED'
            : pLicStatus === 'activated'
            ? 'ACTIVATED'
            : pLicStatus === 'awaiting'
            ? 'AWAITING'
            : lic?.license_status
            ? (String(lic.license_status).toUpperCase() as ServerLicenseStatus)
            : deriveInitialLicenseStatusFromProfile(p);

        let licenseKey = String(p.license_key || lic?.license_key || '').trim();
        let validTill = formatLicenseValidityDisplay(lic?.valid_till || p.license_validity);
        let approvedAt = lic?.approved_at ? String(lic.approved_at) : null;

        if (isBlocked || pLicStatus === 'deactivated') {
          status = 'DEACTIVATED';
        } else if (pLicStatus === 'awaiting') {
          status = 'AWAITING';
        } else if (pLicStatus === 'activated') {
          status = 'ACTIVATED';
        } else if (approvalStatus === 'rejected') {
          status = 'DEACTIVATED';
        } else if (
          approvalStatus === 'approved' &&
          (status !== 'ACTIVATED' || !isValidLicenseKeyFormat(licenseKey))
        ) {
          status = 'ACTIVATED';
          if (!isValidLicenseKeyFormat(licenseKey)) {
            licenseKey = migrationRequired
              ? deriveDeterministicValidKey(studentId)
              : generateFallbackUniqueLicenseKey(existingKeys);
            existingKeys.add(licenseKey);
          }
          if (!validTill) {
            validTill = DEFAULT_LICENSE_VALID_TILL;
          }
          if (!approvedAt) {
            approvedAt = nowIso;
          }
          if (!migrationRequired && UUID_REGEX.test(studentId)) {
            autoHealRows.push({
              student_id: studentId,
              license_status: 'ACTIVATED',
              license_key: licenseKey,
              valid_till: validTill,
              approved_by: ctx.userId,
              approved_at: approvedAt,
              updated_by: ctx.userId,
              updated_at: nowIso,
            });
          }
        }

        // STRICT DISPLAY RULE: ONLY ACTIVATED accounts expose key & validity date
        const hideSensitive = status !== 'ACTIVATED';

        return {
          studentId,
          name: fullName,
          email: String(p.email || ''),
          rollNo: String(p.roll_no || ''),
          division: String(p.division || ''),
          phone: String(p.phone || ''),
          profileCompleted: Boolean(p.profile_completed),
          approvalStatus,
          isBlocked,
          status,
          licenseKey: hideSensitive ? '' : licenseKey,
          validTill: hideSensitive
            ? ''
            : validTill || DEFAULT_LICENSE_VALID_TILL,
          approvedAt,
          updatedAt: lic?.updated_at ? String(lic.updated_at) : null,
          createdAt: p.created_at ? String(p.created_at) : null,
        };
      });

      if (autoHealRows.length > 0 && !migrationRequired) {
        await fetch(`${baseUrl}/rest/v1/student_licenses?on_conflict=student_id`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify(autoHealRows),
        }).catch(() => undefined);
      }

      res.json({ ok: true, records, migrationRequired });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to load student licenses.' });
    }
  });

  app.get('/api/admin/license-audit-logs', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);

    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    if (!authCheck.ctx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Forbidden: Super Admin access required.' });
      return;
    }

    const { ctx } = authCheck;
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

    try {
      const logRes = await fetch(
        `${baseUrl}/rest/v1/license_audit_logs?select=*&order=created_at.desc&limit=150`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }
      );

      if (!logRes.ok) {
        const errText = await logRes.text().catch(() => '');
        if (isMissingTableResponse(logRes.status, errText)) {
          res.json({ ok: true, logs: [], migrationRequired: true });
          return;
        }
        res.status(500).json({ ok: false, error: 'Unable to fetch license audit logs.' });
        return;
      }

      const rows = (await logRes.json()) as Array<Record<string, unknown>>;
      const logs = rows.map((row) => ({
        id: String(row.id || ''),
        adminId: row.admin_id ? String(row.admin_id) : undefined,
        adminEmail: String(row.admin_email || 'Admin'),
        action: String(row.action || 'APPROVE'),
        targetStudentId: row.target_student_id ? String(row.target_student_id) : undefined,
        targetStudentName: String(row.target_student_name || 'Student'),
        targetStudentEmail: String(row.target_student_email || ''),
        details: String(row.details || ''),
        createdAt: String(row.created_at || new Date().toISOString()),
      }));

      res.json({ ok: true, logs });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to fetch license audit logs.' });
    }
  });

  app.post(
    '/api/admin/licenses/:studentId/approve',
    async (req: Request, res: Response) => {
      applyNoStoreHeaders(res);

      const authCheck = await verifySupabaseCaller(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }
      if (!authCheck.ctx.isAdmin) {
        res.status(403).json({ ok: false, error: 'Forbidden: Super Admin access required.' });
        return;
      }

      const studentId = String(req.params.studentId || '').trim();
      if (!UUID_REGEX.test(studentId)) {
        res.status(400).json({ ok: false, error: 'Invalid student ID.' });
        return;
      }

      const rawValidTill =
        typeof req.body?.validTill === 'string' ? req.body.validTill.trim() : '';
      if (containsUnsafeHtmlInput(rawValidTill)) {
        res.status(400).json({ ok: false, error: 'Invalid characters in Valid Till input.' });
        return;
      }
      if (rawValidTill.length > 64) {
        res.status(400).json({ ok: false, error: 'Valid Till text is too long.' });
        return;
      }

      const regenerate = req.body?.regenerate === true;
      const { ctx } = authCheck;
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

      try {
        const [studentRes, allLicRes] = await Promise.all([
          fetch(
            `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}&select=id,email,role,first_name,surname,full_name,approval_status,is_blocked&limit=1`,
            {
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${ctx.token}`,
              },
            }
          ),
          fetch(`${baseUrl}/rest/v1/student_licenses?select=student_id,license_key,valid_till`, {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
            },
          }),
        ]);

        if (!studentRes.ok) {
          res.status(500).json({ ok: false, error: 'Unable to verify target student.' });
          return;
        }
        const students = (await studentRes.json()) as Array<Record<string, unknown>>;
        const target = students[0];
        if (!target) {
          res.status(404).json({ ok: false, error: 'Student account not found.' });
          return;
        }
        const targetRole = String(target.role || '').trim().toLowerCase();
        if (targetRole === 'admin' || targetRole === 'super_admin') {
          res.status(400).json({ ok: false, error: 'Licenses apply only to student accounts.' });
          return;
        }

        if (!allLicRes.ok) {
          const errText = await allLicRes.text().catch(() => '');
          if (isMissingTableResponse(allLicRes.status, errText)) {
            res.status(503).json({
              ok: false,
              error:
                'License tables are not created yet. Please run the License SQL migration in Supabase SQL Editor first.',
            });
            return;
          }
          res.status(500).json({ ok: false, error: 'Unable to check existing license keys.' });
          return;
        }

        const existingRows = (await allLicRes.json()) as Array<{
          student_id?: string;
          license_key?: string;
          valid_till?: string;
        }>;
        const existingKeys = new Set<string>();
        let currentStudentRow: { license_key?: string; valid_till?: string } | undefined;

        for (const r of existingRows) {
          const key = typeof r.license_key === 'string' ? r.license_key.trim() : '';
          if (key) existingKeys.add(key);
          if (String(r.student_id || '') === studentId) {
            currentStudentRow = r;
          }
        }

        const targetName =
          [String(target.first_name || '').trim(), String(target.surname || '').trim()]
            .filter(Boolean)
            .join(' ') ||
          String(target.full_name || '').trim() ||
          String(target.email || 'Student');
        const targetEmail = String(target.email || '').trim().toLowerCase();

        const existingKey = (currentStudentRow?.license_key || '').trim();
        const licenseKey =
          !regenerate && existingKey && isValidLicenseKeyFormat(existingKey)
            ? existingKey
            : await generateUniqueAiLicenseKey(existingKeys, {
                name: targetName,
                email: targetEmail,
              });

        const validTill =
          rawValidTill ||
          (currentStudentRow?.valid_till || '').trim() ||
          DEFAULT_LICENSE_VALID_TILL;
        const nowIso = new Date().toISOString();

        const upsertRes = await fetch(
          `${baseUrl}/rest/v1/student_licenses?on_conflict=student_id`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
              Prefer: 'resolution=merge-duplicates,return=representation',
            },
            body: JSON.stringify([
              {
                student_id: studentId,
                license_status: 'ACTIVATED',
                license_key: licenseKey,
                valid_till: validTill,
                approved_by: ctx.userId,
                approved_at: nowIso,
                updated_by: ctx.userId,
                updated_at: nowIso,
              },
            ]),
          }
        );

        if (!upsertRes.ok) {
          const msg = await upsertRes.text().catch(() => '');
          res.status(500).json({
            ok: false,
            error: isMissingTableResponse(upsertRes.status, msg)
              ? 'License tables are not created yet. Please run the License SQL migration first.'
              : 'Unable to save activated license record.',
          });
          return;
        }

        // 1) Try atomic RPC from migration 023 / 032 first
        let profileUpdated = false;
        const licRpc = await fetch(
          `${baseUrl}/rest/v1/rpc/admin_set_student_license_status`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              p_student_id: studentId,
              p_license_status: 'activated',
              p_valid_till: validTill,
            }),
          }
        ).catch(() => null);
        if (licRpc && licRpc.ok) {
          profileUpdated = true;
        }

        // 2) Explicitly PATCH public.profiles so all columns stay synced (and clear any prior block)
        const patchProfRes = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}`,
          {
            method: 'PATCH',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              approval_status: 'approved',
              license_status: 'activated',
              license_key: licenseKey,
              license_validity: toLicenseValidityIso(validTill),
              is_blocked: false,
              blocked_at: null,
              blocked_by: null,
              updated_at: nowIso,
            }),
          }
        ).catch(() => null);
        if (patchProfRes && patchProfRes.ok) {
          profileUpdated = true;
        } else if (!profileUpdated) {
          const approvalRpc = await fetch(
            `${baseUrl}/rest/v1/rpc/set_student_approval`,
            {
              method: 'POST',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${ctx.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ p_student_id: studentId, p_status: 'approved' }),
            }
          ).catch(() => null);
          const unblockRpc = await fetch(
            `${baseUrl}/rest/v1/rpc/admin_set_student_block`,
            {
              method: 'POST',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${ctx.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ p_student_id: studentId, p_blocked: false }),
            }
          ).catch(() => null);
          if ((approvalRpc && approvalRpc.ok) || (unblockRpc && unblockRpc.ok)) {
            profileUpdated = true;
          }
        }

        if (!profileUpdated) {
          res.status(500).json({
            ok: false,
            error: 'Unable to update student profile status in database.',
          });
          return;
        }

        await writeLicenseAuditLog({
          token: ctx.token,
          adminId: ctx.userId,
          adminEmail: ctx.email,
          action: 'APPROVE',
          targetStudentId: studentId,
          targetStudentName: targetName,
          targetStudentEmail: targetEmail,
          details: `Approved student account & activated license (Valid Till: ${validTill})`,
        });

        res.json({
          ok: true,
          license: {
            studentId,
            status: 'ACTIVATED',
            licenseKey,
            validTill,
            approvedAt: nowIso,
            updatedAt: nowIso,
          },
        });
      } catch {
        res.status(500).json({ ok: false, error: 'Unable to approve student license.' });
      }
    }
  );

  app.post(
    '/api/admin/licenses/:studentId/reject',
    async (req: Request, res: Response) => {
      applyNoStoreHeaders(res);

      const authCheck = await verifySupabaseCaller(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }
      if (!authCheck.ctx.isAdmin) {
        res.status(403).json({ ok: false, error: 'Forbidden: Super Admin access required.' });
        return;
      }

      const studentId = String(req.params.studentId || '').trim();
      if (!UUID_REGEX.test(studentId)) {
        res.status(400).json({ ok: false, error: 'Invalid student ID.' });
        return;
      }

      const { ctx } = authCheck;
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

      try {
        const studentRes = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}&select=id,email,role,first_name,surname,full_name&limit=1`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
            },
          }
        );
        if (!studentRes.ok) {
          res.status(500).json({ ok: false, error: 'Unable to verify target student.' });
          return;
        }
        const students = (await studentRes.json()) as Array<Record<string, unknown>>;
        const target = students[0];
        if (!target) {
          res.status(404).json({ ok: false, error: 'Student account not found.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const upsertRes = await fetch(
          `${baseUrl}/rest/v1/student_licenses?on_conflict=student_id`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
              Prefer: 'resolution=merge-duplicates,return=representation',
            },
            body: JSON.stringify([
              {
                student_id: studentId,
                license_status: 'REJECTED',
                license_key: '',
                valid_till: '',
                updated_by: ctx.userId,
                updated_at: nowIso,
              },
            ]),
          }
        );

        if (!upsertRes.ok) {
          const msg = await upsertRes.text().catch(() => '');
          res.status(500).json({
            ok: false,
            error: isMissingTableResponse(upsertRes.status, msg)
              ? 'License tables are not created yet. Please run the License SQL migration first.'
              : 'Unable to reject student license.',
          });
          return;
        }

        const approvalRpc = await fetch(
          `${baseUrl}/rest/v1/rpc/set_student_approval`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_student_id: studentId, p_status: 'rejected' }),
          }
        );
        if (!approvalRpc.ok) {
          await fetch(
            `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}`,
            {
              method: 'PATCH',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${ctx.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ approval_status: 'rejected', updated_at: nowIso }),
            }
          );
        }

        const targetName =
          [String(target.first_name || '').trim(), String(target.surname || '').trim()]
            .filter(Boolean)
            .join(' ') ||
          String(target.full_name || '').trim() ||
          String(target.email || 'Student');
        const targetEmail = String(target.email || '').trim().toLowerCase();

        await writeLicenseAuditLog({
          token: ctx.token,
          adminId: ctx.userId,
          adminEmail: ctx.email,
          action: 'REJECT',
          targetStudentId: studentId,
          targetStudentName: targetName,
          targetStudentEmail: targetEmail,
          details: 'Rejected student account and cleared license key & validity',
        });

        res.json({
          ok: true,
          license: {
            studentId,
            status: 'REJECTED',
            licenseKey: '',
            validTill: '',
            updatedAt: nowIso,
          },
        });
      } catch {
        res.status(500).json({ ok: false, error: 'Unable to reject student license.' });
      }
    }
  );

  app.patch('/api/admin/licenses/:studentId', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);

    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    if (!authCheck.ctx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Forbidden: Super Admin access required.' });
      return;
    }

    const studentId = String(req.params.studentId || '').trim();
    if (!UUID_REGEX.test(studentId)) {
      res.status(400).json({ ok: false, error: 'Invalid student ID.' });
      return;
    }

    const body = (req.body || {}) as { status?: unknown; validTill?: unknown };
    const requestedStatus =
      typeof body.status === 'string' ? body.status.trim().toUpperCase() : undefined;
    const hasValidTill = body.validTill !== undefined;
    const requestedValidTill =
      typeof body.validTill === 'string' ? body.validTill.trim() : '';

    if (
      requestedStatus !== undefined &&
      requestedStatus !== 'AWAITING' &&
      requestedStatus !== 'ACTIVATED' &&
      requestedStatus !== 'DEACTIVATED'
    ) {
      res.status(400).json({ ok: false, error: 'Invalid status update value.' });
      return;
    }

    if (hasValidTill) {
      if (containsUnsafeHtmlInput(requestedValidTill)) {
        res.status(400).json({ ok: false, error: 'Invalid characters in Valid Till.' });
        return;
      }
      if (!requestedValidTill || requestedValidTill.length > 64) {
        res.status(400).json({
          ok: false,
          error: 'Valid Till must be between 1 and 64 characters.',
        });
        return;
      }
    }

    if (requestedStatus === undefined && !hasValidTill) {
      res.status(400).json({ ok: false, error: 'No updates provided.' });
      return;
    }

    const { ctx } = authCheck;
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

    try {
      const [studentRes, allLicRes] = await Promise.all([
        fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}&select=*&limit=1`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
            },
          }
        ),
        fetch(`${baseUrl}/rest/v1/student_licenses?select=student_id,license_status,license_key,valid_till,approved_at`, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }),
      ]);

      if (!studentRes.ok) {
        res.status(500).json({ ok: false, error: 'Unable to verify student account.' });
        return;
      }
      const students = (await studentRes.json()) as Array<Record<string, unknown>>;
      const target = students[0];
      if (!target) {
        res.status(404).json({ ok: false, error: 'Student not found.' });
        return;
      }

      const licTableMissing = !allLicRes.ok
        ? isMissingTableResponse(allLicRes.status, await allLicRes.text().catch(() => ''))
        : false;

      if (!allLicRes.ok && !licTableMissing) {
        res.status(500).json({ ok: false, error: 'Unable to fetch license table.' });
        return;
      }

      const licRows = allLicRes.ok
        ? ((await allLicRes.json()) as Array<{
            student_id?: string;
            license_status?: string;
            license_key?: string;
            valid_till?: string;
            approved_at?: string | null;
          }>)
        : [];
      const existingKeys = new Set<string>();
      let existingRow: (typeof licRows)[number] | undefined;

      for (const r of licRows) {
        const k = typeof r.license_key === 'string' ? r.license_key.trim() : '';
        if (k) existingKeys.add(k);
        if (String(r.student_id || '') === studentId) {
          existingRow = r;
        }
      }

      const targetName =
        [String(target.first_name || '').trim(), String(target.surname || '').trim()]
          .filter(Boolean)
          .join(' ') ||
        String(target.full_name || '').trim() ||
        String(target.email || 'Student');
      const targetEmail = String(target.email || '').trim().toLowerCase();

      const nextStatus: ServerLicenseStatus =
        (requestedStatus as ServerLicenseStatus | undefined) ||
        ((existingRow?.license_status ||
          deriveInitialLicenseStatusFromProfile(target)) as ServerLicenseStatus);

      let nextKey = String(target.license_key || existingRow?.license_key || '').trim();
      if (!isValidLicenseKeyFormat(nextKey)) {
        nextKey = await generateUniqueAiLicenseKey(existingKeys, {
          name: targetName,
          email: targetEmail,
        });
      }

      const rawResolvedValidTill = hasValidTill
        ? requestedValidTill
        : formatLicenseValidityDisplay(existingRow?.valid_till || target.license_validity) ||
          DEFAULT_LICENSE_VALID_TILL;
      const nextValidTill =
        nextStatus === 'ACTIVATED' ? rawResolvedValidTill : '';

      const nowIso = new Date().toISOString();

      let profilesUpdated = false;

      // 1) Try atomic Admin RPC on public.profiles (Migration 023 / 032)
      if (requestedStatus) {
        const rpcRes = await fetch(
          `${baseUrl}/rest/v1/rpc/admin_set_student_license_status`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              p_student_id: studentId,
              p_license_status: requestedStatus.toLowerCase(),
              p_valid_till: nextStatus === 'ACTIVATED' ? nextValidTill : DEFAULT_LICENSE_VALID_TILL,
            }),
          }
        ).catch(() => null);

        if (rpcRes && rpcRes.ok) {
          profilesUpdated = true;
          const rpcRows = (await rpcRes.json().catch(() => [])) as Array<{
            license_key?: string;
            valid_till?: string;
          }>;
          const rpcRow = Array.isArray(rpcRows) ? rpcRows[0] : undefined;
          if (rpcRow?.license_key && isValidLicenseKeyFormat(rpcRow.license_key)) {
            nextKey = rpcRow.license_key.trim();
          }
        }
      }

      // 2) Explicitly persist authoritative fields on public.profiles (so DB never disagrees)
      if (requestedStatus === 'DEACTIVATED') {
        const patchRes = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}`,
          {
            method: 'PATCH',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              license_status: 'deactivated',
              license_key: nextKey,
              license_validity: null,
              is_blocked: true,
              blocked_at: nowIso,
              blocked_by: ctx.userId,
              updated_at: nowIso,
            }),
          }
        ).catch(() => null);
        if (patchRes && patchRes.ok) {
          profilesUpdated = true;
        } else if (!profilesUpdated) {
          const blockRpc = await fetch(`${baseUrl}/rest/v1/rpc/admin_set_student_block`, {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_student_id: studentId, p_blocked: true }),
          }).catch(() => null);
          if (blockRpc && blockRpc.ok) profilesUpdated = true;
        }
      } else if (requestedStatus === 'ACTIVATED') {
        const patchRes = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}`,
          {
            method: 'PATCH',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              license_status: 'activated',
              license_key: nextKey,
              license_validity: toLicenseValidityIso(nextValidTill),
              approval_status: 'approved',
              is_blocked: false,
              blocked_at: null,
              blocked_by: null,
              updated_at: nowIso,
            }),
          }
        ).catch(() => null);
        if (patchRes && patchRes.ok) {
          profilesUpdated = true;
        } else if (!profilesUpdated) {
          const approvalRpc = await fetch(`${baseUrl}/rest/v1/rpc/set_student_approval`, {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_student_id: studentId, p_status: 'approved' }),
          }).catch(() => null);
          const unblockRpc = await fetch(`${baseUrl}/rest/v1/rpc/admin_set_student_block`, {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_student_id: studentId, p_blocked: false }),
          }).catch(() => null);
          if ((approvalRpc && approvalRpc.ok) || (unblockRpc && unblockRpc.ok)) {
            profilesUpdated = true;
          }
        }
      } else if (requestedStatus === 'AWAITING') {
        const patchRes = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}`,
          {
            method: 'PATCH',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              license_status: 'awaiting',
              license_key: nextKey,
              license_validity: null,
              approval_status: 'pending',
              is_blocked: false,
              blocked_at: null,
              blocked_by: null,
              updated_at: nowIso,
            }),
          }
        ).catch(() => null);
        if (patchRes && patchRes.ok) {
          profilesUpdated = true;
        } else if (!profilesUpdated) {
          const approvalRpc = await fetch(`${baseUrl}/rest/v1/rpc/set_student_approval`, {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_student_id: studentId, p_status: 'pending' }),
          }).catch(() => null);
          if (approvalRpc && approvalRpc.ok) profilesUpdated = true;
        }
      } else if (hasValidTill) {
        const patchRes = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}`,
          {
            method: 'PATCH',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              license_validity:
                nextStatus === 'ACTIVATED' ? toLicenseValidityIso(nextValidTill) : null,
              updated_at: nowIso,
            }),
          }
        ).catch(() => null);
        if (patchRes && patchRes.ok) {
          profilesUpdated = true;
        }
      }

      if (!profilesUpdated) {
        res.status(500).json({
          ok: false,
          error: 'Unable to update student status in database.',
        });
        return;
      }

      // 3) Explicitly sync student_licenses after profiles update (never leaving stale status)
      if (!licTableMissing) {
        const licPayload: Record<string, unknown> = {
          student_id: studentId,
          license_status: nextStatus,
          license_key: nextKey,
          valid_till: nextStatus === 'ACTIVATED' ? nextValidTill : '',
          updated_by: ctx.userId,
          updated_at: nowIso,
        };
        if (nextStatus === 'ACTIVATED') {
          licPayload.approved_by = ctx.userId;
          licPayload.approved_at = existingRow?.approved_at || nowIso;
        }
        await fetch(`${baseUrl}/rest/v1/student_licenses?on_conflict=student_id`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: JSON.stringify([licPayload]),
        }).catch(() => undefined);
      }

      const action: 'DEACTIVATE' | 'ACTIVATE' | 'UPDATE_VALID_TILL' =
        requestedStatus === 'DEACTIVATED'
          ? 'DEACTIVATE'
          : requestedStatus === 'ACTIVATED'
          ? 'ACTIVATE'
          : 'UPDATE_VALID_TILL';

      const details =
        requestedStatus === 'DEACTIVATED'
          ? 'Deactivated student account license'
          : requestedStatus === 'ACTIVATED'
          ? `Activated student account license (Valid Till: ${nextValidTill})`
          : requestedStatus === 'AWAITING'
          ? 'Set student account license status to Awaiting'
          : `Updated license Valid Till to "${nextValidTill}"`;

      await writeLicenseAuditLog({
        token: ctx.token,
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action,
        targetStudentId: studentId,
        targetStudentName: targetName,
        targetStudentEmail: targetEmail,
        details,
      });

      const hideSensitive = nextStatus !== 'ACTIVATED';
      res.json({
        ok: true,
        license: {
          studentId,
          status: nextStatus,
          licenseKey: hideSensitive ? '' : nextKey,
          validTill: hideSensitive ? '' : nextValidTill,
          updatedAt: nowIso,
        },
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to update license details.' });
    }
  });

  // --------------------------------------------------------------------------
  // ACCESS CONTROL (UNLIMITED OPEN REGISTRATION) & ADVERTISEMENTS
  // --------------------------------------------------------------------------
  app.get('/api/access-control/status', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const status = await computeAuthoritativeAccessStatus();
    res.json({
      ok: true,
      ...status,
    });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!checkAuthRateLimit(req, 'auth_register', 20)) {
      res.status(429).json({
        ok: false,
        message: 'Too many registration attempts. Please try again shortly.',
      });
      return;
    }

    const body = (req.body || {}) as {
      email?: unknown;
      password?: unknown;
      fullName?: unknown;
      firstName?: unknown;
      surname?: unknown;
      emailRedirectTo?: unknown;
    };

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const surname = typeof body.surname === 'string' ? body.surname.trim() : '';
    let emailRedirectTo: string | undefined;
    if (typeof body.emailRedirectTo === 'string' && body.emailRedirectTo.trim()) {
      try {
        const candidateUrl = new URL(body.emailRedirectTo.trim());
        if (candidateUrl.protocol === 'http:' || candidateUrl.protocol === 'https:') {
          const allowedHosts = new Set<string>();
          const headerHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
            .split(',')[0]
            .trim()
            .toLowerCase();
          if (headerHost) allowedHosts.add(headerHost);
          const originHeader = String(req.headers.origin || '').trim();
          if (originHeader) {
            try {
              allowedHosts.add(new URL(originHeader).host.toLowerCase());
            } catch {
              // ignore malformed origin header
            }
          }
          const configuredAppUrl = (process.env.APP_URL || '').trim();
          if (configuredAppUrl) {
            try {
              allowedHosts.add(new URL(configuredAppUrl).host.toLowerCase());
            } catch {
              // ignore malformed APP_URL
            }
          }
          if (allowedHosts.has(candidateUrl.host.toLowerCase())) {
            emailRedirectTo = candidateUrl.toString();
          }
        }
      } catch {
        emailRedirectTo = undefined;
      }
    }

    if (!email || !email.includes('@') || email.length > 254) {
      res.status(400).json({ ok: false, message: 'Please enter a valid email ID.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        ok: false,
        message: 'Password must be at least 6 characters long.',
      });
      return;
    }

    if (
      !SUPABASE_URL ||
      !SUPABASE_ANON_KEY ||
      SUPABASE_URL === 'YOUR_SUPABASE_URL' ||
      SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY'
    ) {
      res.status(503).json({
        ok: false,
        message: 'Account registration service is not configured.',
      });
      return;
    }

    try {
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

      // Enforce One Email ID = One Account Only (checks both profiles & auth.users)
      try {
        const dupRes = await fetch(
          `${baseUrl}/rest/v1/rpc/check_email_already_registered`,
          {
            method: 'POST',
            signal: AbortSignal.timeout(4000),
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_email: email }),
          }
        );
        if (dupRes.ok) {
          const alreadyExists = (await dupRes.json()) as unknown;
          if (alreadyExists === true) {
            res.status(409).json({
              ok: false,
              message: 'This Email ID is already registered. Please Login.',
            });
            return;
          }
        }
      } catch {
        // Proceed to Supabase signup duplicate checks if pre-check RPC unavailable
      }

      const signupUrl = new URL(`${baseUrl}/auth/v1/signup`);
      if (emailRedirectTo) {
        signupUrl.searchParams.set('redirect_to', emailRedirectTo);
      }

      const signUpPayload: Record<string, unknown> = {
        email,
        password,
      };
      if (fullName || firstName || surname) {
        signUpPayload.data = {
          full_name: fullName,
          first_name: firstName,
          surname,
        };
      }

      const supabaseRes = await fetch(signupUrl.toString(), {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(signUpPayload),
      });

      const rawText = await supabaseRes.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        parsed = {};
      }

      if (!supabaseRes.ok) {
        const rawMsg = String(
          parsed.msg || parsed.error_description || parsed.message || ''
        ).trim();
        if (
          /already\s*registered|already\s*exists|user_already_exists|email.*already|duplicate/i.test(
            rawMsg
          )
        ) {
          res.status(409).json({
            ok: false,
            message: 'This Email ID is already registered. Please Login.',
          });
          return;
        }
        res.status(supabaseRes.status >= 400 ? supabaseRes.status : 400).json({
          ok: false,
          message: rawMsg || 'Unable to register account right now.',
        });
        return;
      }

      // Supabase GoTrue returns HTTP 200 with identities: [] when email is already registered (enumeration protection)
      const userPayload = (
        parsed.user && typeof parsed.user === 'object' ? parsed.user : parsed
      ) as { identities?: unknown[] };
      if (
        Array.isArray(userPayload.identities) &&
        userPayload.identities.length === 0
      ) {
        res.status(409).json({
          ok: false,
          message: 'This Email ID is already registered. Please Login.',
        });
        return;
      }

      const hasSession = Boolean(parsed.session);
      res.json({
        ok: true,
        user: parsed.user ?? null,
        session: parsed.session ?? null,
        requiresEmailVerification: !hasSession,
        message: hasSession
          ? 'Registration successful! Redirecting to your Dashboard...'
          : 'Registration successful! Please check your email (including Spam folder) to verify your account.',
      });
    } catch (err) {
      console.error('[Server][Register Error]', err);
      res.status(502).json({
        ok: false,
        message: 'Unable to reach account registration service.',
      });
    }
  });

  app.post('/api/auth/login-eligibility', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = getBearerTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ ok: false, allowed: false, message: 'Unauthorized' });
      return;
    }
    res.json({ ok: true, allowed: true, isFrozen: false });
  });

  app.get('/api/advertisement/active', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const active = getActiveAdvertisementFromStore();
    res.json({
      ok: true,
      advertisement: active,
      serverNow: new Date().toISOString(),
    });
  });

  app.get(
    '/api/admin/advertisements',
    requireAdminOrDashboardAuth,
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const store = readAdvertisementStore();
      res.json({
        ok: true,
        advertisements: store.advertisements,
      });
    }
  );

  app.post(
    '/api/admin/advertisements',
    requireAdminOrDashboardAuth,
    async (req: Request, res: Response) => {
      const body = (req.body || {}) as {
        text?: unknown;
        isPublished?: unknown;
        expiresAt?: unknown;
      };
      const rawText = typeof body.text === 'string' ? body.text.replace(/\r\n/g, '\n').trim() : '';
      if (!rawText) {
        res.status(400).json({ ok: false, error: 'Advertisement text is required.' });
        return;
      }
      if (rawText.length > 2000) {
        res.status(400).json({
          ok: false,
          error: 'Advertisement text must be 2000 characters or fewer.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const expiresAt =
        typeof body.expiresAt === 'string' && body.expiresAt.trim()
          ? body.expiresAt.trim()
          : null;

      const newAd: SiteAdvertisementRecord = {
        id: `ad_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        text: rawText,
        isPublished: Boolean(body.isPublished),
        expiresAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const store = readAdvertisementStore();
      store.advertisements = [newAd, ...store.advertisements];
      writeAdvertisementStore(store);

      void syncAdvertisementToSupabase(getBearerTokenFromRequest(req), 'upsert', newAd);
      res.status(201).json({
        ok: true,
        advertisement: newAd,
        advertisements: store.advertisements,
      });
    }
  );

  app.put(
    '/api/admin/advertisements/:id',
    requireAdminOrDashboardAuth,
    async (req: Request, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ ok: false, error: 'Invalid advertisement ID.' });
        return;
      }

      const store = readAdvertisementStore();
      const idx = store.advertisements.findIndex((item) => item.id === targetId);
      if (idx < 0) {
        res.status(404).json({ ok: false, error: 'Advertisement not found.' });
        return;
      }

      const existing = store.advertisements[idx];
      const body = (req.body || {}) as {
        text?: unknown;
        isPublished?: unknown;
        expiresAt?: unknown;
      };

      let nextText = existing.text;
      if (typeof body.text === 'string') {
        const cleaned = body.text.replace(/\r\n/g, '\n').trim();
        if (!cleaned) {
          res.status(400).json({ ok: false, error: 'Advertisement text cannot be empty.' });
          return;
        }
        if (cleaned.length > 2000) {
          res.status(400).json({
            ok: false,
            error: 'Advertisement text must be 2000 characters or fewer.',
          });
          return;
        }
        nextText = cleaned;
      }

      const nextPublished =
        typeof body.isPublished === 'boolean' ? body.isPublished : existing.isPublished;
      const nextExpiresAt =
        body.expiresAt === null
          ? null
          : typeof body.expiresAt === 'string' && body.expiresAt.trim()
          ? body.expiresAt.trim()
          : existing.expiresAt;

      const updated: SiteAdvertisementRecord = {
        ...existing,
        text: nextText,
        isPublished: nextPublished,
        expiresAt: nextExpiresAt,
        updatedAt: new Date().toISOString(),
      };

      store.advertisements[idx] = updated;
      writeAdvertisementStore(store);

      void syncAdvertisementToSupabase(getBearerTokenFromRequest(req), 'upsert', updated);
      res.json({
        ok: true,
        advertisement: updated,
        advertisements: store.advertisements,
      });
    }
  );

  app.delete(
    '/api/admin/advertisements/:id',
    requireAdminOrDashboardAuth,
    async (req: Request, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ ok: false, error: 'Invalid advertisement ID.' });
        return;
      }

      const store = readAdvertisementStore();
      const filtered = store.advertisements.filter((item) => item.id !== targetId);
      if (filtered.length === store.advertisements.length) {
        res.status(404).json({ ok: false, error: 'Advertisement not found.' });
        return;
      }

      store.advertisements = filtered;
      writeAdvertisementStore(store);

      void syncAdvertisementToSupabase(
        getBearerTokenFromRequest(req),
        'delete',
        undefined,
        targetId
      );
      res.json({
        ok: true,
        advertisements: store.advertisements,
      });
    }
  );

  // --------------------------------------------------------------------------
  // REGISTRATION CLOSED YELLOW BANNER (PUBLIC READ + ADMIN-ONLY CRUD)
  // --------------------------------------------------------------------------
  app.get('/api/registration-banner/active', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const active = getActiveRegistrationBannerFromStore();
    res.json({
      ok: true,
      banner: active,
      serverNow: new Date().toISOString(),
    });
  });

  app.get(
    '/api/admin/registration-banners',
    requireAdminOrDashboardAuth,
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const store = readRegistrationBannerStore();
      res.json({
        ok: true,
        banners: store.banners,
      });
    }
  );

  app.post(
    '/api/admin/registration-banners',
    requireAdminOrDashboardAuth,
    (req: Request, res: Response) => {
      const body = (req.body || {}) as {
        text?: unknown;
        bannerDate?: unknown;
        bannerTime?: unknown;
        isPublished?: unknown;
      };
      const rawText = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
      if (!rawText) {
        res.status(400).json({ ok: false, error: 'Banner text is required.' });
        return;
      }
      if (rawText.length > 500) {
        res.status(400).json({
          ok: false,
          error: 'Banner text must be 500 characters or fewer.',
        });
        return;
      }

      const bannerDate =
        typeof body.bannerDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.bannerDate.trim())
          ? body.bannerDate.trim()
          : '';
      const bannerTime =
        typeof body.bannerTime === 'string' && /^\d{2}:\d{2}$/.test(body.bannerTime.trim())
          ? body.bannerTime.trim()
          : '';
      const isPublished = Boolean(body.isPublished);
      const nowIso = new Date().toISOString();

      const newBanner: RegistrationClosedBannerRecord = {
        id: `banner_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        text: rawText,
        bannerDate,
        bannerTime,
        isPublished,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const store = readRegistrationBannerStore();
      const existingAdjusted = isPublished
        ? store.banners.map((b) => ({ ...b, isPublished: false }))
        : store.banners;
      store.banners = [newBanner, ...existingAdjusted];
      writeRegistrationBannerStore(store);

      res.status(201).json({
        ok: true,
        banner: newBanner,
        banners: store.banners,
      });
    }
  );

  app.put(
    '/api/admin/registration-banners/:id',
    requireAdminOrDashboardAuth,
    (req: Request, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ ok: false, error: 'Invalid banner ID.' });
        return;
      }

      const store = readRegistrationBannerStore();
      const idx = store.banners.findIndex((item) => item.id === targetId);
      if (idx < 0) {
        res.status(404).json({ ok: false, error: 'Banner not found.' });
        return;
      }

      const existing = store.banners[idx];
      const body = (req.body || {}) as {
        text?: unknown;
        bannerDate?: unknown;
        bannerTime?: unknown;
        isPublished?: unknown;
      };

      let nextText = existing.text;
      if (typeof body.text === 'string') {
        const cleaned = body.text.replace(/\s+/g, ' ').trim();
        if (!cleaned) {
          res.status(400).json({ ok: false, error: 'Banner text cannot be empty.' });
          return;
        }
        if (cleaned.length > 500) {
          res.status(400).json({
            ok: false,
            error: 'Banner text must be 500 characters or fewer.',
          });
          return;
        }
        nextText = cleaned;
      }

      const nextDate =
        typeof body.bannerDate === 'string'
          ? /^\d{4}-\d{2}-\d{2}$/.test(body.bannerDate.trim())
            ? body.bannerDate.trim()
            : ''
          : existing.bannerDate;
      const nextTime =
        typeof body.bannerTime === 'string'
          ? /^\d{2}:\d{2}$/.test(body.bannerTime.trim())
            ? body.bannerTime.trim()
            : ''
          : existing.bannerTime;
      const nextPublished =
        typeof body.isPublished === 'boolean' ? body.isPublished : existing.isPublished;

      const updated: RegistrationClosedBannerRecord = {
        ...existing,
        text: nextText,
        bannerDate: nextDate,
        bannerTime: nextTime,
        isPublished: nextPublished,
        updatedAt: new Date().toISOString(),
      };

      store.banners = store.banners.map((item, i) => {
        if (i === idx) return updated;
        return nextPublished ? { ...item, isPublished: false } : item;
      });
      writeRegistrationBannerStore(store);

      res.json({
        ok: true,
        banner: updated,
        banners: store.banners,
      });
    }
  );

  app.delete(
    '/api/admin/registration-banners/:id',
    requireAdminOrDashboardAuth,
    (req: Request, res: Response) => {
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ ok: false, error: 'Invalid banner ID.' });
        return;
      }

      const store = readRegistrationBannerStore();
      const filtered = store.banners.filter((item) => item.id !== targetId);
      if (filtered.length === store.banners.length) {
        res.status(404).json({ ok: false, error: 'Banner not found.' });
        return;
      }

      store.banners = filtered;
      writeRegistrationBannerStore(store);

      res.json({
        ok: true,
        banners: store.banners,
      });
    }
  );

  // --------------------------------------------------------------------------
  // ADMIN ACCOUNT TRACKING SYSTEM (LIVE DEVICE, IP, LOCATION & FORCE LOGOUT)
  // --------------------------------------------------------------------------
  const ipGeoCache = new Map<string, { location: string; expiresAt: number }>();

  function extractClientIp(req: Request): string {
    const cfIp = req.headers['cf-connecting-ip'];
    const fwd = req.headers['x-forwarded-for'];
    const realIp = req.headers['x-real-ip'];
    let candidate = '';
    if (typeof cfIp === 'string' && cfIp.trim()) {
      candidate = cfIp.trim();
    } else if (typeof fwd === 'string' && fwd.trim()) {
      candidate = fwd.split(',')[0].trim();
    } else if (Array.isArray(fwd) && fwd[0]) {
      candidate = String(fwd[0]).split(',')[0].trim();
    } else if (typeof realIp === 'string' && realIp.trim()) {
      candidate = realIp.trim();
    } else if (req.ip) {
      candidate = req.ip.trim();
    } else if (req.socket?.remoteAddress) {
      candidate = req.socket.remoteAddress.trim();
    }
    if (candidate.startsWith('::ffff:')) {
      candidate = candidate.slice(7);
    }
    if (candidate.length > 45) return '';
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(candidate) || /^[0-9a-fA-F:]+$/.test(candidate)) {
      return candidate;
    }
    return '';
  }

  function isPublicIpAddress(ip: string): boolean {
    if (!ip) return false;
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === 'localhost') return false;
    if (
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80:')
    ) {
      return false;
    }
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a === 10 || a === 127 || a === 0) return false;
      if (a === 192 && b === 168) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 169 && b === 254) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
    }
    return true;
  }

  async function resolveIpLocation(ip: string): Promise<string> {
    if (!ip) return 'Unknown';
    if (!isPublicIpAddress(ip)) return 'Local Network';

    const cached = ipGeoCache.get(ip);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.location;
    }

    let location = 'Unknown';
    try {
      const geoRes = await fetch(
        `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country`,
        { signal: AbortSignal.timeout(2200) }
      );
      if (geoRes.ok) {
        const data = (await geoRes.json()) as {
          success?: boolean;
          city?: string;
          region?: string;
          country?: string;
        };
        if (data?.success) {
          const parts = [data.city, data.region || data.country]
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .filter(Boolean);
          if (parts.length > 0) {
            location = parts.join(', ');
          }
        }
      }
    } catch {
      // Non-blocking fallback
    }

    if (ipGeoCache.size >= 500) {
      const firstKey = ipGeoCache.keys().next().value;
      if (firstKey) ipGeoCache.delete(firstKey);
    }
    ipGeoCache.set(ip, {
      location,
      expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    });
    return location;
  }

  function sanitizeTrackingField(value: unknown, maxLen: number, fallback = ''): string {
    if (typeof value !== 'string') return fallback;
    const cleaned = value.replace(/[\x00-\x1f\x7f]/g, '').trim();
    return cleaned ? cleaned.slice(0, maxLen) : fallback;
  }

  function isMissingColumnResponse(status: number, body: string): boolean {
    if (status !== 400 && status !== 404) return false;
    const lower = (body || '').toLowerCase();
    return (
      lower.includes('42703') ||
      lower.includes('pgrst204') ||
      lower.includes('column') ||
      lower.includes('phone')
    );
  }

  function isApprovedTrackingStudentProfile(profile: Record<string, unknown>, isAdmin: boolean): boolean {
    if (isAdmin) return false;
    const role = String(profile.role || '').trim().toLowerCase();
    const approvalStatus = String(profile.approval_status || '').trim().toLowerCase();
    const licenseStatus = String(profile.license_status || '').trim().toLowerCase();
    const isBlocked = profile.is_blocked === true;
    if (role !== 'student' || approvalStatus !== 'approved' || isBlocked) {
      return false;
    }
    return licenseStatus !== 'deactivated' && licenseStatus !== 'awaiting';
  }

  interface ServerMirrorTrackingRow {
    id: string;
    user_id: string;
    email: string;
    name: string;
    roll_no: string;
    phone: string;
    device_id: string;
    session_token: string;
    device_type: 'Mobile' | 'Tablet' | 'Laptop';
    device_name: string;
    browser: string;
    ip_address: string;
    location: string;
    login_at: string;
    last_seen_at: string;
    logout_at: string | null;
    is_active: boolean;
    force_logout: boolean;
  }

  function readTrackingMirror(): ServerMirrorTrackingRow[] {
    const raw = readJsonFile<{ rows?: ServerMirrorTrackingRow[] }>(LOGIN_TRACKING_MIRROR_FILE, {
      rows: [],
    });
    return Array.isArray(raw.rows) ? raw.rows : [];
  }

  function writeTrackingMirror(rows: ServerMirrorTrackingRow[]): void {
    const bounded = rows.slice(0, 2500);
    writeJsonFile(LOGIN_TRACKING_MIRROR_FILE, { rows: bounded });
  }

  function upsertMirrorLogin(row: Omit<ServerMirrorTrackingRow, 'id'>): ServerMirrorTrackingRow | { forceLogout: true } {
    const rows = readTrackingMirror();
    const existingIdx = rows.findIndex((r) => r.session_token === row.session_token);
    if (existingIdx >= 0) {
      const existing = rows[existingIdx];
      if (existing.force_logout) {
        return { forceLogout: true };
      }
      if (existing.is_active && !existing.logout_at) {
        existing.last_seen_at = row.last_seen_at;
        if ((!existing.ip_address || existing.ip_address === 'Unknown') && row.ip_address && row.ip_address !== 'Unknown') {
          existing.ip_address = row.ip_address;
        }
        if ((!existing.location || existing.location === 'Unknown') && row.location && row.location !== 'Unknown') {
          existing.location = row.location;
        }
        writeTrackingMirror(rows);
        return existing;
      }
    }
    const created: ServerMirrorTrackingRow = {
      id: `loc_${crypto.randomUUID()}`,
      ...row,
    };
    rows.unshift(created);
    writeTrackingMirror(rows);
    return created;
  }

  function heartbeatMirrorSession(
    sessionToken: string,
    ipAddress: string,
    location: string
  ): { found: boolean; ok: boolean; forceLogout: boolean } {
    const rows = readTrackingMirror();
    const idx = rows.findIndex((r) => r.session_token === sessionToken);
    if (idx < 0) return { found: false, ok: false, forceLogout: false };
    const row = rows[idx];
    if (row.force_logout) {
      return { found: true, ok: false, forceLogout: true };
    }
    if (!row.is_active || row.logout_at) {
      return { found: true, ok: false, forceLogout: false };
    }
    row.last_seen_at = new Date().toISOString();
    if ((!row.ip_address || row.ip_address === 'Unknown') && ipAddress && ipAddress !== 'Unknown') {
      row.ip_address = ipAddress;
    }
    if (
      (!row.location || row.location === 'Unknown' || row.location === 'Local Network') &&
      location &&
      location !== 'Unknown'
    ) {
      row.location = location;
    }
    writeTrackingMirror(rows);
    return { found: true, ok: true, forceLogout: false };
  }

  function logoutMirrorSession(userId: string, email: string, sessionToken: string, deviceId: string): void {
    const rows = readTrackingMirror();
    const nowIso = new Date().toISOString();
    const normalizedEmail = email.trim().toLowerCase();
    let changed = false;
    for (const row of rows) {
      if (!row.is_active) continue;
      const belongs =
        row.user_id === userId ||
        (normalizedEmail && row.email.trim().toLowerCase() === normalizedEmail);
      if (!belongs) continue;
      const matchesTarget = sessionToken
        ? row.session_token === sessionToken
        : deviceId
        ? row.device_id === deviceId
        : true;
      if (matchesTarget) {
        row.is_active = false;
        row.logout_at = row.logout_at || nowIso;
        row.last_seen_at = nowIso;
        changed = true;
      }
    }
    if (changed) {
      writeTrackingMirror(rows);
    }
  }

  function forceLogoutMirrorStudent(studentId: string, studentEmail: string): number {
    const rows = readTrackingMirror();
    const nowIso = new Date().toISOString();
    const targetEmail = studentEmail.trim().toLowerCase();
    let count = 0;
    for (const row of rows) {
      if (!row.is_active) continue;
      if (
        row.user_id === studentId ||
        (targetEmail && row.email.trim().toLowerCase() === targetEmail)
      ) {
        row.is_active = false;
        row.force_logout = true;
        row.logout_at = row.logout_at || nowIso;
        row.last_seen_at = nowIso;
        count += 1;
      }
    }
    if (count > 0) {
      writeTrackingMirror(rows);
    }
    return count;
  }

  function isMissingRpcResponse(status: number, bodyText: string): boolean {
    const lower = (bodyText || '').toLowerCase();
    return (
      status === 404 ||
      lower.includes('42883') ||
      lower.includes('pgrst202') ||
      lower.includes('could not find the function') ||
      lower.includes('does not exist')
    );
  }

  app.post('/api/tracking/login', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);
    if (!checkAuthRateLimit(req, 'tracking_login', 2000)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }

    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const { ctx } = authCheck;
    if (!isApprovedTrackingStudentProfile(ctx.profile, ctx.isAdmin)) {
      res.status(403).json({
        ok: false,
        error: 'Tracking applies only to approved active students.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const sessionToken = sanitizeTrackingField(body.sessionToken, 120);
    const deviceId = sanitizeTrackingField(body.deviceId, 120, 'unknown-device');
    const rawType = sanitizeTrackingField(body.deviceType, 24, 'Laptop');
    const deviceType =
      rawType === 'Mobile' || rawType === 'Tablet' || rawType === 'Laptop'
        ? rawType
        : 'Laptop';
    const deviceName = sanitizeTrackingField(body.deviceName, 120, 'Unknown Device');
    const browser = sanitizeTrackingField(body.browser, 80, 'Browser');

    if (!sessionToken) {
      res.status(400).json({ ok: false, error: 'Session token required.' });
      return;
    }

    const canonicalUserId =
      typeof ctx.profile.id === 'string' && UUID_REGEX.test(ctx.profile.id)
        ? ctx.profile.id
        : ctx.userId;

    const studentFullName =
      [
        sanitizeTrackingField(ctx.profile.first_name, 80),
        sanitizeTrackingField(ctx.profile.surname, 80),
      ]
        .filter(Boolean)
        .join(' ') ||
      sanitizeTrackingField(ctx.profile.full_name, 140) ||
      sanitizeTrackingField(body.name, 140) ||
      ctx.email ||
      'Student';
    const rollNo =
      sanitizeTrackingField(ctx.profile.roll_no, 40) ||
      sanitizeTrackingField(ctx.profile.seat_no, 40) ||
      sanitizeTrackingField(body.rollNo, 40);
    const phone =
      sanitizeTrackingField(ctx.profile.phone, 40) ||
      sanitizeTrackingField(ctx.profile.phone_number, 40) ||
      sanitizeTrackingField(ctx.profile.mobile, 40) ||
      sanitizeTrackingField(body.phone, 40);

    const ipAddress = extractClientIp(req) || 'Unknown';
    const location = await resolveIpLocation(ipAddress === 'Unknown' ? '' : ipAddress);
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const nowIso = new Date().toISOString();

    const mirrorRowPayload: Omit<ServerMirrorTrackingRow, 'id'> = {
      user_id: canonicalUserId,
      email: ctx.email,
      name: studentFullName,
      roll_no: rollNo,
      phone,
      device_id: deviceId,
      session_token: sessionToken,
      device_type: deviceType,
      device_name: deviceName,
      browser,
      ip_address: ipAddress,
      location,
      login_at: nowIso,
      last_seen_at: nowIso,
      logout_at: null,
      is_active: true,
      force_logout: false,
    };

    try {
      // Check if this session_token already exists in Supabase (prevents duplicate rows on race/refresh)
      const existingRes = await fetch(
        `${baseUrl}/rest/v1/login_tracking?session_token=eq.${encodeURIComponent(
          sessionToken
        )}&select=id,is_active,force_logout,logout_at&limit=1`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }
      );

      let missingTable = false;
      if (!existingRes.ok) {
        const msg = await existingRes.text().catch(() => '');
        if (isMissingTableResponse(existingRes.status, msg)) {
          missingTable = true;
        }
      } else {
        const rows = (await existingRes.json()) as Array<{
          id?: string;
          is_active?: boolean;
          force_logout?: boolean;
          logout_at?: string | null;
        }>;
        if (rows[0]) {
          if (rows[0].force_logout) {
            res.status(403).json({ ok: false, forceLogout: true });
            return;
          }
          if (rows[0].is_active && !rows[0].logout_at && rows[0].id) {
            await fetch(
              `${baseUrl}/rest/v1/login_tracking?id=eq.${encodeURIComponent(String(rows[0].id))}`,
              {
                method: 'PATCH',
                headers: {
                  apikey: SUPABASE_ANON_KEY,
                  Authorization: `Bearer ${ctx.token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ last_seen_at: nowIso }),
              }
            ).catch(() => undefined);
            res.json({ ok: true, sessionToken, ipAddress, location });
            return;
          }
        }
      }

      let dbSaved = false;

      if (!missingTable) {
        const baseRow: Record<string, unknown> = {
          user_id: ctx.userId,
          email: ctx.email,
          name: studentFullName,
          roll_no: rollNo,
          phone,
          device_id: deviceId,
          session_token: sessionToken,
          device_type: deviceType,
          device_name: deviceName,
          browser,
          ip_address: ipAddress,
          location,
          login_at: nowIso,
          last_seen_at: nowIso,
          is_active: true,
          force_logout: false,
        };

        let insertRes = await fetch(`${baseUrl}/rest/v1/login_tracking`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify([baseRow]),
        });

        if (!insertRes.ok) {
          const msg = await insertRes.text().catch(() => '');
          if (isMissingTableResponse(insertRes.status, msg)) {
            missingTable = true;
          } else if (isMissingColumnResponse(insertRes.status, msg)) {
            const { phone: _omit, ...fallbackRow } = baseRow;
            void _omit;
            insertRes = await fetch(`${baseUrl}/rest/v1/login_tracking`, {
              method: 'POST',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${ctx.token}`,
                'Content-Type': 'application/json',
                Prefer: 'return=minimal',
              },
              body: JSON.stringify([fallbackRow]),
            });
          } else {
            console.warn('[Tracking Login] Direct insert failed:', insertRes.status, msg.slice(0, 300));
          }
        }

        if (insertRes.ok) {
          dbSaved = true;
        }
      }

      // Fallback RPC (Migration 047) handles auth.uid() vs profiles.id mismatches & RLS safely
      if (!dbSaved) {
        const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/track_student_login`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_session_token: sessionToken,
            p_device_id: deviceId,
            p_device_type: deviceType,
            p_device_name: deviceName,
            p_browser: browser,
            p_ip_address: ipAddress,
            p_location: location,
            p_name: studentFullName,
            p_roll_no: rollNo,
            p_phone: phone,
          }),
        }).catch(() => null);

        if (rpcRes?.ok) {
          const rpcData = (await rpcRes.json().catch(() => ({}))) as {
            ok?: boolean;
            force_logout?: boolean;
          };
          if (rpcData.force_logout) {
            res.status(403).json({ ok: false, forceLogout: true });
            return;
          }
          if (rpcData.ok) {
            dbSaved = true;
          }
        }
      }

      // Emergency server mirror if Supabase table/RLS is unavailable so live tracking is never blank
      if (!dbSaved) {
        const mirrored = upsertMirrorLogin(mirrorRowPayload);
        if ('forceLogout' in mirrored) {
          res.status(403).json({ ok: false, forceLogout: true });
          return;
        }
      }

      res.json({ ok: true, sessionToken, ipAddress, location, missingTable: missingTable && !dbSaved });
    } catch (err) {
      console.warn('[Tracking Login] Exception, falling back to mirror:', err);
      const mirrored = upsertMirrorLogin(mirrorRowPayload);
      if ('forceLogout' in mirrored) {
        res.status(403).json({ ok: false, forceLogout: true });
        return;
      }
      res.json({ ok: true, sessionToken, ipAddress, location });
    }
  });

  app.post('/api/tracking/heartbeat', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);
    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const { ctx } = authCheck;
    const sessionToken = sanitizeTrackingField(req.body?.sessionToken, 120);
    if (!sessionToken) {
      res.status(400).json({ ok: false, error: 'Session token required.' });
      return;
    }

    if (!isApprovedTrackingStudentProfile(ctx.profile, ctx.isAdmin)) {
      res.json({ ok: false, forceLogout: true });
      return;
    }

    const ipAddress = extractClientIp(req) || '';
    const location = ipAddress ? await resolveIpLocation(ipAddress) : '';
    const mirrorStatus = heartbeatMirrorSession(sessionToken, ipAddress, location);
    if (mirrorStatus.found && mirrorStatus.forceLogout) {
      res.json({ ok: false, forceLogout: true });
      return;
    }

    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    try {
      const checkRes = await fetch(
        `${baseUrl}/rest/v1/login_tracking?session_token=eq.${encodeURIComponent(
          sessionToken
        )}&select=id,is_active,force_logout,logout_at,ip_address,location,last_seen_at&limit=1`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }
      );

      if (checkRes.ok) {
        const rows = (await checkRes.json()) as Array<{
          id?: string;
          is_active?: boolean;
          force_logout?: boolean;
          logout_at?: string | null;
          ip_address?: string;
          location?: string;
          last_seen_at?: string | null;
        }>;
        const row = rows[0];
        if (row) {
          if (row.force_logout === true || row.is_active === false || Boolean(row.logout_at)) {
            res.json({ ok: false, forceLogout: Boolean(row.force_logout) });
            return;
          }

          const needsIp = (!row.ip_address || row.ip_address === 'Unknown') && Boolean(ipAddress);
          const needsLocation =
            (!row.location || row.location === 'Unknown' || row.location === 'Local Network') &&
            Boolean(location) &&
            location !== 'Unknown';
          const lastSeenMs = row.last_seen_at ? Date.parse(row.last_seen_at) : 0;
          const isFresh = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs < 90_000;

          if (isFresh && !needsIp && !needsLocation) {
            res.json({ ok: true, forceLogout: false });
            return;
          }

          const patchBody: Record<string, unknown> = {
            last_seen_at: new Date().toISOString(),
          };
          if (needsIp) {
            patchBody.ip_address = ipAddress;
          }
          if (needsLocation) {
            patchBody.location = location;
          }

          await fetch(
            `${baseUrl}/rest/v1/login_tracking?id=eq.${encodeURIComponent(String(row.id))}`,
            {
              method: 'PATCH',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${ctx.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(patchBody),
            }
          ).catch(() => undefined);

          res.json({ ok: true, forceLogout: false });
          return;
        }
      }

      // Try SECURITY DEFINER heartbeat RPC (Migration 047)
      const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/track_student_heartbeat`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${ctx.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_session_token: sessionToken,
          p_ip_address: ipAddress,
          p_location: location,
        }),
      }).catch(() => null);

      if (rpcRes?.ok) {
        const rpcData = (await rpcRes.json().catch(() => ({}))) as {
          ok?: boolean;
          force_logout?: boolean;
        };
        if (rpcData.force_logout) {
          res.json({ ok: false, forceLogout: true });
          return;
        }
        if (rpcData.ok) {
          res.json({ ok: true, forceLogout: false });
          return;
        }
      }

      if (mirrorStatus.found) {
        res.json({ ok: mirrorStatus.ok, forceLogout: mirrorStatus.forceLogout });
        return;
      }

      res.json({ ok: false, forceLogout: false });
    } catch {
      if (mirrorStatus.found) {
        res.json({ ok: mirrorStatus.ok, forceLogout: mirrorStatus.forceLogout });
        return;
      }
      res.status(500).json({ ok: false, forceLogout: false });
    }
  });

  app.post('/api/tracking/logout', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);
    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const { ctx } = authCheck;
    const sessionToken = sanitizeTrackingField(req.body?.sessionToken, 120);
    const deviceId = sanitizeTrackingField(req.body?.deviceId, 120);
    const canonicalUserId =
      typeof ctx.profile.id === 'string' && UUID_REGEX.test(ctx.profile.id)
        ? ctx.profile.id
        : ctx.userId;

    logoutMirrorSession(canonicalUserId, ctx.email, sessionToken, deviceId);

    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const nowIso = new Date().toISOString();

    try {
      const filterQuery = sessionToken
        ? `session_token=eq.${encodeURIComponent(sessionToken)}&is_active=eq.true`
        : deviceId
        ? `device_id=eq.${encodeURIComponent(deviceId)}&is_active=eq.true`
        : `user_id=eq.${encodeURIComponent(ctx.userId)}&is_active=eq.true`;

      const patchRes = await fetch(`${baseUrl}/rest/v1/login_tracking?${filterQuery}`, {
        method: 'PATCH',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${ctx.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          is_active: false,
          logout_at: nowIso,
          last_seen_at: nowIso,
        }),
      }).catch(() => null);

      if (!patchRes || !patchRes.ok) {
        await fetch(`${baseUrl}/rest/v1/rpc/track_student_logout`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_session_token: sessionToken,
            p_device_id: deviceId,
          }),
        }).catch(() => undefined);
      }

      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.get('/api/admin/tracking', async (req: Request, res: Response) => {
    applyNoStoreHeaders(res);
    const authCheck = await verifySupabaseCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    if (!authCheck.ctx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Forbidden: Admin access required.' });
      return;
    }

    const { ctx } = authCheck;
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');

    try {
      const [studentsRes, logsRes] = await Promise.all([
        fetch(`${baseUrl}/rest/v1/profiles?select=*`, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
          },
        }),
        fetch(
          `${baseUrl}/rest/v1/login_tracking?select=*&order=login_at.desc&limit=5000`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
            },
          }
        ),
      ]);

      let rawStudents: Array<Record<string, unknown>> = [];
      let studentsLoaded = false;
      if (studentsRes.ok) {
        rawStudents = (await studentsRes.json()) as Array<Record<string, unknown>>;
        studentsLoaded = true;
      }

      let tableMissing = false;
      let logsLoaded = false;
      let logs: Array<Record<string, unknown>> = [];
      if (!logsRes.ok) {
        const errText = await logsRes.text().catch(() => '');
        if (isMissingTableResponse(logsRes.status, errText)) {
          tableMissing = true;
        } else {
          console.warn('[Admin Tracking] Direct logs query failed:', logsRes.status, errText.slice(0, 300));
        }
      } else {
        logs = (await logsRes.json()) as Array<Record<string, unknown>>;
        logsLoaded = true;
      }

      // Try SECURITY DEFINER admin_get_account_tracking RPC (Migration 047) if direct query failed or returned 0 logs
      if (!studentsLoaded || !logsLoaded || logs.length === 0) {
        const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/admin_get_account_tracking`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        }).catch(() => null);

        if (rpcRes?.ok) {
          const rpcData = (await rpcRes.json().catch(() => null)) as {
            ok?: boolean;
            students?: Array<Record<string, unknown>>;
            logs?: Array<Record<string, unknown>>;
            server_now?: string;
          } | null;
          if (rpcData?.ok) {
            if (!studentsLoaded && Array.isArray(rpcData.students)) {
              rawStudents = rpcData.students;
              studentsLoaded = true;
            }
            if (Array.isArray(rpcData.logs) && rpcData.logs.length >= logs.length) {
              logs = rpcData.logs;
              logsLoaded = true;
              tableMissing = false;
            }
          }
        } else if (rpcRes && !isMissingRpcResponse(rpcRes.status, await rpcRes.text().catch(() => ''))) {
          // Ignore non-critical RPC mismatch
        }
      }

      if (!studentsLoaded) {
        res.status(500).json({ ok: false, error: 'Unable to load approved students.' });
        return;
      }

      const students = rawStudents.filter((s) => isApprovedTrackingStudentProfile(s, false));

      // Merge any server mirror fallback rows not yet in Supabase logs (by session_token)
      const mirrorRows = readTrackingMirror();
      if (mirrorRows.length > 0) {
        const seenTokens = new Set(
          logs
            .map((l) => (typeof l.session_token === 'string' ? l.session_token : ''))
            .filter(Boolean)
        );
        for (const m of mirrorRows) {
          if (!seenTokens.has(m.session_token)) {
            logs.push(m as unknown as Record<string, unknown>);
          }
        }
        logs.sort((a, b) => {
          const ta = new Date(String(a.login_at || 0)).getTime() || 0;
          const tb = new Date(String(b.login_at || 0)).getTime() || 0;
          return tb - ta;
        });
      }

      res.json({
        ok: true,
        students,
        logs,
        tableMissing,
        serverNow: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to load account tracking data.' });
    }
  });

  app.post(
    '/api/admin/tracking/:studentId/logout-all',
    async (req: Request, res: Response) => {
      applyNoStoreHeaders(res);
      const authCheck = await verifySupabaseCaller(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }
      if (!authCheck.ctx.isAdmin) {
        res.status(403).json({ ok: false, error: 'Forbidden: Admin access required.' });
        return;
      }

      const studentId = String(req.params.studentId || '').trim();
      if (!UUID_REGEX.test(studentId)) {
        res.status(400).json({ ok: false, error: 'Invalid student ID.' });
        return;
      }

      const { ctx } = authCheck;
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
      const nowIso = new Date().toISOString();

      try {
        let studentEmail = '';
        const profLookup = await fetch(
          `${baseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(studentId)}&select=email&limit=1`,
          {
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
            },
          }
        ).catch(() => null);
        if (profLookup?.ok) {
          const profRows = (await profLookup.json().catch(() => [])) as Array<{ email?: string }>;
          studentEmail = (profRows[0]?.email || '').trim().toLowerCase();
        }

        const mirrorCount = forceLogoutMirrorStudent(studentId, studentEmail);

        const rpcRes = await fetch(
          `${baseUrl}/rest/v1/rpc/admin_force_logout_student`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${ctx.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_user_id: studentId }),
          }
        );

        let rpcCount = 0;
        if (rpcRes.ok) {
          const count = (await rpcRes.json().catch(() => 0)) as number;
          rpcCount = typeof count === 'number' ? count : 0;
          if (rpcCount > 0) {
            res.json({
              ok: true,
              terminatedCount: Math.max(rpcCount, mirrorCount),
              loggedOutAt: nowIso,
            });
            return;
          }
        } else {
          const errText = await rpcRes.text().catch(() => '');
          if (isMissingTableResponse(rpcRes.status, errText) && mirrorCount > 0) {
            res.json({
              ok: true,
              terminatedCount: mirrorCount,
              loggedOutAt: nowIso,
            });
            return;
          }
        }

        // Fallback PATCH matching by user_id OR student's profile email (when profile.id != auth.uid())
        const filter = studentEmail
          ? `is_active=eq.true&or=(user_id.eq.${encodeURIComponent(
              studentId
            )},email.ilike.${encodeURIComponent(studentEmail)})`
          : `user_id=eq.${encodeURIComponent(studentId)}&is_active=eq.true`;

        const patchRes = await fetch(`${baseUrl}/rest/v1/login_tracking?${filter}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            is_active: false,
            force_logout: true,
            logout_at: nowIso,
            last_seen_at: nowIso,
          }),
        });

        if (!patchRes.ok) {
          if (mirrorCount > 0) {
            res.json({
              ok: true,
              terminatedCount: mirrorCount,
              loggedOutAt: nowIso,
            });
            return;
          }
          res.status(500).json({ ok: false, error: 'Unable to log out student devices.' });
          return;
        }

        const updatedRows = (await patchRes.json().catch(() => [])) as unknown[];
        res.json({
          ok: true,
          terminatedCount: Math.max(
            rpcCount,
            mirrorCount,
            Array.isArray(updatedRows) ? updatedRows.length : 0
          ),
          loggedOutAt: nowIso,
        });
      } catch {
        res.status(500).json({ ok: false, error: 'Unable to log out student devices.' });
      }
    }
  );

  // Secure Live Meeting / Conference API routes
  registerMeetingRoutes(app);

  // Mount Vite middleware in dev or serve production build from dist/
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.resolve(distDir, 'assets'), {
        maxAge: '7d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

void startServer();

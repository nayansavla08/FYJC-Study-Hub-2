import { useState, useEffect } from 'react';
import LeftShowcase from './components/LeftShowcase';
import AuthPanel, { type AuthMode } from './components/AuthPanel';
import Dashboard from './components/Dashboard';
import {
  supabase,
  getSavedSession,
  clearSession,
  createDemoStudentProfile,
  fetchStudentProfile,
  fetchAdminProfile,
  subscribeStudentProfile,
  logoutAccount,
  type AuthActionResult,
  type StudentProfile,
  type AdminProfile,
} from './lib/supabase';

export default function App() {
  const [mode, setMode] = useState<AuthMode>('register');
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(
    Boolean(supabase)
  );

  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      const saved = getSavedSession();
      if (saved?.is_demo && import.meta.env.DEV) {
        if (mounted) {
          setStudent(createDemoStudentProfile());
          setAdmin(null);
          setCheckingSession(false);
        }
        return;
      }

      if (!supabase) {
        if (mounted) setCheckingSession(false);
        return;
      }

      if (saved?.role === 'student') {
        const { data: authData } = await supabase.auth.getUser();
        const studentProfile = authData.user
          ? await fetchStudentProfile(
              authData.user.email || saved.email,
              saved.id
            )
          : null;
        if (!mounted) return;
        if (studentProfile) {
          setStudent(studentProfile);
          setAdmin(null);
        } else {
          clearSession();
        }
        if (mounted) setCheckingSession(false);
        return;
      }

      // Check active Supabase Auth session for Admin Login
      const adminProfile = await fetchAdminProfile(saved?.email, saved?.id);
      if (!mounted) return;
      if (adminProfile) {
        setAdmin(adminProfile);
        setStudent(null);
      } else if (saved?.role === 'admin') {
        clearSession();
      }

      if (mounted) {
        setCheckingSession(false);
      }
    }

    void restoreSession();

    return () => {
      mounted = false;
    };
  }, []);

  // Live subscription to the logged-in student's row in Supabase profiles table
  useEffect(() => {
    if (!student?.email || student.is_demo) return;
    let active = true;
    const targetEmail = student.email;
    const targetId = student.id;

    const refreshStudent = async () => {
      const latest = await fetchStudentProfile(targetEmail, targetId);
      if (!active) return;
      if (!latest) {
        // Student was deleted from Supabase (e.g. by Super Admin)
        clearSession();
        setStudent(null);
        setMode('login');
      } else {
        setStudent(latest);
      }
    };

    const unsubscribe = subscribeStudentProfile(targetEmail, () => {
      void refreshStudent();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [student?.email, student?.id]);

  const handleLoginSuccess = (
    result: Extract<AuthActionResult, { ok: true }>
  ) => {
    if (result.role === 'admin') {
      setAdmin(result.admin);
      setStudent(null);
    } else {
      setStudent(result.student);
      setAdmin(null);
    }
  };

  const handleLogout = async () => {
    await logoutAccount();
    setStudent(null);
    setAdmin(null);
    setMode('login');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F5F7FA]">
        <div className="w-8 h-8 rounded-full border-3 border-[#7C3AED] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (admin) {
    return (
      <Dashboard
        role="admin"
        admin={admin}
        onLogout={handleLogout}
      />
    );
  }

  if (student) {
    return (
      <Dashboard
        role="student"
        student={student}
        onStudentChange={setStudent}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <main className="min-h-screen w-full md:flex-row lg:h-screen lg:w-screen lg:overflow-hidden flex flex-col">
      <LeftShowcase />
      <AuthPanel
        mode={mode}
        onToggleMode={setMode}
        onLoginSuccess={handleLoginSuccess}
      />
    </main>
  );
}

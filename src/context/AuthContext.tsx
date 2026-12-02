import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export interface LeoProfile {
  id: string;
  full_name: string;
  email: string;
  role: 'student' | 'admin';
  is_active: boolean;
  created_at: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: LeoProfile | null;
  loading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  recoveryMode: boolean;
  setRecoveryMode: (value: boolean) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<LeoProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) console.error('Could not restore session:', error.message);
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      if (event === 'SIGNED_OUT') { setRecoveryMode(false); setProfile(null); }
      setLoading(false);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  const refreshProfile = async () => {
    if (!user) { setProfile(null); setProfileError(null); return; }
    setProfileLoading(true);
    setProfileError(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, is_active, created_at')
        .eq('id', user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        setProfile(null);
        setProfileError('Your Supabase account exists, but its LEO profile row was not found. Run supabase/leo_complete_setup.sql in Supabase SQL Editor, then refresh this page.');
        return;
      }
      setProfile(data as LeoProfile);
      if (!data.is_active) await supabase.auth.signOut();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown profile loading error';
      console.error('Profile load failed:', message);
      setProfileError(`Could not load your profile: ${message}`);
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setProfileError(null);
      setProfileLoading(false);
      return;
    }
    let alive = true;
    setProfileLoading(true);
    setProfileError(null);
    (async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, full_name, email, role, is_active, created_at')
          .eq('id', user.id)
          .maybeSingle();
        if (!alive) return;
        if (error) throw error;
        if (!data) {
          setProfile(null);
          setProfileError('Your Supabase account exists, but its LEO profile row was not found. Run supabase/leo_complete_setup.sql in Supabase SQL Editor, then retry.');
          return;
        }
        setProfile(data as LeoProfile);
        if (!data.is_active) await supabase.auth.signOut();
      } catch (err) {
        if (!alive) return;
        const message = err instanceof Error ? err.message : 'Unknown profile loading error';
        console.error('Profile load failed:', message);
        setProfileError(`Could not load your profile: ${message}`);
      } finally {
        if (alive) setProfileLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setRecoveryMode(false);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, profileLoading, profileError, recoveryMode, setRecoveryMode, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

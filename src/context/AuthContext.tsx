import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

interface AuthState {
  session: Session | null
  user: User | null
  profile: Profile | null
  isAdmin: boolean
  loading: boolean
  passwordRecovery: boolean
  clearPasswordRecovery: () => void
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | undefined>(undefined)

async function fetchOrCreateProfile(u: User): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', u.id)
    .maybeSingle()

  if (!error && data) return data as Profile

  const fallbackName =
    typeof u.user_metadata?.display_name === 'string'
      ? u.user_metadata.display_name
      : ''

  const { data: created } = await supabase
    .from('profiles')
    .upsert({ id: u.id, display_name: fallbackName }, { onConflict: 'id' })
    .select()
    .maybeSingle()

  return (created as Profile) ?? null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [passwordRecovery, setPasswordRecovery] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.location.hash.includes('type=recovery'),
  )

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setLoading(false))

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true)
      }
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session?.user) return
    let cancelled = false
    fetchOrCreateProfile(session.user).then((p) => {
      if (!cancelled) setProfile(p)
    })
    return () => {
      cancelled = true
    }
  }, [session])

  const value = useMemo<AuthState>(() => {
    const activeUser = session?.user ?? null
    const resolvedProfile = activeUser ? profile : null
    return {
      session,
      user: activeUser,
      profile: resolvedProfile,
      isAdmin: Boolean(resolvedProfile?.is_admin),
      loading,
      passwordRecovery,
      clearPasswordRecovery: () => setPasswordRecovery(false),
      refreshProfile: async () => {
        if (!activeUser) {
          setProfile(null)
          return
        }
        const next = await fetchOrCreateProfile(activeUser)
        setProfile(next)
      },
      signOut: async () => {
        await supabase.auth.signOut()
      },
    }
  }, [session, profile, loading, passwordRecovery])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>')
  return ctx
}

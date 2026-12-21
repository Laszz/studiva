import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types/database'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [displayName, setDisplayName] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(() =>
    window.location.hash.includes('type=recovery'),
  )
  const activeRef = useRef(true)

  async function loadProfile(userId: string) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()

    if (!activeRef.current) return

    const nextProfile = (data as Profile | null) ?? null
    let nextDisplayName = nextProfile?.full_name ?? null

    if (nextProfile?.role === 'teacher') {
      const { data: teacherProfile } = await supabase
        .from('teacher_profiles')
        .select('display_name')
        .eq('user_id', userId)
        .maybeSingle()

      if (!activeRef.current) return
      nextDisplayName = teacherProfile?.display_name ?? nextDisplayName
    }

    setProfile(nextProfile)
    setDisplayName(nextDisplayName)
    setLoading(false)
  }

  useEffect(() => {
    activeRef.current = true

    supabase.auth.getSession().then(({ data }) => {
      if (!activeRef.current) return
      setSession(data.session)
      if (data.session?.user) {
        void loadProfile(data.session.user.id)
      } else {
        setLoading(false)
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (!activeRef.current) return
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
      setSession(next)
      if (next?.user) {
        if (event === 'SIGNED_IN') setLoading(true)
        void loadProfile(next.user.id)
      } else {
        setProfile(null)
        setDisplayName(null)
        setLoading(false)
      }
    })

    return () => {
      activeRef.current = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const refreshProfile = async () => {
    const userId = session?.user.id
    if (userId) await loadProfile(userId)
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{ session, profile, displayName, loading, recovery, refreshProfile, signOut }}
    >
      {children}
    </AuthContext.Provider>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AtSign,
  Bell,
  Check,
  CheckCheck,
  Feather,
  MessageCircle,
  MessageSquare,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { AppNotification, NotificationType } from '../lib/types'
import { formatRelativeTime } from '../lib/dates'
import { useAuth } from '../context/AuthContext'

function NotificationIcon({ type }: { type: NotificationType }) {
  const cls = 'h-4 w-4 shrink-0'
  switch (type) {
    case 'cited_in_story':
      return <AtSign className={`${cls} text-brand-ink`} />
    case 'story_new_citation':
      return <UserPlus className={`${cls} text-brand-ink`} />
    case 'citation_approved':
      return <Check className={`${cls} text-sage-ink`} />
    case 'citation_declined':
      return <X className={`${cls} text-ink-soft`} />
    case 'citation_adjust_requested':
      return <MessageSquare className={`${cls} text-brand-ink`} />
    case 'interaction_request':
      return <UserPlus className={`${cls} text-brand-ink`} />
    case 'interaction_approved':
      return <UserCheck className={`${cls} text-sage-ink`} />
    case 'interaction_declined':
      return <X className={`${cls} text-ink-soft`} />
    case 'who_contribution':
      return <Feather className={`${cls} text-brand-ink`} />
    case 'author_note':
    case 'story_reply':
    default:
      return <MessageCircle className={`${cls} text-brand-ink`} />
  }
}

export function NotificationBell() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<AppNotification[]>([])
  const [open, setOpen] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const loadNotifications = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30)
    if (!error && data) {
      setItems(data as AppNotification[])
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data, error }) => {
        if (!cancelled && !error && data) {
          setItems(data as AppNotification[])
        }
      })

    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          if (!cancelled) void loadNotifications()
        },
      )
      .subscribe()

    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [user, loadNotifications])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!user) return null

  const unreadCount = items.filter((n) => !n.read_at).length

  async function markAllAsRead() {
    if (!user || unreadCount === 0) return
    setMarkingAll(true)
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: now })
      .eq('user_id', user.id)
      .is('read_at', null)
    setMarkingAll(false)
    if (!error) {
      setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    }
  }

  async function openNotification(n: AppNotification) {
    setOpen(false)
    if (!n.read_at) {
      const now = new Date().toISOString()
      setItems((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, read_at: now } : item)),
      )
      await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('id', n.id)
    }
    navigate(n.link)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={
          unreadCount > 0
            ? `Notificações (${unreadCount} não ${unreadCount === 1 ? 'lida' : 'lidas'})`
            : 'Notificações'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-brand-soft/40 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-brand px-1 py-0.5 font-sans text-[10px] font-semibold leading-none text-white"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notificações"
          className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-xl border border-line bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="font-serif text-base font-semibold text-ink">
              Notificações
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                disabled={markingAll}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-sans text-xs font-medium text-brand-ink transition-colors hover:bg-brand-soft/45 disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar todas como lidas
              </button>
            )}
          </div>

          <div className="max-h-[70dvh] overflow-y-auto overscroll-contain">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center font-sans text-sm leading-relaxed text-ink-soft">
                Nenhuma notificação por enquanto. Quando alguém citar você,
                responder a uma memória ou pedir para comentar, aparecerá aqui.
              </p>
            ) : (
              <ul className="divide-y divide-line/80">
                {items.map((n) => {
                  const unread = !n.read_at
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => openNotification(n)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40 ${
                          unread ? 'bg-brand-soft/25' : 'bg-surface'
                        }`}
                      >
                        <span className="mt-0.5 rounded-lg bg-paper p-2">
                          <NotificationIcon type={n.type} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-sans text-sm font-medium leading-snug text-ink">
                            {n.title}
                          </span>
                          {n.body && (
                            <span className="mt-0.5 line-clamp-2 block font-sans text-xs leading-relaxed text-ink-soft">
                              {n.body}
                            </span>
                          )}
                          <span className="mt-1 block font-sans text-[11px] text-ink-soft">
                            {formatRelativeTime(n.created_at)}
                          </span>
                        </span>
                        {unread && (
                          <span
                            aria-label="Não lida"
                            className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand"
                          />
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

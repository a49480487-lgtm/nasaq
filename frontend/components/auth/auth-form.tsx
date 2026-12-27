'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function AuthForm({ mode: initial }: { mode: 'login' | 'register' }) {
  const [mode, setMode] = useState(initial)
  const router = useRouter()
  const next = useSearchParams().get('next')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isLogin = mode === 'login'

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: f.get('email'), password: f.get('password'), ...(isLogin ? {} : { name: f.get('name') }) }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j?.detail ?? 'Something went wrong')
      document.getElementById('account')?.classList.add('opacity-0', 'scale-95')
      await new Promise((done) => setTimeout(done, 500))
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isLogin ? 'Sign in' : 'Create your account'}</CardTitle>
        <CardDescription>{isLogin ? 'Welcome back. Enter your details to continue.' : 'Your dyes, prices and history are saved to your account.'}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate={false}>
          {!isLogin && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" name="name" autoComplete="name" required maxLength={80} />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              minLength={isLogin ? undefined : 8}
              aria-describedby={isLogin ? undefined : 'pw-hint'}
            />
            {!isLogin && (
              <p id="pw-hint" className="text-xs text-muted-foreground">
                At least 8 characters.
              </p>
            )}
          </div>
          <p role="alert" aria-live="assertive" className="min-h-5 text-sm text-destructive">
            {error}
          </p>
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {isLogin ? 'Sign in' : 'Create account'}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {isLogin ? 'New here? ' : 'Already have an account? '}
            <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={() => { setMode(isLogin ? 'register' : 'login'); setError(null) }}>
              {isLogin ? 'Create an account' : 'Sign in'}
            </button>
          </p>
          {isLogin && (
            <p className="text-center text-sm text-muted-foreground">
              <a href="/api/auth/demo" className="font-medium text-foreground underline underline-offset-4">
                Open the demo account
              </a>
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

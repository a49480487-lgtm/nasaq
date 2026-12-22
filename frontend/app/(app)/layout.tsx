import { AppShell } from '@/components/shell/app-shell'
import { StoreProvider } from '@/components/store-provider'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider>
      <AppShell>{children}</AppShell>
    </StoreProvider>
  )
}

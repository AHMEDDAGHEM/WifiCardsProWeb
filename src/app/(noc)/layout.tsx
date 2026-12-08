import type { ReactNode } from 'react'
import ControlShell from '@/components/control/shell'

export default function NocLayout({ children }: { children: ReactNode }) {
  return <ControlShell>{children}</ControlShell>
}

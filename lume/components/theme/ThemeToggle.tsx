'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import { IconSwap } from '@/components/shell/IconSwap'

/** Sun in dark mode (switch to light), moon in light. The two icons cross-fade with a blur, driven by the theme class on <html> so SSR matches. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-9"
      aria-label="Toggle colour theme"
      title="Toggle colour theme"
      onClick={() => setTheme(resolvedTheme === 'light' ? 'dark' : 'light')}
    >
      <IconSwap
        className="size-4"
        a={<Sun className="size-4" strokeWidth={1.75} />}
        b={<Moon className="size-4" strokeWidth={1.75} />}
        aClass="opacity-0 blur-[4px] dark:opacity-100 dark:blur-none"
        bClass="opacity-0 blur-[4px] light:opacity-100 light:blur-none"
      />
    </Button>
  )
}

import type { Metadata, Viewport } from 'next'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import { MotionConfig } from 'motion/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { SIDEBAR_KEY } from '@/components/shell/sidebarState'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'lume', template: '%s · lume' },
  description: 'Command center over the outbound pipelines.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Content runs under the notch/home indicator (nav bars pad with safe-area insets);
  // the keyboard resizes the layout so the Agent composer stays visible.
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
}

const SIDEBAR_SCRIPT = `try{if(localStorage.getItem('${SIDEBAR_KEY}')==='1')document.documentElement.dataset.sidebar='collapsed'}catch(e){}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // next-themes sets `dark` / `light` on <html> before paint (class strategy,
  // default dark); suppressHydrationWarning covers that attribute change.
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Restores the collapsed sidebar before first paint (per browser). */}
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} themes={['dark', 'light']} disableTransitionOnChange>
          {/* reducedMotion="never": the owner chose to always animate, ignoring the OS setting. */}
          <MotionConfig reducedMotion="never">
            <TooltipProvider>{children}</TooltipProvider>
          </MotionConfig>
          <Toaster position="bottom-right" mobileOffset={{ bottom: 'calc(var(--bottombar-h) + 12px)' }} />
        </ThemeProvider>
      </body>
    </html>
  )
}

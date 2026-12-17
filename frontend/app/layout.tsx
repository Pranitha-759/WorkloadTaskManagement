import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PwaInstallManager } from '../components/pwa/PwaInstallManager';

export const viewport: Viewport = {
  themeColor: '#0f172a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://worksphere.enterprise.io'),
  title: {
    default: 'WorkSphere – Centralized Team Workload & Intelligent Task Management System',
    template: '%s | WorkSphere Enterprise',
  },
  description:
    'WorkSphere is an enterprise workforce management system providing real-time mathematical capacity calculations, interactive workload heatmaps, explainable 4-factor smart task assignment, proactive overload alerts, and automated effort accounting.',
  keywords: [
    'Workforce Management',
    'Resource Planning',
    'Workload Tracking',
    'Capacity Calculation',
    'Smart Task Assignment',
    'Workforce Intelligence',
    'Team Utilization Heatmap',
    'Employee Overload Prevention',
    'Timesheet Approval Workflow',
    'Enterprise Project Management',
    'Mathematical Capacity Planning',
    'Cross-functional Team Allocation',
    'Matrix Organization Management',
    'Deadline Slippage Alerts',
    'Staff Productivity Analytics',
  ],
  authors: [{ name: 'WorkSphere Engineering & Operations' }],
  creator: 'WorkSphere Architecture Team',
  publisher: 'WorkSphere Global Enterprises',
  applicationName: 'WorkSphere',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'WorkSphere',
    statusBarStyle: 'default',
  },
  formatDetection: {
    telephone: false,
  },
  category: 'Enterprise Productivity & Resource Planning',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    title: 'WorkSphere – Intelligent Workforce Capacity & Task Management System',
    description:
      'Prevent employee burnout, eliminate deadline slippages, and optimize team workload distribution with mathematical capacity planning and explainable algorithmic assignment.',
    url: 'https://worksphere.enterprise.io',
    siteName: 'WorkSphere Enterprise',
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WorkSphere – Centralized Team Workload & Task Management',
    description:
      'Enterprise workforce planning, interactive capacity heatmaps, explainable smart task assignment, and proactive overload risk alerts.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('worksphere_theme');if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}`,
          }}
        />
      </head>
      <body className="h-full bg-slate-50 text-slate-900 font-sans selection:bg-secondary selection:text-white" suppressHydrationWarning>
        {children}
        <PwaInstallManager />
      </body>
    </html>
  );
}

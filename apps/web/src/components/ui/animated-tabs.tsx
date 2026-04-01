'use client'

import { type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { tabContentVariants, tabIndicatorTransition } from '@/lib/animations'
import { cn } from '@/lib/utils'

export type Tab = {
  id: string
  label: string
  icon?: LucideIcon
}

interface AnimatedTabsProps {
  tabs: Tab[]
  activeTab: string
  onTabChange: (tabId: string) => void
  layoutId?: string
  className?: string
}

export function AnimatedTabs({
  tabs,
  activeTab,
  onTabChange,
  layoutId = 'tab-indicator',
  className,
}: AnimatedTabsProps) {
  return (
    <div
      className={cn(
        'flex gap-1 overflow-x-auto rounded-xl bg-slate-50/80 p-1 dark:bg-slate-900/50',
        className,
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={cn(
              'relative inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {isActive && (
              <motion.div
                layoutId={layoutId}
                className="bg-card shadow-card absolute inset-0 rounded-lg"
                transition={tabIndicatorTransition}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              {Icon && <Icon className="h-4 w-4" />}
              {tab.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

interface TabContentProps {
  activeTab: string
  children: ReactNode
  className?: string
}

export function TabContent({ activeTab, children, className }: TabContentProps) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={activeTab}
        variants={tabContentVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

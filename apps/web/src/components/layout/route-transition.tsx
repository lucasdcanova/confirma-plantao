'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

interface RouteTransitionProps {
  children: React.ReactNode
  className?: string
}

export function RouteTransition({ children, className }: RouteTransitionProps) {
  const pathname = usePathname()
  const reduceMotion = useReducedMotion()
  const previousPathname = useRef(pathname)
  const [animateKey, setAnimateKey] = useState(0)

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname
      setAnimateKey((k) => k + 1)
    }
  }, [pathname])

  if (reduceMotion) {
    return <div className={cn('route-transition-frame', className)}>{children}</div>
  }

  // initial=false garante que o primeiro render NUNCA inicie com opacity:0.
  // animateKey muda apenas após navegação real (via useEffect), disparando
  // animação de entrada apenas a partir da segunda rota visitada.
  return (
    <motion.div
      key={animateKey}
      initial={animateKey === 0 ? false : { opacity: 0, y: 14, scale: 0.996, filter: 'blur(6px)' }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        filter: 'blur(0px)',
        transition: {
          y: { type: 'spring', stiffness: 290, damping: 30, mass: 0.65 },
          scale: { type: 'spring', stiffness: 290, damping: 30, mass: 0.65 },
          opacity: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
          filter: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={cn('route-transition-frame', className)}
    >
      {children}
    </motion.div>
  )
}

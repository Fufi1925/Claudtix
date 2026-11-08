/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                                                                  ║
 * ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
 * ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
 * ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
 * ║                                                                  ║
 * ║           © 2026 CloudTIX Devs — All Rights Reserved               ║
 * ║                                                                  ║
 * ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
 * ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
 * ║                                                                  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

"use client";

import * as React from "react"
import { Loader2 } from "lucide-react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "ct-button inline-flex items-center justify-center gap-2 border border-transparent rounded-[var(--ct-control-radius)] whitespace-nowrap text-sm font-semibold leading-snug disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-[var(--ct-accent)] text-[var(--ct-accent-ink)] hover:bg-[var(--ct-accent-hover)]",
        destructive: "bg-[#a5273a] text-white hover:bg-[#b82d43]",
        outline: "border-[var(--ct-line)] bg-[var(--ct-surface)] text-[var(--ct-ink)] hover:bg-[var(--ct-field)] hover:border-[var(--ct-muted)]",
        secondary: "border-[var(--ct-line)] bg-[var(--ct-surface)] text-[var(--ct-ink)] hover:bg-[var(--ct-field)] hover:border-[var(--ct-muted)]",
        ghost: "text-[var(--ct-ink)] hover:bg-[var(--ct-field)]",
        link: "text-[var(--ct-accent)] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-6 py-2",
        sm: "h-9 rounded-lg px-3",
        lg: "h-12 px-8",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", loading = false, disabled, children, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
        data-variant={variant}
        data-size={size}
        disabled={disabled || loading}
        aria-busy={loading || props["aria-busy"] || undefined}
      >
        {asChild ? children : <>{loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}{children}</>}
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }

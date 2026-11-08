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

import React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  name: string;
  value: string | number;
  icon: LucideIcon;
  description?: string;
  trend?: {
    value: string;
    isUp: boolean;
  };
  className?: string;
}

export const MetricCard = ({ 
  name, 
  value, 
  icon: Icon, 
  description,
  trend,
  className 
}: MetricCardProps) => {
  return (
    <div className={cn(
      "cloudtix-workspace-card ct-metric-card relative",
      className
    )}>
      <div className="flex items-center justify-between relative z-10">
        <div>
          <p className="ct-metric-label">{name}</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="ct-metric-value">{value}</p>
            {trend && (
              <span className={cn(
                "text-[10px] font-black px-1.5 py-0.5 rounded-lg",
                trend.isUp ? "bg-emerald-500/10 text-emerald-500" : "bg-blue-500/10 text-blue-500"
              )}>
                {trend.isUp ? "+" : ""}{trend.value}
              </span>
            )}
          </div>
          {description && (
             <p className="ct-metric-description">{description}</p>
          )}
        </div>
        <div className="ct-metric-icon">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      
    </div>
  );
};

"use client";

import { forwardRef, type InputHTMLAttributes } from "react";
import styles from "./dashboard-toggle.module.css";

/** Native form behaviour and labels, with the dashboard's sliding switch design. */
export const DashboardToggle = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(
  function DashboardToggle({ className, ...props }, ref) {
    return <input {...props} ref={ref} type="checkbox" data-dashboard-toggle="true"
      className={[styles.toggle, className].filter(Boolean).join(" ")} />;
  },
);

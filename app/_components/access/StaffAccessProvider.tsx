"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import { staffCan, type StaffRole, type StaffPermission } from "../../../lib/staff-access";

const StaffAccess = createContext<{ can: (permission: StaffPermission) => boolean } | null>(null);

export default function StaffAccessProvider({ role, children }: { role: StaffRole; children: ReactNode }) {
  const value = useMemo(() => ({ can: (permission: StaffPermission) => staffCan(role, permission) }), [role]);
  return <StaffAccess.Provider value={value}>{children}</StaffAccess.Provider>;
}

export function useStaffAccess() {
  const context = useContext(StaffAccess);
  if (!context) throw new Error("StaffAccessProvider is required");
  return context;
}

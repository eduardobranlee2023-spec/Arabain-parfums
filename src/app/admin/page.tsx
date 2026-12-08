import React from 'react';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { AdminDashboard } from '@/components/AdminDashboard';
import { AdminLoginForm } from '@/components/AdminLoginForm';

export const dynamic = 'force-dynamic';

export default function AdminPage() {
  const authed = isAdminAuthenticated();
  if (!authed) {
    return <AdminLoginForm />;
  }
  return <AdminDashboard />;
}


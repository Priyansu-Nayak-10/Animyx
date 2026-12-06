import { Outlet } from 'react-router-dom';

// TEMP: Auth guard bypassed for local UI preview — restore session check when ready.
export function ProtectedRoute() {
  return <Outlet />;
}

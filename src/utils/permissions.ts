import { DEPARTMENTS } from '../data/mockData';
import { Employee } from '../types/attendance';

export function getAllDepartmentLabels(): string[] {
  return DEPARTMENTS.map((d) => d.fullLabel);
}

/**
 * Returns the exact list of department fullLabels a user is permitted to view.
 * - Admin: all departments in the hospital.
 * - Non-admin with canViewDepartmentReport=true: strictly the departments ticked by admin
 *   (falling back to their own department only if the saved list is empty).
 * - Non-admin with canViewDepartmentReport=false: only their own department (self-only rows enforced separately).
 */
export function getAllowedDepartmentsForUser(user: Employee): string[] {
  if (user.role === 'admin') {
    return getAllDepartmentLabels();
  }
  if (user.permissions.canViewDepartmentReport) {
    const allowed = (user.permissions.allowedDepartments ?? []).filter(Boolean);
    return allowed.length > 0 ? allowed : [user.department];
  }
  return [user.department];
}

export function canUserViewEmployee(viewer: Employee, target: Employee): boolean {
  if (viewer.role === 'admin') return true;
  if (!viewer.permissions.canViewDepartmentReport) {
    return target.user_id === viewer.user_id;
  }
  const allowedDepts = getAllowedDepartmentsForUser(viewer);
  return allowedDepts.includes(target.department);
}

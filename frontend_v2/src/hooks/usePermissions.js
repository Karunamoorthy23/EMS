import { usePermissions as usePermissionsQuery } from '@services/auth'

export const usePermissions = () => {
  const { data: permissions = [], isLoading } = usePermissionsQuery()

  const hasPermission = (permission) => {
    if (!permissions || permissions.length === 0) return false
    return permissions.includes(permission)
  }

  const hasAnyPermission = (permissionList) => {
    if (!permissions || permissions.length === 0) return false
    return permissionList.some(permission => permissions.includes(permission))
  }

  const hasAllPermissions = (permissionList) => {
    if (!permissions || permissions.length === 0) return false
    return permissionList.every(permission => permissions.includes(permission))
  }

  return {
    permissions,
    isLoading,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
  }
}

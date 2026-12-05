import type { Rol } from '@/features/sesion'

export interface ItemMenu {
  ruta: string
  etiqueta: string
  /** Roles que ven la opción. Solo comodidad de interfaz: la seguridad real es RLS (ADR-0002). */
  roles: readonly Rol[]
}

const TODOS: readonly Rol[] = ['piloto', 'director', 'admin']
const DIRECCION: readonly Rol[] = ['director', 'admin']

export const MENU: ItemMenu[] = [
  { ruta: '/vuelo', etiqueta: 'Vuelo', roles: TODOS },
  { ruta: '/mis-vuelos', etiqueta: 'Mis vuelos', roles: ['piloto'] },
  { ruta: '/mi-programacion', etiqueta: 'Mi programación', roles: ['piloto'] },
  { ruta: '/horas', etiqueta: 'Horas', roles: TODOS },
  { ruta: '/mantenimiento', etiqueta: 'Mantenimiento', roles: TODOS },
  { ruta: '/mi-ficha', etiqueta: 'Mi ficha', roles: ['piloto'] },
  { ruta: '/historial', etiqueta: 'Historial', roles: DIRECCION },
  { ruta: '/direccion', etiqueta: 'Dirección', roles: DIRECCION },
  { ruta: '/configuracion', etiqueta: 'Configuración', roles: ['admin'] },
]

export function menuDelRol(rol: Rol): ItemMenu[] {
  return MENU.filter((item) => item.roles.includes(rol))
}

export function rolesDeRuta(ruta: string): readonly Rol[] {
  const item = MENU.find((i) => i.ruta === ruta)
  if (!item) throw new Error(`La ruta ${ruta} no está en el menú.`)
  return item.roles
}

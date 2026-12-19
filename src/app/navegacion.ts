import {
  CalendarDays,
  ClipboardList,
  Clock,
  History,
  IdCard,
  Landmark,
  type LucideIcon,
  Plane,
  Settings,
  Wrench,
} from 'lucide-react'
import type { Rol } from '@/features/sesion'

export interface ItemMenu {
  ruta: string
  etiqueta: string
  /** Roles que ven la opción. Solo comodidad de interfaz: la seguridad real es RLS (ADR-0002). */
  roles: readonly Rol[]
  /** Ícono que acompaña al texto (no lo reemplaza). */
  icono: LucideIcon
}

const TODOS: readonly Rol[] = ['piloto', 'director', 'admin']
const DIRECCION: readonly Rol[] = ['director', 'admin']

export const MENU: ItemMenu[] = [
  { ruta: '/vuelo', etiqueta: 'Vuelo', roles: TODOS, icono: Plane },
  { ruta: '/mis-vuelos', etiqueta: 'Mis vuelos', roles: ['piloto'], icono: ClipboardList },
  { ruta: '/mi-programacion', etiqueta: 'Mi programación', roles: ['piloto'], icono: CalendarDays },
  { ruta: '/horas', etiqueta: 'Horas', roles: TODOS, icono: Clock },
  { ruta: '/mantenimiento', etiqueta: 'Mantenimiento', roles: TODOS, icono: Wrench },
  { ruta: '/mis-datos', etiqueta: 'Mis Datos', roles: ['piloto'], icono: IdCard },
  { ruta: '/historial', etiqueta: 'Historial', roles: DIRECCION, icono: History },
  { ruta: '/direccion', etiqueta: 'Dirección', roles: DIRECCION, icono: Landmark },
  // El director entra solo a su sección: su nombre y su firma (Fase 9.3c).
  {
    ruta: '/configuracion',
    etiqueta: 'Configuración',
    roles: ['admin', 'director'],
    icono: Settings,
  },
]

export function menuDelRol(rol: Rol): ItemMenu[] {
  return MENU.filter((item) => item.roles.includes(rol))
}

export function rolesDeRuta(ruta: string): readonly Rol[] {
  const item = MENU.find((i) => i.ruta === ruta)
  if (!item) throw new Error(`La ruta ${ruta} no está en el menú.`)
  return item.roles
}

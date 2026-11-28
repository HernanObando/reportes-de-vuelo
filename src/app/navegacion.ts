export interface ItemMenu {
  ruta: string
  etiqueta: string
}

export const MENU: ItemMenu[] = [
  { ruta: '/vuelo', etiqueta: 'Vuelo' },
  { ruta: '/horas', etiqueta: 'Horas' },
  { ruta: '/mantenimiento', etiqueta: 'Mantenimiento' },
  { ruta: '/historial', etiqueta: 'Historial' },
  { ruta: '/direccion', etiqueta: 'Dirección' },
  { ruta: '/configuracion', etiqueta: 'Configuración' },
]

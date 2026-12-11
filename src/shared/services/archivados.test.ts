import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { listarArchivados } from './archivados'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const constancia = (id: string, dueno: Record<string, string>, creado: string) => ({
  id,
  vuelo_id: null,
  servicio_id: null,
  certificado_id: null,
  nombre_archivo: `${id}.pdf`,
  paquete_nombre: 'documentos-2020-03.zip',
  created_at: creado,
  ...dueno,
})

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('adjuntos_archivados', [
    constancia('ar-2', { vuelo_id: 'v-1' }, '2026-12-10T12:00:00Z'),
    constancia('ar-1', { vuelo_id: 'v-1' }, '2026-12-10T11:00:00Z'),
    constancia('ar-3', { vuelo_id: 'v-2' }, '2026-12-10T11:00:00Z'),
    constancia('ar-4', { certificado_id: 'c-1' }, '2026-12-10T11:00:00Z'),
  ])
})

it('agrupa por dueño, de la más antigua a la más reciente', async () => {
  const porVuelo = await listarArchivados('vuelo_id', ['v-1'])
  expect([...porVuelo.keys()]).toEqual(['v-1'])
  expect(porVuelo.get('v-1')).toEqual([
    {
      id: 'ar-1',
      duenoId: 'v-1',
      nombreArchivo: 'ar-1.pdf',
      paqueteNombre: 'documentos-2020-03.zip',
      archivadoEn: '2026-12-10T11:00:00Z',
    },
    expect.objectContaining({ id: 'ar-2' }),
  ])
})

it('sin ids trae todas las de esa columna', async () => {
  const porCertificado = await listarArchivados('certificado_id')
  expect([...porCertificado.keys()]).toEqual(['c-1'])
})

it('con una lista vacía de ids no consulta', async () => {
  controlSimulado.fallar('adjuntos_archivados', 'select', errorPostgrest('42501'))
  expect((await listarArchivados('servicio_id', [])).size).toBe(0)
})

it('traduce el error de la base', async () => {
  controlSimulado.fallar('adjuntos_archivados', 'select', errorPostgrest('42501'))
  await expect(listarArchivados('vuelo_id', ['v-1'])).rejects.toThrow(
    'No tienes permiso para hacer esta acción.',
  )
})

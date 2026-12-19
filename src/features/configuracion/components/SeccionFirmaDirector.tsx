import { useEffect, useId, useState, type ChangeEvent } from 'react'
import {
  errorDelArchivoDeFirma,
  errorDelNombreDelDirector,
  LARGO_MAXIMO_DEL_NOMBRE,
  TIPOS_DE_IMAGEN_DE_FIRMA,
} from '@/domain/firmaDirector'
import { DialogoContrasena } from '@/features/sesion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoTexto, Tarjeta } from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  FIRMA_DE_OTRO_USUARIO,
  useEliminarFirma,
  useEstadoDeLaFirma,
  useGuardarNombreDelDirector,
  usePrepararFirma,
  useSubirFirma,
} from '../hooks/useFirmaDirector'
import type { Compania } from '../types'
import estilos from './configuracion.module.css'

const MOMENTO = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

interface Vista {
  png: Blob
  url: string
}

type Pedido = 'guardar' | 'eliminar' | null

/**
 * Configuración del Director de operaciones (Fase 9.3c, ADR-0022): su nombre (el que va en la
 * línea de firma de las cartas y los libros) y la imagen de su firma. Al elegir la imagen se
 * vuelve transparente el fondo blanco, se recortan los márgenes y se muestra antes de guardar.
 * Guardar, reemplazar y eliminar la firma piden otra vez la contraseña. Si la firma cargada la
 * subió otro usuario, no se puede cambiar ni subir otra (solo esa persona la cambia o la quita).
 */
export function SeccionFirmaDirector({ compania }: { compania: Compania | null }) {
  const { avisar } = useAvisos()
  const idArchivo = useId()
  const [nombre, setNombre] = useState(compania?.directorOperaciones ?? '')
  const [errorNombre, setErrorNombre] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista | null>(null)
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null)
  const [pedido, setPedido] = useState<Pedido>(null)
  const guardarNombre = useGuardarNombreDelDirector()
  const preparar = usePrepararFirma()
  const subir = useSubirFirma()
  const eliminar = useEliminarFirma()
  const estadoFirma = useEstadoDeLaFirma()

  // La URL de la vista previa se libera al cambiarla o al salir.
  useEffect(() => () => (vista ? URL.revokeObjectURL(vista.url) : undefined), [vista])

  if (!compania) {
    return (
      <Tarjeta titulo="Firma del Director de operaciones">
        <p className={estilos.nota}>
          Primero el administrador debe guardar los datos de la compañía en Configuración.
        </p>
      </Tarjeta>
    )
  }

  const enviarNombre = async () => {
    const problema = errorDelNombreDelDirector(nombre)
    setErrorNombre(problema)
    if (problema) return
    try {
      await guardarNombre.mutateAsync({ companiaId: compania.id, nombre })
      avisar('exito', 'Nombre guardado.')
    } catch (e) {
      setErrorNombre(mensajeDeError(e))
    }
  }

  const elegir = async (evento: ChangeEvent<HTMLInputElement>) => {
    const archivo = evento.target.files?.[0]
    evento.target.value = ''
    setErrorArchivo(null)
    if (!archivo) return
    const problema = errorDelArchivoDeFirma({ tipo: archivo.type, tamano: archivo.size })
    if (problema) {
      setErrorArchivo(problema)
      return
    }
    try {
      const procesada = await preparar.mutateAsync(archivo)
      setVista({ png: procesada.png, url: URL.createObjectURL(procesada.png) })
    } catch (e) {
      setErrorArchivo(mensajeDeError(e))
    }
  }

  const confirmar = async () => {
    if (pedido === 'guardar' && vista) {
      await subir.mutateAsync({
        companiaId: compania.id,
        anterior: compania.firmaRuta,
        png: vista.png,
      })
      setVista(null)
      avisar('exito', compania.firmaRuta ? 'Firma reemplazada.' : 'Firma guardada.')
    } else if (pedido === 'eliminar' && compania.firmaRuta) {
      await eliminar.mutateAsync({ companiaId: compania.id, ruta: compania.firmaRuta })
      avisar('exito', 'Firma eliminada.')
    }
  }

  const tieneFirma = Boolean(compania.firmaRuta)
  const ajena = tieneFirma && !estadoFirma.propia
  return (
    <>
      <Tarjeta titulo="Firma del Director de operaciones">
        <p className={estilos.nota}>
          Tu nombre y tu firma van en la línea de firma de las cartas (certificación de horas y
          estadística) y de los libros de horas y programación cuando marcas «Incluir mi firma».
          Solo tú puedes ver y cambiar tu firma.
        </p>
        <div className={estilos.rejilla}>
          <CampoTexto
            etiqueta="Nombre del Director de Operaciones"
            placeholder="Como debe salir en los documentos"
            maxLength={LARGO_MAXIMO_DEL_NOMBRE}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            error={errorNombre ?? undefined}
          />
        </div>
        <div className={estilos.accionesFormulario}>
          <Boton
            variante="secundario"
            onClick={() => void enviarNombre()}
            cargando={guardarNombre.isPending}
            textoCargando="Guardando…"
          >
            Guardar nombre
          </Boton>
        </div>

        <h3 className={estilos.subtitulo}>Imagen de la firma</h3>
        <p className={estilos.nota}>
          {tieneFirma
            ? `Firma cargada${
                compania.firmaActualizadaEn
                  ? ` el ${MOMENTO.format(new Date(compania.firmaActualizadaEn))}`
                  : ''
              }.`
            : 'Todavía no has subido tu firma.'}{' '}
          PNG o JPG de máximo 2 MB, firma en tinta oscura sobre papel blanco. El fondo blanco se
          vuelve transparente y se recortan los márgenes.
        </p>
        {ajena && (
          <p className={estilos.nota} role="status">
            {FIRMA_DE_OTRO_USUARIO}: solo esa persona la puede reemplazar o eliminar, y no puedes
            usarla en tus documentos.
          </p>
        )}
        {!ajena && (
          <div className={estilos.archivoFirma}>
            <label htmlFor={idArchivo}>
              {tieneFirma ? 'Elegir otra imagen para reemplazarla' : 'Elegir la imagen de la firma'}
            </label>
            <input
              id={idArchivo}
              type="file"
              accept={TIPOS_DE_IMAGEN_DE_FIRMA.join(',')}
              onChange={(e) => void elegir(e)}
              disabled={preparar.isPending}
            />
          </div>
        )}
        {preparar.isPending && <p className={estilos.nota}>Preparando la imagen…</p>}
        {errorArchivo && (
          <p className={estilos.errorFormulario} role="alert">
            {errorArchivo}
          </p>
        )}
        {vista && (
          <figure className={estilos.vistaFirma}>
            <img src={vista.url} alt="Vista previa de la firma (fondo transparente)" />
            <figcaption>Vista previa: así quedará sobre la línea de firma.</figcaption>
          </figure>
        )}
        <div className={estilos.accionesFormulario}>
          {vista && (
            <>
              <Boton variante="secundario" onClick={() => setVista(null)}>
                Descartar
              </Boton>
              <Boton onClick={() => setPedido('guardar')}>
                {tieneFirma ? 'Reemplazar firma' : 'Guardar firma'}
              </Boton>
            </>
          )}
          {!vista && tieneFirma && !ajena && (
            <Boton variante="peligro" onClick={() => setPedido('eliminar')}>
              Eliminar firma
            </Boton>
          )}
        </div>
      </Tarjeta>
      <DialogoContrasena
        abierto={pedido !== null}
        titulo={
          pedido === 'eliminar'
            ? 'Eliminar la firma'
            : tieneFirma
              ? 'Reemplazar la firma'
              : 'Guardar la firma'
        }
        textoConfirmar={pedido === 'eliminar' ? 'Eliminar' : 'Guardar'}
        alConfirmar={confirmar}
        alCerrar={() => setPedido(null)}
      >
        <p>Para cambiar tu firma, escribe otra vez tu contraseña.</p>
      </DialogoContrasena>
    </>
  )
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      adjuntos: {
        Row: {
          bucket: string
          certificado_id: string | null
          created_at: string
          created_by: string | null
          id: string
          nombre_archivo: string
          ruta: string
          servicio_id: string | null
          sesion_simulador_id: string | null
          tamano_bytes: number | null
          tipo_mime: string | null
          updated_at: string
          updated_by: string | null
          vuelo_externo_id: string | null
          vuelo_id: string | null
        }
        ComputedFields: never
        Insert: {
          bucket: string
          certificado_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          nombre_archivo: string
          ruta: string
          servicio_id?: string | null
          sesion_simulador_id?: string | null
          tamano_bytes?: number | null
          tipo_mime?: string | null
          updated_at?: string
          updated_by?: string | null
          vuelo_externo_id?: string | null
          vuelo_id?: string | null
        }
        Update: {
          bucket?: string
          certificado_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          nombre_archivo?: string
          ruta?: string
          servicio_id?: string | null
          sesion_simulador_id?: string | null
          tamano_bytes?: number | null
          tipo_mime?: string | null
          updated_at?: string
          updated_by?: string | null
          vuelo_externo_id?: string | null
          vuelo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "adjuntos_certificado_id_fkey"
            columns: ["certificado_id"]
            isOneToOne: false
            referencedRelation: "tripulante_certificados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjuntos_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "servicios_mantenimiento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjuntos_sesion_simulador_id_fkey"
            columns: ["sesion_simulador_id"]
            isOneToOne: false
            referencedRelation: "sesiones_simulador"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjuntos_vuelo_externo_id_fkey"
            columns: ["vuelo_externo_id"]
            isOneToOne: false
            referencedRelation: "vuelos_externos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "adjuntos_vuelo_id_fkey"
            columns: ["vuelo_id"]
            isOneToOne: false
            referencedRelation: "vuelos"
            referencedColumns: ["id"]
          },
        ]
      }
      aeronaves: {
        Row: {
          activa: boolean
          clase: string | null
          created_at: string
          created_by: string | null
          horas_iniciales_min: number
          hp: number | null
          id: string
          id_legado: string | null
          intervalo_servicio_min: number
          marca: string | null
          marca_motor: string | null
          matricula: string
          modelo: string | null
          servicio_base_inicial_min: number
          servicio_base_min: number
          tipo: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          clase?: string | null
          created_at?: string
          created_by?: string | null
          horas_iniciales_min?: number
          hp?: number | null
          id?: string
          id_legado?: string | null
          intervalo_servicio_min: number
          marca?: string | null
          marca_motor?: string | null
          matricula: string
          modelo?: string | null
          servicio_base_inicial_min?: number
          servicio_base_min?: number
          tipo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activa?: boolean
          clase?: string | null
          created_at?: string
          created_by?: string | null
          horas_iniciales_min?: number
          hp?: number | null
          id?: string
          id_legado?: string | null
          intervalo_servicio_min?: number
          marca?: string | null
          marca_motor?: string | null
          matricula?: string
          modelo?: string | null
          servicio_base_inicial_min?: number
          servicio_base_min?: number
          tipo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      aeropuertos: {
        Row: {
          activo: boolean
          codigo_oaci: string
          created_at: string
          created_by: string | null
          descripcion: string
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo_oaci: string
          created_at?: string
          created_by?: string | null
          descripcion: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activo?: boolean
          codigo_oaci?: string
          created_at?: string
          created_by?: string | null
          descripcion?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      auditoria: {
        Row: {
          datos_antes: Json | null
          datos_despues: Json | null
          fecha: string
          id: string
          operacion: string
          registro_id: string
          tabla: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          datos_antes?: Json | null
          datos_despues?: Json | null
          fecha?: string
          id?: string
          operacion: string
          registro_id: string
          tabla: string
          usuario_id?: string | null
        }
        Update: {
          datos_antes?: Json | null
          datos_despues?: Json | null
          fecha?: string
          id?: string
          operacion?: string
          registro_id?: string
          tabla?: string
          usuario_id?: string | null
        }
        Relationships: []
      }
      compania: {
        Row: {
          ciudad: string
          codigo_control_vuelos: string
          codigo_horas: string
          codigo_programacion: string
          created_at: string
          created_by: string | null
          destinatario_estadistica: string | null
          direccion: string | null
          director_operaciones: string | null
          fecha_revision_control_vuelos: string
          fecha_revision_horas: string
          fecha_revision_programacion: string
          firma_actualizada_en: string | null
          firma_ruta: string | null
          firma_usuario_id: string | null
          id: string
          nombre: string
          revision_control_vuelos: string
          revision_horas: string
          revision_programacion: string
          unica: boolean
          updated_at: string
          updated_by: string | null
          web: string | null
        }
        ComputedFields: never
        Insert: {
          ciudad: string
          codigo_control_vuelos?: string
          codigo_horas?: string
          codigo_programacion?: string
          created_at?: string
          created_by?: string | null
          destinatario_estadistica?: string | null
          direccion?: string | null
          director_operaciones?: string | null
          fecha_revision_control_vuelos?: string
          fecha_revision_horas?: string
          fecha_revision_programacion?: string
          firma_actualizada_en?: string | null
          firma_ruta?: string | null
          firma_usuario_id?: string | null
          id?: string
          nombre: string
          revision_control_vuelos?: string
          revision_horas?: string
          revision_programacion?: string
          unica?: boolean
          updated_at?: string
          updated_by?: string | null
          web?: string | null
        }
        Update: {
          ciudad?: string
          codigo_control_vuelos?: string
          codigo_horas?: string
          codigo_programacion?: string
          created_at?: string
          created_by?: string | null
          destinatario_estadistica?: string | null
          direccion?: string | null
          director_operaciones?: string | null
          fecha_revision_control_vuelos?: string
          fecha_revision_horas?: string
          fecha_revision_programacion?: string
          firma_actualizada_en?: string | null
          firma_ruta?: string | null
          firma_usuario_id?: string | null
          id?: string
          nombre?: string
          revision_control_vuelos?: string
          revision_horas?: string
          revision_programacion?: string
          unica?: boolean
          updated_at?: string
          updated_by?: string | null
          web?: string | null
        }
        Relationships: []
      }
      documentos: {
        Row: {
          categoria: string
          created_at: string
          created_by: string | null
          fecha: string
          id: string
          id_legado: string | null
          nombre: string
          ruta: string
          tripulante_solicitante_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          categoria: string
          created_at?: string
          created_by?: string | null
          fecha: string
          id?: string
          id_legado?: string | null
          nombre: string
          ruta: string
          tripulante_solicitante_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          categoria?: string
          created_at?: string
          created_by?: string | null
          fecha?: string
          id?: string
          id_legado?: string | null
          nombre?: string
          ruta?: string
          tripulante_solicitante_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      documentos_firmados: {
        Row: {
          created_at: string
          created_by: string | null
          firmado_en: string
          firmado_por: string | null
          firmado_por_nombre: string | null
          formato: string
          id: string
          nombre_archivo: string
          para_quien: string
          periodo_desde: string
          periodo_hasta: string
          solicitud_id: string | null
          tipo: string
          tripulante_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          firmado_en?: string
          firmado_por?: string | null
          firmado_por_nombre?: string | null
          formato: string
          id?: string
          nombre_archivo: string
          para_quien: string
          periodo_desde: string
          periodo_hasta: string
          solicitud_id?: string | null
          tipo: string
          tripulante_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          firmado_en?: string
          firmado_por?: string | null
          firmado_por_nombre?: string | null
          formato?: string
          id?: string
          nombre_archivo?: string
          para_quien?: string
          periodo_desde?: string
          periodo_hasta?: string
          solicitud_id?: string | null
          tipo?: string
          tripulante_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documentos_firmados_solicitud_id_fkey"
            columns: ["solicitud_id"]
            isOneToOne: false
            referencedRelation: "solicitudes_certificado"
            referencedColumns: ["id"]
          },
        ]
      }
      horas_importadas: {
        Row: {
          created_at: string
          created_by: string | null
          fecha: string
          fuente: string | null
          id: string
          minutos: number
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fecha: string
          fuente?: string | null
          id?: string
          minutos: number
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fecha?: string
          fuente?: string | null
          id?: string
          minutos?: number
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "horas_importadas_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      horas_previas_tripulante: {
        Row: {
          autonomo_dia_min: number
          autonomo_instrumentos_min: number
          autonomo_noche_min: number
          copiloto_dia_min: number
          copiloto_instrumentos_min: number
          copiloto_noche_min: number
          created_at: string
          created_by: string | null
          escuela_doble_comando_min: number
          escuela_instrumentos_sim_min: number
          escuela_noche_min: number
          escuela_solo_min: number
          fecha_corte: string | null
          id: string
          simulador_min: number
          tiempo_total_min: number
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          autonomo_dia_min?: number
          autonomo_instrumentos_min?: number
          autonomo_noche_min?: number
          copiloto_dia_min?: number
          copiloto_instrumentos_min?: number
          copiloto_noche_min?: number
          created_at?: string
          created_by?: string | null
          escuela_doble_comando_min?: number
          escuela_instrumentos_sim_min?: number
          escuela_noche_min?: number
          escuela_solo_min?: number
          fecha_corte?: string | null
          id?: string
          simulador_min?: number
          tiempo_total_min?: number
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          autonomo_dia_min?: number
          autonomo_instrumentos_min?: number
          autonomo_noche_min?: number
          copiloto_dia_min?: number
          copiloto_instrumentos_min?: number
          copiloto_noche_min?: number
          created_at?: string
          created_by?: string | null
          escuela_doble_comando_min?: number
          escuela_instrumentos_sim_min?: number
          escuela_noche_min?: number
          escuela_solo_min?: number
          fecha_corte?: string | null
          id?: string
          simulador_min?: number
          tiempo_total_min?: number
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "horas_previas_tripulante_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: true
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      importaciones: {
        Row: {
          archivo: string
          creados: NonNullable<Json>
          created_at: string
          created_by: string | null
          deshecha_en: string | null
          deshecha_por: string | null
          estado: string
          id: string
          previos: NonNullable<Json>
          resumen: NonNullable<Json>
          tipo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          archivo: string
          creados?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          deshecha_en?: string | null
          deshecha_por?: string | null
          estado?: string
          id?: string
          previos?: NonNullable<Json>
          resumen?: NonNullable<Json>
          tipo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archivo?: string
          creados?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          deshecha_en?: string | null
          deshecha_por?: string | null
          estado?: string
          id?: string
          previos?: NonNullable<Json>
          resumen?: NonNullable<Json>
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      perfiles: {
        Row: {
          activo: boolean
          created_at: string
          created_by: string | null
          id: string
          nombre: string | null
          rol: string | null
          tripulante_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          id: string
          nombre?: string | null
          rol?: string | null
          tripulante_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          nombre?: string | null
          rol?: string | null
          tripulante_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "perfiles_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: true
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      programacion_dias: {
        Row: {
          created_at: string
          created_by: string | null
          estado_cumplido: string | null
          estado_programado: string | null
          fecha: string
          id: string
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          estado_cumplido?: string | null
          estado_programado?: string | null
          fecha: string
          id?: string
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estado_cumplido?: string | null
          estado_programado?: string | null
          fecha?: string
          id?: string
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "programacion_dias_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      reportes_mensuales: {
        Row: {
          created_at: string
          created_by: string | null
          estadisticas: NonNullable<Json>
          estadisticas_generadas_en: string
          id: string
          periodo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          estadisticas: NonNullable<Json>
          estadisticas_generadas_en?: string
          id?: string
          periodo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estadisticas?: NonNullable<Json>
          estadisticas_generadas_en?: string
          id?: string
          periodo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reportes_mensuales_archivos: {
        Row: {
          created_at: string
          created_by: string | null
          generado_en: string
          id: string
          nombre_archivo: string
          reporte_id: string
          ruta: string
          tipo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          generado_en?: string
          id?: string
          nombre_archivo: string
          reporte_id: string
          ruta: string
          tipo: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          generado_en?: string
          id?: string
          nombre_archivo?: string
          reporte_id?: string
          ruta?: string
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reportes_mensuales_archivos_reporte_id_fkey"
            columns: ["reporte_id"]
            isOneToOne: false
            referencedRelation: "reportes_mensuales"
            referencedColumns: ["id"]
          },
        ]
      }
      respaldos: {
        Row: {
          created_at: string
          created_by: string | null
          fecha: string
          id: string
          nota: string | null
          ruta: string
          tamano_bytes: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fecha?: string
          id?: string
          nota?: string | null
          ruta: string
          tamano_bytes?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fecha?: string
          id?: string
          nota?: string | null
          ruta?: string
          tamano_bytes?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      servicios_mantenimiento: {
        Row: {
          aeronave_id: string
          created_at: string
          created_by: string | null
          fecha: string
          horas_aeronave_min: number
          id: string
          id_legado: string | null
          notas: string | null
          tipo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aeronave_id: string
          created_at?: string
          created_by?: string | null
          fecha: string
          horas_aeronave_min: number
          id?: string
          id_legado?: string | null
          notas?: string | null
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aeronave_id?: string
          created_at?: string
          created_by?: string | null
          fecha?: string
          horas_aeronave_min?: number
          id?: string
          id_legado?: string | null
          notas?: string | null
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "servicios_mantenimiento_aeronave_id_fkey"
            columns: ["aeronave_id"]
            isOneToOne: false
            referencedRelation: "aeronaves"
            referencedColumns: ["id"]
          },
        ]
      }
      sesiones_simulador: {
        Row: {
          created_at: string
          created_by: string | null
          equipo: string | null
          fecha: string
          id: string
          tiempo_min: number
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          equipo?: string | null
          fecha: string
          id?: string
          tiempo_min: number
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          equipo?: string | null
          fecha?: string
          id?: string
          tiempo_min?: number
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sesiones_simulador_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitudes_certificado: {
        Row: {
          created_at: string
          created_by: string | null
          desde: string
          documento_id: string | null
          estado: string
          hasta: string
          id: string
          motivo: string | null
          motivo_rechazo: string | null
          resuelta_en: string | null
          resuelta_por: string | null
          resuelta_por_nombre: string | null
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          desde: string
          documento_id?: string | null
          estado?: string
          hasta: string
          id?: string
          motivo?: string | null
          motivo_rechazo?: string | null
          resuelta_en?: string | null
          resuelta_por?: string | null
          resuelta_por_nombre?: string | null
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          desde?: string
          documento_id?: string | null
          estado?: string
          hasta?: string
          id?: string
          motivo?: string | null
          motivo_rechazo?: string | null
          resuelta_en?: string | null
          resuelta_por?: string | null
          resuelta_por_nombre?: string | null
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solicitudes_certificado_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_certificado_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      tripulante_certificados: {
        Row: {
          created_at: string
          created_by: string | null
          equipo: string | null
          fecha: string | null
          id: string
          nombre_curso: string | null
          posicion: string | null
          tipo: string
          tripulante_id: string
          updated_at: string
          updated_by: string | null
          vigencia_meses: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          equipo?: string | null
          fecha?: string | null
          id?: string
          nombre_curso?: string | null
          posicion?: string | null
          tipo: string
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
          vigencia_meses?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          equipo?: string | null
          fecha?: string | null
          id?: string
          nombre_curso?: string | null
          posicion?: string | null
          tipo?: string
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
          vigencia_meses?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tripulante_certificados_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      tripulante_licencias: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          numero: string | null
          tipo: string | null
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          numero?: string | null
          tipo?: string | null
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          numero?: string | null
          tipo?: string | null
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tripulante_licencias_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      tripulantes: {
        Row: {
          activo: boolean
          cargo: string
          created_at: string
          created_by: string | null
          documento_identidad: string | null
          fecha_vinculacion: string | null
          id: string
          id_legado: string | null
          nombre: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          cargo: string
          created_at?: string
          created_by?: string | null
          documento_identidad?: string | null
          fecha_vinculacion?: string | null
          id?: string
          id_legado?: string | null
          nombre: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activo?: boolean
          cargo?: string
          created_at?: string
          created_by?: string | null
          documento_identidad?: string | null
          fecha_vinculacion?: string | null
          id?: string
          id_legado?: string | null
          nombre?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      vuelos: {
        Row: {
          aeronave_id: string
          combustible_remanente: number | null
          combustible_remanente_unidad: string | null
          combustible_tanqueado: number | null
          combustible_tanqueado_unidad: string | null
          combustible_tipo: string | null
          combustible_total: number | null
          combustible_total_unidad: string | null
          copiloto_id: string | null
          created_at: string
          created_by: string | null
          destino: string
          fecha: string
          fuente_importacion: string | null
          hora_apagado: string | null
          hora_aterrizaje: string | null
          hora_despegue: string | null
          hora_encendido: string | null
          id: string
          id_legado: string | null
          numero_hoja: string | null
          numero_vuelo_importado: string | null
          observaciones: string | null
          operador: string | null
          origen: string
          piloto_id: string
          referencia_horaria: string
          tiempo_instrumentos_min: number | null
          tiempo_total_min: number
          tiempo_visual_min: number | null
          tiempo_vuelo_min: number
          tipo_vuelo: string | null
          tipo_vuelo_otro: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aeronave_id: string
          combustible_remanente?: number | null
          combustible_remanente_unidad?: string | null
          combustible_tanqueado?: number | null
          combustible_tanqueado_unidad?: string | null
          combustible_tipo?: string | null
          combustible_total?: number | null
          combustible_total_unidad?: string | null
          copiloto_id?: string | null
          created_at?: string
          created_by?: string | null
          destino: string
          fecha: string
          fuente_importacion?: string | null
          hora_apagado?: string | null
          hora_aterrizaje?: string | null
          hora_despegue?: string | null
          hora_encendido?: string | null
          id?: string
          id_legado?: string | null
          numero_hoja?: string | null
          numero_vuelo_importado?: string | null
          observaciones?: string | null
          operador?: string | null
          origen: string
          piloto_id: string
          referencia_horaria?: string
          tiempo_instrumentos_min?: number | null
          tiempo_total_min?: number
          tiempo_visual_min?: number | null
          tiempo_vuelo_min?: number
          tipo_vuelo?: string | null
          tipo_vuelo_otro?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aeronave_id?: string
          combustible_remanente?: number | null
          combustible_remanente_unidad?: string | null
          combustible_tanqueado?: number | null
          combustible_tanqueado_unidad?: string | null
          combustible_tipo?: string | null
          combustible_total?: number | null
          combustible_total_unidad?: string | null
          copiloto_id?: string | null
          created_at?: string
          created_by?: string | null
          destino?: string
          fecha?: string
          fuente_importacion?: string | null
          hora_apagado?: string | null
          hora_aterrizaje?: string | null
          hora_despegue?: string | null
          hora_encendido?: string | null
          id?: string
          id_legado?: string | null
          numero_hoja?: string | null
          numero_vuelo_importado?: string | null
          observaciones?: string | null
          operador?: string | null
          origen?: string
          piloto_id?: string
          referencia_horaria?: string
          tiempo_instrumentos_min?: number | null
          tiempo_total_min?: number
          tiempo_visual_min?: number | null
          tiempo_vuelo_min?: number
          tipo_vuelo?: string | null
          tipo_vuelo_otro?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vuelos_aeronave_id_fkey"
            columns: ["aeronave_id"]
            isOneToOne: false
            referencedRelation: "aeronaves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vuelos_copiloto_id_fkey"
            columns: ["copiloto_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vuelos_destino_fkey"
            columns: ["destino"]
            isOneToOne: false
            referencedRelation: "aeropuertos"
            referencedColumns: ["codigo_oaci"]
          },
          {
            foreignKeyName: "vuelos_origen_fkey"
            columns: ["origen"]
            isOneToOne: false
            referencedRelation: "aeropuertos"
            referencedColumns: ["codigo_oaci"]
          },
          {
            foreignKeyName: "vuelos_piloto_id_fkey"
            columns: ["piloto_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
      vuelos_externos: {
        Row: {
          aeronave_clase: string
          aeronave_hp: number | null
          aeronave_marca: string
          aeronave_motor: string | null
          aeronave_tipo: string
          cargo: string
          compania: string
          created_at: string
          created_by: string | null
          destino: string
          fecha: string
          hora_apagado: string
          hora_encendido: string
          id: string
          matricula: string
          origen: string
          referencia_horaria: string
          tiempo_instrumentos_min: number | null
          tiempo_total_min: number
          tripulante_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aeronave_clase: string
          aeronave_hp?: number | null
          aeronave_marca: string
          aeronave_motor?: string | null
          aeronave_tipo: string
          cargo: string
          compania: string
          created_at?: string
          created_by?: string | null
          destino: string
          fecha: string
          hora_apagado: string
          hora_encendido: string
          id?: string
          matricula: string
          origen: string
          referencia_horaria: string
          tiempo_instrumentos_min?: number | null
          tiempo_total_min: number
          tripulante_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aeronave_clase?: string
          aeronave_hp?: number | null
          aeronave_marca?: string
          aeronave_motor?: string | null
          aeronave_tipo?: string
          cargo?: string
          compania?: string
          created_at?: string
          created_by?: string | null
          destino?: string
          fecha?: string
          hora_apagado?: string
          hora_encendido?: string
          id?: string
          matricula?: string
          origen?: string
          referencia_horaria?: string
          tiempo_instrumentos_min?: number | null
          tiempo_total_min?: number
          tripulante_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vuelos_externos_tripulante_id_fkey"
            columns: ["tripulante_id"]
            isOneToOne: false
            referencedRelation: "tripulantes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      aeronaves_minutos_vuelo: {
        Row: {
          aeronave_id: string | null
          minutos_vuelo: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      tripulantes_directorio: {
        Row: {
          activo: boolean | null
          cargo: string | null
          id: string | null
          nombre: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      asegurar_aeropuerto: { Args: { p_codigo: string }; Returns: undefined }
      deshacer_importacion: { Args: { p_id: string }; Returns: undefined }
      estado_programado_del_dia: {
        Args: { p_fecha: string; p_tripulantes: string[] }
        Returns: {
          estado: string
          tripulante_id: string
        }[]
      }
      horas_para_limites: {
        Args: { p_fecha: string; p_tripulantes: string[] }
        Returns: {
          fecha: string
          minutos: number
          origen: string
          tripulante_id: string
        }[]
      }
      importar_libro: { Args: { p: Json }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

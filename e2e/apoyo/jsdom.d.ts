// Tipos mínimos de jsdom para e2e/apoyo/archivosDeImportacion.ts (el proyecto no instala @types/jsdom).
// Solo lo que se usa: el constructor y las clases DOMParser y XMLSerializer de su ventana.
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string)
    readonly window: {
      DOMParser: typeof DOMParser
      XMLSerializer: typeof XMLSerializer
    }
  }
}

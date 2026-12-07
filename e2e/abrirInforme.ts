/**
 * `npm run e2e:informe`: abre en el navegador el informe en español de la última corrida
 * (informe-e2e/index.html). El informe se escribe al terminar `npm run e2e`.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CARPETA_INFORME } from './apoyo/informeDeLimpieza.ts'

const informe = join(CARPETA_INFORME, 'index.html')

if (!existsSync(informe)) {
  console.error('Todavía no hay informe: corre primero «npm run e2e».')
  process.exitCode = 1
} else {
  const [programa, argumentos] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', informe]]
      : process.platform === 'darwin'
        ? ['open', [informe]]
        : ['xdg-open', [informe]]
  spawn(programa, argumentos, { detached: true, stdio: 'ignore' }).unref()
  console.log(`Informe: ${informe}`)
}

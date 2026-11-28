interface EnConstruccionProps {
  titulo: string
}

export function EnConstruccion({ titulo }: EnConstruccionProps) {
  return (
    <section>
      <h1>{titulo}</h1>
      <p>En construcción</p>
    </section>
  )
}

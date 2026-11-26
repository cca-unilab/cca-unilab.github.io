// Selo com o Status da contratação no sistema PCA atual (cor pelo número do status).

/** "2 - Preparação" → classe "s2"; vazio → fora da planilha do PCA. */
export function SeloStatusPca({ status }: { status: string }) {
  if (!status) return <span class="selo s-vazio">Fora do PCA</span>;
  const numero = status.match(/^(\d)/)?.[1] ?? 'x';
  return (
    <span class={`selo s${numero}`} title={`Status no sistema PCA: ${status}`}>
      {status.replace(/^\d\s*-\s*/, '')}
    </span>
  );
}

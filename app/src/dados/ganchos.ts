// Ganchos (hooks) da interface para ler dados e se atualizar quando eles mudam.
import { useEffect, useState } from 'preact/hooks';
import { aoMudarDados, lerConfig, listarTodos, type MapaEntidades } from './repositorio';
import type { Config, Entidade } from '../dominio/tipos';
import { CONFIG_PADRAO } from '../dominio/tipos';
import { anoEmUso } from '../dominio/virada';
import { aplicarCatalogo } from '../dominio/linha';

/** Executa a consulta e repete sempre que qualquer dado local mudar. */
export function useConsulta<T>(consulta: () => Promise<T>, inicial: T, deps: unknown[] = []): T {
  const [valor, setValor] = useState<T>(inicial);
  useEffect(() => {
    let ativo = true;
    const executar = () => consulta().then((v) => ativo && setValor(v));
    executar();
    const cancelar = aoMudarDados(executar);
    return () => {
      ativo = false;
      cancelar();
    };
  }, deps);
  return valor;
}

/**
 * Lê uma entidade para a tela. Os processos da Linha de produção dependem dos caminhos cadastrados: o catálogo é lido e
 * aplicado ANTES de entregá-los. Sem isso, logo depois do login um processo num caminho novo (ex.: Adesão a ata) chegava à
 * tela antes do caminho, a tela quebrava no meio do desenho e ficava uma cópia "fantasma" dela (14/12/2026).
 */
export async function lerParaATela<E extends Entidade>(entidade: E): Promise<MapaEntidades[E][]> {
  if (entidade === 'linhas') aplicarCatalogo(await listarTodos('cadastros'));
  const lista = await listarTodos(entidade);
  if (entidade === 'cadastros') aplicarCatalogo(lista as MapaEntidades['cadastros'][]);
  return lista;
}

export function useEntidade<E extends Entidade>(entidade: E): MapaEntidades[E][] {
  return useConsulta(() => lerParaATela(entidade), [] as MapaEntidades[E][], [entidade]);
}

/** Ano em que as telas abrem (o da última virada do ano; dominio/virada.ts). */
export function useAnoEmUso(): number {
  return anoEmUso(useEntidade('viradas'));
}

/**
 * Os caminhos e os documentos e marcos cadastrados (Cadastros, 11/12/2026) passam a valer nas regras da tela
 * (dominio/linha.ts, aplicarCatalogo). Chamado no topo da estrutura (ui/App.tsx), antes das telas e painéis.
 */
export function useCatalogoLinha(): void {
  aplicarCatalogo(useEntidade('cadastros'));
}

export function useConfig(): Config {
  return useConsulta(lerConfig, CONFIG_PADRAO);
}

/** Força uma nova renderização a cada minuto (para "atrasada" e "hoje" ficarem corretos). */
export function useAgora(intervaloMs = 60_000): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return agora;
}

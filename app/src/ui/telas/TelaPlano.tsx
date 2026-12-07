// Módulo 1 — Plano de Contratações (espelho do PNCP + situação no sistema PCA atual).
import { useMemo, useState } from 'preact/hooks';
import {
  anoPadrao,
  anosDisponiveis,
  CATEGORIAS,
  dataBR,
  FILTRO_INICIAL,
  filtrarContratacoes,
  moeda,
  moedaCurta,
  ordenarContratacoes,
  resumirPlano,
  STATUS_PCA,
  ultimaSincronizacao,
  type FiltroPlano,
} from '../../dominio/contratacoes';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { IconeLista } from '../icones';
import { BotaoSincronizarPncp, InfoUltimaSincronizacao } from '../componentes/SincronizacaoPncp';
import { SeloStatusPca } from '../componentes/SeloStatusPca';

export function TelaPlano() {
  const { abrirPainel, painel } = useEstado();
  const todas = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const ultima = ultimaSincronizacao(useEntidade('sincronizacoes'));
  const [filtro, setFiltro] = useState<FiltroPlano>(FILTRO_INICIAL);

  const anos = anosDisponiveis(todas);
  const ano = filtro.ano ?? anoPadrao(todas, anoUso);
  const f = { ...filtro, ano };
  const lista = useMemo(() => ordenarContratacoes(filtrarContratacoes(todas, f)), [todas, filtro, ano]);
  const resumo = resumirPlano(lista);
  const mudar = (parcial: Partial<FiltroPlano>) => setFiltro({ ...f, ...parcial });
  const filtrando = f.categoria || f.statusPca || f.busca || f.situacao !== 'no_plano';

  return (
    <>
      <header class="cabecalho cabecalho-acoes">
        <div>
          <h1>Plano de Contratações {ano ?? ''}</h1>
          <InfoUltimaSincronizacao ultima={ultima} />
        </div>
        <BotaoSincronizarPncp />
      </header>
      <div class="conteudo">
        {todas.length === 0 ? (
          <div class="vazio grande">
            <IconeLista />
            <strong>Nenhuma contratação ainda</strong>
            Toque em “Sincronizar agora” para buscar o plano no PNCP.
          </div>
        ) : (
          <>
            <div class="numeros">
              <div class="numero">
                <small>Contratações</small>
                <strong>{resumo.total}</strong>
              </div>
              <div class="numero">
                <small>Valor estimado</small>
                <strong title={moeda(resumo.valor)}>{moedaCurta(resumo.valor)}</strong>
              </div>
              {resumo.porCategoria.map((p) => (
                <button
                  key={p.categoria}
                  class="numero clicavel"
                  aria-pressed={f.categoria === p.categoria}
                  onClick={() => mudar({ categoria: f.categoria === p.categoria ? '' : p.categoria })}
                  title={`${p.quantidade} contratação(ões) · ${moeda(p.valor)}`}
                >
                  <small>{p.categoria}</small>
                  <strong>{p.quantidade}</strong>
                  <span>{moedaCurta(p.valor)}</span>
                </button>
              ))}
            </div>

            <div class="filtros">
              {anos.length > 1 && (
                <div class="segmentado" role="radiogroup" aria-label="Ano">
                  {anos.map((a) => (
                    <button key={a} role="radio" aria-checked={a === ano} onClick={() => mudar({ ano: a })}>
                      {a}
                    </button>
                  ))}
                </div>
              )}
              <input
                class="campo busca"
                type="search"
                placeholder="Buscar por número, objeto, UD ou processo"
                value={f.busca}
                onInput={(e) => mudar({ busca: e.currentTarget.value })}
              />
              <select class="campo" aria-label="Categoria" value={f.categoria} onChange={(e) => mudar({ categoria: e.currentTarget.value })}>
                <option value="">Todas as categorias</option>
                {CATEGORIAS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select class="campo" aria-label="Status no PCA" value={f.statusPca} onChange={(e) => mudar({ statusPca: e.currentTarget.value })}>
                <option value="">Todos os status do PCA</option>
                {STATUS_PCA.map((s) => (
                  <option key={s}>{s}</option>
                ))}
                <option value="sem_pca">Fora da planilha do PCA</option>
              </select>
              <select
                class="campo"
                aria-label="Situação no PNCP"
                value={f.situacao}
                onChange={(e) => mudar({ situacao: e.currentTarget.value as FiltroPlano['situacao'] })}
              >
                <option value="no_plano">No plano do PNCP</option>
                <option value="retirada">Retiradas do plano</option>
                <option value="">Todas</option>
              </select>
              {filtrando && (
                <button class="botao fantasma" onClick={() => setFiltro({ ...FILTRO_INICIAL, ano })}>
                  Limpar filtros
                </button>
              )}
            </div>

            {lista.length === 0 ? (
              <div class="vazio">
                <strong>Nada encontrado</strong>
                Mude ou limpe os filtros.
              </div>
            ) : (
              <div class="tabela-plano" role="table" aria-label="Contratações">
                <div class="linha-plano cabeca" role="row">
                  <span role="columnheader">Nº</span>
                  <span role="columnheader">Objeto</span>
                  <span role="columnheader" class="categoria">
                    Categoria
                  </span>
                  <span role="columnheader" class="num">
                    Valor estimado
                  </span>
                  <span role="columnheader" class="previsao">
                    Previsão
                  </span>
                  <span role="columnheader">Status no PCA</span>
                </div>
                {lista.map((c) => (
                  <button
                    key={c.id}
                    role="row"
                    class={`linha-plano${c.situacao_pncp === 'retirada' ? ' retirada' : ''}`}
                    aria-current={painel?.id === c.id}
                    onClick={() => abrirPainel({ tipo: 'contratacao', id: c.id })}
                  >
                    <span role="cell" class="pgc">
                      {c.pgc}
                    </span>
                    <span role="cell" class="objeto">
                      <strong>{c.objeto}</strong>
                      <small>
                        {[c.pca_ud, c.pca_processo, c.situacao_pncp === 'retirada' ? 'Retirada do PNCP' : ''].filter(Boolean).join(' · ') ||
                          `${c.qtd_itens} ${c.qtd_itens === 1 ? 'item' : 'itens'}`}
                      </small>
                    </span>
                    <span role="cell" class="categoria">
                      {c.categoria || '—'}
                    </span>
                    <span role="cell" class="num">
                      {moeda(c.valor_estimado)}
                    </span>
                    <span role="cell" class="previsao">
                      {dataBR(c.previsao_inicio)}
                    </span>
                    <span role="cell">
                      <SeloStatusPca status={c.pca_status} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

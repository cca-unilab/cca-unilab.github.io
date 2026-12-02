// Painel da tela Cadastros: unidade ou modalidade (PainelCadastro). O servidor confere tudo. (F10: pessoas, em PainelUsuario.)
import { useEffect, useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { CAMINHOS, LISTA_CAMINHOS } from '../../dominio/linha';
import type { Cadastro, Caminho } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { salvarCadastro } from '../acoes/cadastros';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { usePedido } from './usePedido';

export function PainelCadastro({ tipo, id }: { tipo: Cadastro['tipo']; id: string }) {
  const { fecharPainel, perguntar, avisar } = useEstado();
  const coord = editaTudo(useUsuario());
  const salvo = useEntidade('cadastros').find((c) => c.id === id);
  const fichas = useEntidade('fichas');
  const { erro, ocupado, executar } = usePedido();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [caminhos, setCaminhos] = useState<Caminho[]>([]);
  const [ativo, setAtivo] = useState(true);
  useEffect(() => {
    setNome(salvo?.nome ?? '');
    setDescricao(salvo?.descricao ?? '');
    setCaminhos(salvo?.caminhos ?? []);
    setAtivo(salvo?.situacao !== 'inativo');
  }, [salvo?.atualizado_em]);
  if (id && !salvo) return <p class="dica">Item não encontrado.</p>;

  async function salvar(e: Event) {
    e.preventDefault();
    const novo = nome.trim().replace(/\s+/g, ' ');
    const usos = salvo && salvo.nome !== novo ? fichas.filter((f) => (tipo === 'unidade' ? f.ud : f.modalidade) === salvo.nome).length : 0;
    if (usos) {
      const ok = await perguntar(`Mudar o nome de ${salvo!.nome} para ${novo}?`, [{ valor: 'sim', rotulo: 'Mudar o nome', estilo: 'primario' }], `O nome muda também em ${usos} ${usos === 1 ? 'ficha' : 'fichas'}.`);
      if (!ok) return;
    }
    const ok = await executar(async () => void (await salvarCadastro({ ...(id ? { id } : {}), tipo, nome, descricao, caminhos, situacao: ativo ? 'ativo' : 'inativo' })));
    if (!ok) return;
    avisar({ texto: `${novo}: salvo` });
    fecharPainel();
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Nome
        <input class="campo" maxLength={80} value={nome} disabled={!coord || ocupado} onInput={(e) => setNome(e.currentTarget.value)} required />
      </label>
      <label class="rotulo">
        Descrição <small>(opcional)</small>
        <input class="campo" maxLength={160} value={descricao} disabled={!coord || ocupado} onInput={(e) => setDescricao(e.currentTarget.value)} />
      </label>
      {tipo === 'modalidade' && (
        <div class="rotulo">
          Caminho na Linha de produção
          <div class="chips">
            {LISTA_CAMINHOS.map((c) => (
              <button key={c} type="button" class="chip" aria-pressed={caminhos.includes(c)} disabled={!coord || ocupado} onClick={() => setCaminhos(caminhos.includes(c) ? caminhos.filter((x) => x !== c) : [...caminhos, c])}>
                {CAMINHOS[c].rotulo}
              </button>
            ))}
          </div>
          <small>Com um só, o caminho vem junto com a modalidade; com mais de um, a pessoa escolhe. Os processos que já têm caminho não mudam.</small>
        </div>
      )}
      {salvo && (
        <label class="interruptor">
          <span>
            Ativa <small> — inativa sai das listas, mas continua nas fichas que a usam</small>
          </span>
          <input type="checkbox" checked={ativo} disabled={!coord || ocupado} onChange={(e) => setAtivo(e.currentTarget.checked)} />
        </label>
      )}
      {erro && <p class="erros" role="alert">{erro}</p>}
      <div class="acoes-form">
        <button type="button" class="botao" onClick={fecharPainel}>
          {coord ? 'Cancelar' : 'Fechar'}
        </button>
        {coord && (
          <button type="submit" class="botao primario" disabled={ocupado || nome.trim().length < 2 || (tipo === 'modalidade' && !caminhos.length)}>
            {ocupado ? 'Salvando…' : 'Salvar'}
          </button>
        )}
      </div>
    </form>
  );
}

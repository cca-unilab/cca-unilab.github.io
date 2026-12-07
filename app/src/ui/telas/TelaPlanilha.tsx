// Tela "Planilha e backups" (Administração): abrir a planilha, ver as cópias de segurança da pasta "Backups",
// fazer uma cópia agora e — só o Administrador, com o modo administrador ligado — restaurar uma cópia.
// Servidor: backend/backup.js (atenderBackups). Ações: ../acoes/backups.ts.
import { useEffect, useState } from 'preact/hooks';
import { gerenciaUsuarios } from '../../dominio/acesso';
import { lerVerComo } from '../../sync/motor';
import { useUsuarioReal } from '../sessao';
import { useEstado } from '../estado';
import { irPara } from '../rotas';
import { carregarBackups, fazerCopiaAgora, restaurarCopia, type CopiaBackup, type SituacaoBackups } from '../acoes/backups';

const TIPOS: Record<CopiaBackup['tipo'], string> = {
  automatica: 'Automática',
  manual: 'Feita na tela',
  antes_restaurar: 'Antes de restaurar',
  outra: 'Outra',
};
const fmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const quando = (iso: string) => (iso ? fmt.format(new Date(iso)) : '');
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function TelaPlanilha() {
  const eu = useUsuarioReal();
  const { avisar } = useEstado();
  const [situacao, setSituacao] = useState<SituacaoBackups | null>(null);
  const [erro, setErro] = useState('');
  const [copiando, setCopiando] = useState(false);
  const [restaurando, setRestaurando] = useState<CopiaBackup | null>(null);

  const carregar = () => {
    setErro('');
    carregarBackups()
      .then(setSituacao)
      .catch((e) => setErro(mensagem(e)));
  };
  useEffect(carregar, []);

  async function copiarAgora() {
    setCopiando(true);
    setErro('');
    try {
      if (lerVerComo()) throw new Error('Saia do “Ver como…” antes.');
      const r = await fazerCopiaAgora();
      setSituacao(r);
      avisar({ texto: 'Cópia feita na pasta Backups' });
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setCopiando(false);
    }
  }

  const ultima = situacao?.backups[0];
  const ultimaAuto = situacao?.backups.find((b) => b.tipo === 'automatica');
  const restaura = eu?.nivel === 'administrador';

  return (
    <>
      <header class="cabecalho">
        <h1>Planilha e backups</h1>
        <button class="botao" onClick={carregar}>
          Atualizar
        </button>
      </header>
      <div class="conteudo">
        {erro && <p class="erros" role="alert">{erro}</p>}
        {!situacao && !erro && <p class="dica">Carregando…</p>}
        {situacao && (
          <>
            <section class="cartao">
              <h2>Cópias de segurança</h2>
              <ul class="info-lista">
                <li>
                  <span>Cópia automática</span>
                  <strong>{situacao.automatica ? `Ligada: de segunda a sexta, ao meio-dia (${situacao.hora}h)` : 'Desligada'}</strong>
                </li>
                <li>
                  <span>Última cópia</span>
                  <strong>{ultima ? quando(ultima.criado) : 'Nenhuma ainda'}</strong>
                </li>
                <li>
                  <span>Última automática</span>
                  <strong>{ultimaAuto ? quando(ultimaAuto.criado) : 'Nenhuma ainda'}</strong>
                </li>
              </ul>
              {!situacao.automatica && (
                <p class="alerta">
                  A cópia automática não está ligada. No editor do Apps Script (conta Unilab), execute <code>instalarGatilhoBackupAutomatico</code>.
                </p>
              )}
              <p class="dica">
                As cópias ficam na pasta <strong>Backups</strong>, ao lado da planilha. Das automáticas, ficam só as últimas {situacao.manter}; as mais antigas vão
                para a lixeira do Drive (dá para recuperar por cerca de 30 dias). As feitas nesta tela nunca são apagadas sozinhas.
              </p>
              <div class="acoes-linha">
                <button class="botao primario" disabled={copiando} onClick={copiarAgora}>
                  {copiando ? 'Copiando…' : 'Fazer cópia agora'}
                </button>
                <a class="botao" href={situacao.planilha} target="_blank" rel="noopener noreferrer">
                  Abrir a planilha
                </a>
                {situacao.pasta && (
                  <a class="botao" href={situacao.pasta} target="_blank" rel="noopener noreferrer">
                    Abrir a pasta Backups
                  </a>
                )}
              </div>
            </section>

            {restaurando && <CartaoRestaurar copia={restaurando} aoFechar={() => setRestaurando(null)} aoRestaurar={setSituacao} />}

            <div class="tabela-auditoria">
              {situacao.backups.map((b) => (
                <div key={b.id} class="linha-auditoria">
                  <span class="quando">{quando(b.criado)}</span>
                  <span class="quem">{TIPOS[b.tipo]}</span>
                  <span class="oque">
                    <strong>{b.nome}</strong>
                    <small>
                      <a class="link-inline" href={b.url} target="_blank" rel="noopener noreferrer">
                        Abrir
                      </a>
                      {restaura && (
                        <>
                          {' · '}
                          <button class="link-inline" onClick={() => setRestaurando(b)}>
                            Restaurar…
                          </button>
                        </>
                      )}
                    </small>
                  </span>
                </div>
              ))}
              {!situacao.backups.length && <p class="dica" style={{ padding: '14px' }}>Nenhuma cópia ainda.</p>}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Confirmação da restauração: modo administrador ligado e a palavra RESTAURAR. */
function CartaoRestaurar({ copia, aoFechar, aoRestaurar }: { copia: CopiaBackup; aoFechar: () => void; aoRestaurar: (s: SituacaoBackups) => void }) {
  const eu = useUsuarioReal();
  const { avisar } = useEstado();
  const [palavra, setPalavra] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ligado = gerenciaUsuarios(eu);

  async function aoConfirmar(e: Event) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    try {
      if (lerVerComo()) throw new Error('Saia do “Ver como…” antes.');
      const r = await restaurarCopia(copia.id, palavra);
      aoRestaurar(r);
      aoFechar();
      avisar({ texto: `Planilha restaurada (${quando(copia.criado)}). O estado anterior ficou guardado na pasta Backups.` });
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section class="cartao">
      <h2>Restaurar a cópia de {quando(copia.criado)}</h2>
      <p class="dica">
        A planilha volta a ficar <strong>como estava nesta cópia</strong>: fichas, Linha de produção, prazos, DAPC, CheckList, cadastros, agenda e o plano do PNCP. O
        que foi registrado depois dela some. <strong>Não voltam no tempo</strong>: usuários, senhas, sessões e a auditoria. Antes, o sistema guarda o estado de agora numa
        cópia “antes de restaurar” (para desfazer, restaure essa). Os aparelhos de todos apagam a cópia deles e baixam tudo de novo; o que alguém tiver deixado sem
        enviar se perde.
      </p>
      {!ligado ? (
        <p class="alerta">
          Ligue o modo administrador para restaurar.{' '}
          <button class="link-inline" onClick={() => irPara('modo-admin')}>
            Ligar o modo administrador
          </button>
        </p>
      ) : (
        <form class="formulario" onSubmit={aoConfirmar}>
          <label class="rotulo">
            Digite RESTAURAR para confirmar
            <input class="campo" autoComplete="off" value={palavra} disabled={ocupado} onInput={(e) => setPalavra(e.currentTarget.value)} />
          </label>
          {erro && <p class="erros" role="alert">{erro}</p>}
          <div class="acoes-linha">
            <button type="submit" class="botao perigo" disabled={ocupado || palavra.trim().toUpperCase() !== 'RESTAURAR'}>
              {ocupado ? 'Restaurando… (pode levar um minuto)' : 'Restaurar esta cópia'}
            </button>
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={aoFechar}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

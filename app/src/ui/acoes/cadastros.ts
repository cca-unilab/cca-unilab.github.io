// Ações da tela Cadastros: tudo é pedido ao servidor. CPF e SIAPE só ficam na memória, enquanto a tela está aberta.
import { useEffect, useState } from 'preact/hooks';
import type { Area } from '../../dominio/acesso';
import type { Cadastro } from '../../dominio/tipos';
import { ErroSomenteLeitura } from '../../dados/repositorio';
import { aoMudarSessao, chamarComSessao, lerSessao, lerVerComo, sincronizar } from '../../sync/motor';
import { pedirAoServidor } from './servidor';

const bloquearVerComo = () => {
  if (lerVerComo()) throw new ErroSomenteLeitura('Modo “Ver como…”: nada é gravado. Use “Voltar” na faixa azul para sair dele.');
};

/** Uma ida ao servidor; o que ele gravou entra na tela na hora (F09, 03/12/2026). */
const pedir = <T extends object>(op: string, dados: object): Promise<T> => pedirAoServidor<T>('cadastro', { op, ...dados });

export const copiarCadastroDoPca = (tipo: Cadastro['tipo']) => pedir<{ quantidade: number }>('copiar', { tipo });
export const salvarCadastro = (dados: Pick<Cadastro, 'tipo' | 'nome' | 'descricao' | 'caminhos' | 'situacao'> & { id?: string }) => pedir<{ fichas: number }>('salvar', dados);
export const trocarNomeNasFichas = (de: string, para: string) => pedir<{ fichas: number }>('trocar_nome', { de, para });

/* ---------------- Integrantes (só quem coordena) ---------------- */

export interface Integrante {
  id: string;
  nome: string;
  login: string;
  areas: Area[];
  ativo: boolean;
  /** '' = pela área (CCA ou DAPC). */
  integrante: '' | 'SIM' | 'NAO';
  siape: string;
  cpf: string;
}

let lista: Integrante[] | null = null;
let erro = '';
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((fn) => fn());

/** Ao sair ou trocar de pessoa, a lista é esquecida. */
let dono: string | null = null;
aoMudarSessao(() => {
  const atual = lerSessao()?.usuario.id ?? null;
  if (atual === dono) return;
  dono = atual;
  lista = null;
  erro = '';
});

type Resposta = { integrantes: Integrante[]; quantidade?: number };

export async function carregarIntegrantes() {
  try {
    lista = (await chamarComSessao<Resposta>('integrantes')).integrantes;
    erro = '';
  } catch (e) {
    erro = e instanceof Error ? e.message : String(e);
  }
  avisar();
}

/** Lista com CPF e SIAPE; `pode` = a pessoa coordena (sem isso, nem pede). */
export function useIntegrantes(pode: boolean): { integrantes: Integrante[] | null; erro: string } {
  const [, forcar] = useState(0);
  useEffect(() => {
    if (!pode) return;
    const fn = () => forcar((n) => n + 1);
    ouvintes.add(fn);
    void carregarIntegrantes();
    return () => {
      ouvintes.delete(fn);
      if (ouvintes.size) return;
      lista = null; // fechou a tela: os dados pessoais saem da memória
    };
  }, [pode]);
  return { integrantes: pode ? lista : null, erro };
}

async function pedirIntegrantes(op: string, dados: object = {}): Promise<Resposta> {
  bloquearVerComo();
  const r = await chamarComSessao<Resposta>('integrantes', { op, ...dados });
  lista = r.integrantes;
  avisar();
  void sincronizar(); // a lista de integrantes dos formulários acompanha, sem fazer esperar
  return r;
}

export const salvarIntegrante = (i: Pick<Integrante, 'id' | 'siape' | 'cpf' | 'integrante'>) => pedirIntegrantes('salvar', i);
export const trazerIntegrantesDoPca = () => pedirIntegrantes('trazer_pca');

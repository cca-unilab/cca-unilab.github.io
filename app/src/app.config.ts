// ============================================================================
//  CONFIGURAÇÃO DO APP — o primeiro arquivo a ajustar num projeto novo.
//  (O script criar-projeto.ps1 preenche estes valores perguntando ao usuário.)
// ============================================================================

export type Dispositivo = 'tablet' | 'celular' | 'pc';

export const APP = {
  /** Nome completo (aparece na tela de instalação e no título). */
  nome: 'Sistema CCA',
  /** Nome curto (aparece embaixo do ícone na tela inicial). */
  nomeCurto: 'CCA',
  descricao: 'Sistema da Coordenação de Contratações e Aquisições (Unilab)',
  /** Cor principal (botões, destaques, barra do sistema). */
  corPrimaria: '#3b0304',
  /**
   * Em quais aparelhos o app será usado. Muda o layout:
   *  • só 'celular'           → layout de celular em qualquer tela, orientação retrato
   *  • inclui 'tablet'        → menu lateral em paisagem, alvos de toque grandes (48 px)
   *  • inclui 'pc'            → efeitos de mouse (hover) e atalhos de teclado
   *  • só 'pc'                → alvos de toque menores (40 px)
   */
  dispositivos: ['tablet', 'pc'] as Dispositivo[],
};

/**
 * Endereço do backend (Apps Script, implantação versionada — termina em /exec).
 * Para testar com o servidor falso local: VITE_URL_BACKEND=http://localhost:8787 npm run dev
 */
export const URL_BACKEND: string =
  import.meta.env?.VITE_URL_BACKEND ||
  'https://script.google.com/macros/s/AKfycbxZ-U2Gv8W3cgUZ80yHvZb-8BLsaZxZKoqr8yiDSaz893_gGKSmRs7ld2zuDEBy_Jkp/exec';

export const usaDispositivo = (d: Dispositivo) => APP.dispositivos.includes(d);
export const somenteCelular = APP.dispositivos.length === 1 && APP.dispositivos[0] === 'celular';
export const somentePc = APP.dispositivos.length === 1 && APP.dispositivos[0] === 'pc';

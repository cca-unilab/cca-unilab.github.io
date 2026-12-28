import { render } from 'preact';
import { App } from './ui/App';
import { APP, somenteCelular, somentePc, usaDispositivo } from './app.config';
import { garantirDadosIniciais, lerConfig, pedirArmazenamentoPersistente } from './dados/repositorio';
import { aplicarTema } from './ui/tema';
import { carregarSessao, iniciarSincronizacao } from './sync/motor';
import { vigiarInternet } from './sync/internet';
import './estilos/global.css';
import './estilos/formularios.css';
import './estilos/itens.css';
import './estilos/ajustes.css';
import './estilos/plano.css';
import './estilos/prazos.css';
import './estilos/linha.css';
import './estilos/inicio.css';
import './estilos/atencao.css';
import './estilos/checklist.css';
import './estilos/itensTr.css';
import './estilos/calendario.css';
import './estilos/visitante.css';
import './estilos/agenda.css';
import './estilos/acesso.css';
import './estilos/menu.css';
import './estilos/virada.css';
import './estilos/paineis.css';
import './estilos/relatorios.css';
import './estilos/manuais.css';

// Perfil de dispositivos (app.config.ts) → classes que ajustam o layout (ver global.css)
const html = document.documentElement;
html.classList.toggle('so-celular', somenteCelular);
html.classList.toggle('so-pc', somentePc);
html.classList.toggle('com-pc', usaDispositivo('pc'));
html.style.setProperty('--primaria-app', APP.corPrimaria);
document.title = APP.nome;

lerConfig().then((c) => aplicarTema(c.tema));
vigiarInternet();
// A sessão é conferida antes de qualquer sincronização (sem sessão válida, abre a tela de login)
garantirDadosIniciais()
  .then(() => carregarSessao())
  .then(() => iniciarSincronizacao());
pedirArmazenamentoPersistente();

render(<App />, document.getElementById('app')!);

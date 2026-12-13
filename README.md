# Controle Web para TV LG

Aplicação web que transforma um celular ou computador em um controle remoto para uma TV LG com webOS. A interface é servida pelo próprio backend e permite navegar pelos menus, ajustar o volume, digitar texto, abrir aplicativos e movimentar o ponteiro da TV.

## Como funciona

O projeto tem duas partes que trabalham juntas:

- **Frontend** (`frontend/`): página responsiva em HTML, CSS e JavaScript. `ui.js` cuida da apresentação; `controller.js` envia as ações do usuário à API.
- **Backend** (`backend/`): API assíncrona em FastAPI. Ela serve a página e os arquivos estáticos, valida os pedidos e encaminha os comandos à TV por meio da biblioteca `aiowebostv`.

Ao iniciar, a aplicação conecta à TV. Na primeira conexão, a TV pode pedir autorização para emparelhar o dispositivo. A chave de cliente recebida é guardada em `backend/.tv_credentials.json` para reutilizar nas próximas execuções. Esse arquivo e o `.env` estão excluídos do Git.

O servidor só aceita pedidos de endereços IP privados ou locais (localhost). Assim, o celular e o computador que executa o servidor precisam estar na mesma rede local que a TV.

## Requisitos

- Python 3.10 ou superior.
- Uma TV LG com webOS acessível na rede local e com o controle por rede habilitado.
- Um computador e a TV conectados à mesma rede. Para abrir a interface no celular, conecte-o também a essa rede.

## Instalação e execução

Abra um terminal na pasta `Web Controller` e execute:

```powershell
cd "Web Controller"
python -m venv .venv
```

Ative o ambiente virtual:

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1

# Linux ou macOS (use este comando no lugar do comando do Windows)
source .venv/bin/activate
```

Instale as dependências:

```bash
pip install -r backend/requirements.txt aiohttp
```

`aiohttp` é usado pelo backend para obter os ícones dos aplicativos da TV, mas ainda não consta em `backend/requirements.txt`; por isso aparece explicitamente no comando acima.

Crie um arquivo `.env` dentro de `backend/` com o endereço IP da TV:

```dotenv
TV_IP=192.168.1.50
```

Substitua o exemplo pelo IP real da TV. O valor deve ser um endereço IPv4 ou IPv6 que o computador consiga alcançar na rede local. Depois, ainda na pasta `Web Controller`, inicie o servidor:

```bash
python -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
```

Na primeira execução, aceite o pedido de conexão que aparecer na TV. No computador, abra `http://localhost:8000`. Em outro dispositivo da rede, abra `http://IP_DO_COMPUTADOR:8000`, substituindo pelo endereço local do computador que está rodando o servidor.

Para encerrar, pressione `Ctrl+C` no terminal. A TV não precisa ser configurada novamente a cada execução enquanto o arquivo de credenciais for mantido.

## Recursos disponíveis

- **Controle direcional:** cima, baixo, esquerda, direita, OK, voltar e Home. Manter uma direção pressionada repete o comando.
- **Volume:** aumentar ou diminuir; manter o botão pressionado repete o ajuste.
- **Teclado:** envia até 500 caracteres ao campo de texto que estiver selecionado na TV. Selecione primeiro o campo na TV.
- **Aplicativos:** lista os aplicativos instalados, mostra seus ícones quando disponíveis e permite iniciá-los.
- **Touchpad:** arraste para mover o ponteiro e toque para clicar. O movimento é enviado em pequenos intervalos para a TV.
- **Status:** a interface consulta a conexão com a TV a cada cinco segundos enquanto a página está visível.

## API HTTP

Os comandos retornam JSON. Quando a TV não está conectada ou ocorre uma falha ao enviar uma ação, a API responde com erro HTTP (geralmente `503`).

| Método | Rota | Função |
| --- | --- | --- |
| `GET` | `/api/status` | Informa se a TV está conectada. |
| `POST` | `/api/navigation/{button}` | Envia `up`, `down`, `left`, `right`, `ok`, `back` ou `home`. |
| `POST` | `/api/volume/{action}` | Ajusta o volume com `up` ou `down`. |
| `POST` | `/api/keyboard/text` | Envia texto; corpo: `{"text":"Olá"}`. |
| `GET` | `/api/apps` | Lista os aplicativos disponíveis na TV. |
| `GET` | `/api/apps/{app_id}/icon` | Obtém o ícone de um aplicativo através do backend. |
| `POST` | `/api/apps/{app_id}/launch` | Abre o aplicativo indicado. |
| `POST` | `/api/pointer/move` | Move o ponteiro; corpo: `{"dx":10,"dy":-5}`. |
| `POST` | `/api/pointer/click` | Clica com o ponteiro. |

Também estão disponíveis a documentação interativa do FastAPI em `http://localhost:8000/docs` e o esquema OpenAPI em `http://localhost:8000/openapi.json`.

## Estrutura do projeto

```text
Web Controller/
├── backend/
│   ├── main.py                 # Aplicação FastAPI, rotas HTTP e inicialização
│   ├── config.py               # Carrega TV_IP do arquivo .env
│   ├── requirements.txt        # Dependências principais do backend
│   └── tv/
│       ├── connection.py       # Conexão, emparelhamento e credencial da TV
│       └── navigation.py       # Mapeamento dos comandos direcionais
├── frontend/
│   ├── index.html              # Estrutura da interface
│   ├── css/style.css           # Estilos responsivos
│   └── js/
│       ├── ui.js               # Atualização visual e componentes
│       └── controller.js       # Eventos e chamadas à API
├── generate_qr.py             # Gera um QR code para um endereço definido no script
└── QrCode-da-tv-de-casa.png    # QR code existente no repositório
```

## QR code (opcional)

O script `generate_qr.py` cria uma imagem QR a partir do endereço escrito na variável `url` no próprio script. Antes de executá-lo, atualize esse endereço para o IP do computador que hospeda o servidor. O script precisa do pacote `qrcode`, que não está listado nas dependências atuais:

```bash
pip install qrcode[pil]
python generate_qr.py
```

O QR code só facilita abrir a página no celular; ele não instala nem inicia o servidor.

## Solução de problemas

- **A aplicação não inicia e informa que `TV_IP` não foi configurado:** confira se `backend/.env` existe e contém `TV_IP` com o IP correto.
- **O pedido de controle aparece na TV:** confirme o emparelhamento na tela da TV. A chave fica salva em `backend/.tv_credentials.json`.
- **O status fica desconectado ou os comandos falham:** confirme que TV e computador estão ligados, na mesma rede, e que o IP configurado ainda é válido.
- **A página abre no computador, mas não no celular:** use o IP local do computador em vez de `localhost`, confira se ambos estão na mesma rede e se o firewall permite conexões na porta `8000`.
- **A lista de apps funciona, mas os ícones não:** confirme a instalação de `aiohttp`; alguns aplicativos também podem não fornecer ícone.

## Segurança e uso na rede

O filtro de rede do backend bloqueia clientes com endereços que não sejam privados ou de loopback. Ele ajuda a restringir o acesso à rede local, mas não fornece autenticação de usuário nem criptografia HTTPS. Execute o servidor apenas em uma rede confiável e não encaminhe a porta `8000` diretamente para a internet.

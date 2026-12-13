# Controle Web para TV LG

Um controle remoto para TVs LG com webOS, acessível pelo navegador de qualquer dispositivo conectado à mesma rede local.

O projeto permite navegar pelos menus da TV, controlar o volume, digitar textos, abrir aplicativos e movimentar o ponteiro. O servidor roda localmente no computador e disponibiliza a interface para os outros dispositivos da rede.

## Funcionamento

A aplicação utiliza FastAPI no backend e HTML, CSS e JavaScript no frontend.

O backend serve os arquivos da interface e disponibiliza uma API HTTP para receber os comandos. Quando recebe uma requisição, utiliza a biblioteca `aiowebostv` para enviar a ação correspondente à televisão.

A conexão é estabelecida quando o servidor inicia. Na primeira vez, a TV solicita autorização para emparelhar o dispositivo. Depois de autorizado, a chave de cliente fica armazenada em `backend/.tv_credentials.json` e pode ser reutilizada nas próximas execuções.

O acesso é limitado a endereços IP privados e de loopback. Dessa forma, outros dispositivos conectados à mesma rede podem acessar o controle pelo navegador.

## Requisitos

- Python 3.10 ou superior.
- TV LG com webOS e controle por rede habilitado.
- Computador conectado à mesma rede da TV.

## Instalação

Clone o repositório e abra um terminal na pasta `Web Controller`.

Crie e ative um ambiente virtual:

```bash
python -m venv .venv
```

No Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

```bash
source .venv/bin/activate # caso vc usa linux ou mac
```

Instale as dependências:

```bash
pip install -r backend/requirements.txt aiohttp
```

O `aiohttp` é utilizado para obter os ícones dos aplicativos da TV, mas ainda não está listado no arquivo `requirements.txt`.

Crie `backend/.env` e informe o endereço IP da televisão:

```dotenv
TV_IP=192.168.1.50
```

Altere o endereço de acordo com sua rede.

Com a configuração pronta, inicie o servidor na raiz do projeto:

```bash
python -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
```

Na primeira execução, aceite o pedido de emparelhamento na TV.

A interface estará disponível em:

- `http://localhost:8000` no próprio computador.
- `http://IP_DO_COMPUTADOR:8000` nos outros dispositivos da rede.

Para encerrar o servidor, pressione `Ctrl+C` no terminal.

## O que a aplicação faz

Atualmente, é possível:

- Navegar pelos menus usando os botões direcionais, OK, voltar e Home.
- Aumentar e diminuir o volume, inclusive mantendo os botões pressionados.
- Enviar textos de até 500 caracteres para o campo selecionado na TV.
- Consultar os aplicativos instalados, visualizar seus ícones quando disponíveis e iniciá-los.
- Movimentar o ponteiro da TV usando a tela do celular como touchpad.
- Consultar o estado da conexão, atualizado a cada cinco segundos enquanto a página está visível.

## API

O frontend se comunica com o backend através dos seguintes endpoints:

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/status` | Estado da conexão. |
| POST | `/api/navigation/{button}` | Navegação pelos menus. |
| POST | `/api/volume/{action}` | Controle de volume. |
| POST | `/api/keyboard/text` | Envio de texto. |
| GET | `/api/apps` | Lista de aplicativos. |
| GET | `/api/apps/{app_id}/icon` | Ícone de um aplicativo. |
| POST | `/api/apps/{app_id}/launch` | Inicialização de aplicativo. |
| POST | `/api/pointer/move` | Movimento do ponteiro. |
| POST | `/api/pointer/click` | Clique do ponteiro. |

Os comandos de navegação aceitos são `up`, `down`, `left`, `right`, `ok`, `back` e `home`. Para o volume, são utilizados `up` e `down`.

Os endpoints de envio de texto e movimento do ponteiro recebem JSON:

```json
{"text": "Olá"}
```

```json
{"dx": 10, "dy": -5}
```

A documentação interativa do FastAPI pode ser acessada em `http://localhost:8000/docs`.

## Arquivos

```text
Web Controller/
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── requirements.txt
│   └── tv/
│       ├── connection.py
│       └── navigation.py
├── frontend/
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── ui.js
│       └── controller.js
├── generate_qr.py
└── QrCode-da-tv-de-casa.png
```

O backend concentra a API, as configurações e a conexão com a TV. O frontend contém a interface e o código responsável pelas interações. O script `generate_qr.py` gera um QR code para facilitar o acesso pelo celular.

## QR code

Para gerar um novo QR code, altere a variável `url` em `generate_qr.py` com o endereço local do computador.

Instale a dependência:

```bash
pip install "qrcode[pil]"
```

Depois execute:

```bash
python generate_qr.py
```

O QR code apenas facilita o acesso à página. O servidor precisa estar em execução para que o endereço funcione.

## Problemas comuns

- **TV não conecta:** confira o IP configurado no `.env`, a conexão de rede e se a TV está acessível.
- **Pedido de emparelhamento:** aceite a solicitação exibida na televisão.
- **Celular não abre a página:** utilize o IP local do computador, não `localhost`. Verifique também o firewall.
- **Ícones não aparecem:** confira se o `aiohttp` está instalado. Nem todos os aplicativos disponibilizam ícones.

## Segurança

O backend restringe o acesso a endereços IP privados e de loopback, mas não possui autenticação de usuários nem HTTPS.

Por isso, o ideal é utilizar a aplicação somente em uma rede local confiável. Não exponha a porta `8000` diretamente à internet.

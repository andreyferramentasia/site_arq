# Castro Arquitetos — site com galeria 3D

Site estático (HTML + CSS + JS em módulos ES). Three.js vem por CDN; não há build.
Publicação: GitHub Pages (subir tudo menos a pasta `molde/`).

Teste local: `python -m http.server 8000` → http://localhost:8000
Forçar qualidade: `?q=low`, `?q=medium` ou `?q=high`.

## Onde mexer

| Quero mudar…                         | Arquivo                       |
|--------------------------------------|-------------------------------|
| Textos, projetos, contatos            | `js/data.js`                  |
| Imagens dos projetos                  | `assets/` (mesmos nomes)      |
| Visual da interface                   | `css/style.css`               |
| Tamanho do salão, colunas, claraboias | `js/world/layout.js`          |
| Arquitetura (piso, mezanino, parede)  | `js/world/architecture.js`    |
| Maquetes dos pedestais                | `js/world/models.js`          |
| Fundo externo (foto 360° desfocada, Poly Haven CC0 `pretoria_gardens`) | `assets/sky-garden.webp` + céu em `js/world/architecture.js` |
| Trepadeiras pendentes                | `js/world/architecture.js` + `realplants.js` |
| Plantas (modelos 3D em `assets/models`) | `js/world/realplants.js` + posições em `architecture.js` / `models.js` |
| Materiais / shader da folhagem        | `js/engine/materials.js`      |
| Texturas procedurais                  | `js/engine/texgen.js`         |
| Níveis de qualidade                   | `js/engine/quality.js`        |
| Câmera, tour 01/02/03, caminhada      | `js/controls.js`              |
| Hotspots e minimapa                   | `js/overlay.js`               |
| Menu, card, carrossel, painéis        | `js/ui.js`                    |
| Montagem geral e loop                 | `js/main.js`                  |

## Estratégia de otimização

- **Geometria fundida por material**: toda a arquitetura estática vira poucas malhas (poucas chamadas de desenho).
- **Plantas instanciadas**: cada variação de cada modelo é desenhada numa única chamada, não importa quantas cópias.
- **Sombra calculada uma vez** (cena estática); só é refeita ao trocar a luz.
- **Luz rebatida (GI aproximada)** capturada uma vez a partir da própria cena.
- **Texturas geradas num Web Worker**, sem download e sem travar a página.
- **3 níveis de qualidade** (alta/média/baixa): na 1ª visita escolhido pelo hardware; o visitante troca no botão de qualidade (fica salvo no navegador). A qualidade não muda sozinha durante a visita.
- Pausa a renderização quando a aba fica oculta; shaders pré-compilados antes de mostrar.
- `modulepreload` de todos os módulos (download em paralelo) e imagens em WebP com carregamento sob demanda.

## Plantas

Todas as plantas são modelos 3D do [Poly Haven](https://polyhaven.com) (CC0) e do [Fab](https://www.fab.com) (gratuitos, Fab Standard License),
hospedados no próprio site em `assets/models/` (texturas 1k, ~13 MB no total). Não há vegetação procedural.

| Pasta                        | Modelo                  | Onde aparece |
|------------------------------|-------------------------|--------------|
| `assets/models/pachira/`     | pachira_aquatica_01     | árvores dos canteiros, ilhas do lago e vasos do mezanino |
| `assets/models/calathea/`    | calathea_orbifolia_01   | borda do lago, canteiros, jardineira do mezanino, miniaturas das maquetes |
| `assets/models/anturio/`     | anthurium_botany_01     | borda do lago, canteiros, jardineira do mezanino |
| `assets/models/samambaia/`   | fern_02                 | canteiros, borda do lago, sacadas das maquetes |
| `assets/models/arbusto/`     | shrub_03                | jardineira do mezanino |
| `assets/models/palmeira/`    | Alexandra Palm (Fab / Megascans, 4 variações × 3 LODs) | canteiros "palm" e vasos do mezanino; o LOD segue a qualidade escolhida |
| `assets/models/pinheiro/`    | Pine Tree 218poly (Fab / KJ3D) | árvores das maquetes |
| `assets/models/cafe-bistro/` | Bistrot table and chair (Fab / Romain Ferre, CC-BY) | cafeteria ao lado dos bancos (`js/world/furniture.js`) |
| `assets/models/trepadeira/`  | Broom Creeper (Fab / Megascans, 8 variações; a VarC, só galho seco, é ignorada) | pendentes das clarabóias e da borda do mezanino |

Carregam **depois** que a página aparece, em **qualquer aparelho**. No nível `low` (celular / sem placa de vídeo)
são usadas só as variações mais leves de cada modelo. Origem e licença de cada modelo: `assets/models/LICENCA.txt`. Para adicionar outro modelo: pasta nova em `assets/models/`
e uma linha em `LIB` (`js/world/realplants.js`).

## Maquetes "de render" e iluminação dos projetos

- `js/world/models.js` — as 6 maquetes (lajes, vidro por pavimento, guarda-corpos, brises, pilotis).
- `js/engine/pbr.js` — materiais PBR com texturas CC0 do Poly Haven (cor + normal + AO/rugosidade, 1k):
  `white_plaster_02` (reboco), `fine_grained_wood` (madeira), `concrete_wall_008` (concreto). ~3,8 MB,
  baixados **depois** que a página aparece; no nível baixo só a cor (~1,4 MB). Para hospedar no próprio site,
  troque `API`/URLs em `pbr.js` por arquivos em `assets/textures/`.
- `js/engine/textures.js → facadeTex()` — vidro de fachada procedural (caixilhos, reflexo, ambientes acesos).
- `js/world/showlights.js` — um spot por projeto (cor/temperatura em `LOOK`), luminária pendurada, cone de luz.
  Alto: com sombra estática · médio: sem sombra · baixo: só cone/luminária.

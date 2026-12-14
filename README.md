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
| Plantas procedurais (palmeiras, jiboias)  | `js/world/vegetation.js` |
| Fundo externo (foto 360° desfocada, Poly Haven CC0 `pretoria_gardens`) | `assets/sky-garden.webp` + céu em `js/world/architecture.js` |
| Plantas fotorrealistas (Poly Haven)   | `js/world/realplants.js`      |
| Materiais / shader da folhagem        | `js/engine/materials.js`      |
| Texturas procedurais                  | `js/engine/texgen.js`         |
| Níveis de qualidade                   | `js/engine/quality.js`        |
| Câmera, tour 01/02/03, caminhada      | `js/controls.js`              |
| Hotspots e minimapa                   | `js/overlay.js`               |
| Menu, card, carrossel, painéis        | `js/ui.js`                    |
| Montagem geral e loop                 | `js/main.js`                  |

## Estratégia de otimização

- **Geometria fundida por material**: toda a arquitetura estática vira poucas malhas (poucas chamadas de desenho).
- **Vegetação instanciada** em blocos espaciais de 14 m: o que está fora da tela não é desenhado, e os blocos distantes mostram menos folhas (LOD).
- **Sombra calculada uma vez** (cena estática); só é refeita ao trocar a luz.
- **Luz rebatida (GI aproximada)** capturada uma vez a partir da própria cena.
- **Texturas geradas num Web Worker**, sem download e sem travar a página.
- **3 níveis de qualidade** pelo hardware + **resolução adaptativa** pelo FPS; se ficar lento, desliga o reflexo e o pós-processamento em etapas.
- Pausa a renderização quando a aba fica oculta; shaders pré-compilados antes de mostrar.
- `modulepreload` de todos os módulos (download em paralelo) e imagens em WebP com carregamento sob demanda.

## Plantas fotorrealistas

Modelos escaneados do [Poly Haven](https://polyhaven.com) (licença CC0, uso livre inclusive comercial):
pachira_aquatica_01, calathea_orbifolia_01, anthurium_botany_01, fern_02, shrub_03 (texturas 1k, ~12,5 MB no total).
Carregam **depois** que a página aparece; no nível `low` (celular) não carregam. `?plants=0` desliga.
Hoje vêm do CDN do Poly Haven. Para hospedar junto com o site, baixe os arquivos para
`assets/models/<id>/` (mantendo `<id>_1k.gltf`, o `.bin` e a pasta `textures/`) e troque `PLANT_BASE` em `js/world/realplants.js` para `'assets/models/'`.

## Maquetes "de render" e iluminação dos projetos

- `js/world/models.js` — as 6 maquetes (lajes, vidro por pavimento, guarda-corpos, brises, pilotis).
- `js/engine/pbr.js` — materiais PBR com texturas CC0 do Poly Haven (cor + normal + AO/rugosidade, 1k):
  `white_plaster_02` (reboco), `fine_grained_wood` (madeira), `concrete_wall_008` (concreto). ~3,8 MB,
  baixados **depois** que a página aparece; no nível baixo só a cor (~1,4 MB). Para hospedar no próprio site,
  troque `API`/URLs em `pbr.js` por arquivos em `assets/textures/`.
- `js/engine/textures.js → facadeTex()` — vidro de fachada procedural (caixilhos, reflexo, ambientes acesos).
- `js/world/showlights.js` — um spot por projeto (cor/temperatura em `LOOK`), luminária pendurada, cone de luz.
  Alto: com sombra estática · médio: sem sombra · baixo: só cone/luminária.

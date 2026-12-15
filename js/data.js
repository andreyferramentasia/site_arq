// =====================================================================
// CONTEÚDO DO SITE — edite aqui textos, projetos e contatos.
// x/z = posição do pedestal no salão (metros), r = raio do pedestal,
// model = tipo de maquete (ver js/world/models.js), view = ângulo da câmera.
// =====================================================================

export const PROJECTS = [
  // ordem = prioridade (carrossel, mapa e posição no salão: o 1º fica no lugar de destaque, de frente para a entrada)
  { id: 'verde', name: 'Torre Verde', cat: 'Uso misto', loc: 'Santa Catarina',
    img: 'assets/torre-verde.webp', thumb: 'assets/torre-verde-thumb.webp',
    desc: 'Lâminas brancas em forma de vela abraçam terraços jardins em todos os andares, sobre uma base em diagrid.',
    specs: [['Tipologia', 'Uso misto vertical'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 7, z: 9, r: 3.6, model: 'sail', view: -.9 },
  { id: 'leblu', name: 'Le Blu', cat: 'Residencial', loc: 'Santa Catarina',
    img: 'assets/le-blu.webp', thumb: 'assets/le-blu-thumb.webp',
    desc: 'Varandas curvas e contínuas, faixa verde na fachada e uma base de pórticos brancos com painéis em muxarabi.',
    specs: [['Tipologia', 'Residencial vertical'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -8, z: 11, r: 3, model: 'blu', view: 0 },
  { id: 'era', name: 'Torre ERA', cat: 'Residencial', loc: 'Itapema, SC',
    img: 'assets/torre-era-card.webp', thumb: 'assets/torre-era.webp',
    desc: 'Arquitetura que traduz leveza, movimento e integração com a paisagem.',
    specs: [['Tipologia', 'Residencial vertical'], ['Área', '—'], ['Ano', '—'], ['Status', 'Em desenvolvimento']],
    x: -6, z: 2, r: 3.2, model: 'era', view: 1.2 },
  { id: 'pier', name: 'Pavilhão do Píer', cat: 'Cultural', loc: 'Santa Catarina',
    img: 'assets/pier.webp', thumb: 'assets/pier-thumb.webp',
    desc: 'Uma cobertura em balanço sobre a água, com forro de madeira que se acende ao entardecer.',
    specs: [['Tipologia', 'Pavilhão à beira-mar'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 8, z: -7, r: 2.9, model: 'pier', view: -.5, pavilion: true },
  { id: 'condo', name: 'Condomínio', cat: 'Residencial', loc: 'Santa Catarina',
    img: 'assets/condominio.webp', thumb: 'assets/condominio.webp',
    desc: 'Torres implantadas entre jardins, com áreas comuns integradas à natureza.',
    specs: [['Tipologia', 'Condomínio residencial'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -10, z: -11, r: 2.8, model: 'condo', view: .6, pavilion: true },
  { id: 'hotel', name: 'Hotel', cat: 'Hospitalidade', loc: 'Santa Catarina',
    img: 'assets/hotel.webp', thumb: 'assets/hotel.webp',
    desc: 'Curvas suaves e terraços verdes para uma hospedagem em contato com a paisagem.',
    specs: [['Tipologia', 'Hotelaria'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -5, z: -24, r: 2.8, model: 'hotel', view: .3 },
];

// Pontos extras clicáveis na cena. action: 'panel:<nome>' ou 'fly'
export const EXTRA_HOTSPOTS = [
  { name: 'Estúdio', sub: 'Sobre nós', pos: [20.3, 4.2, 0], action: 'panel:estudio' },
];

export const PANELS = {
  estudio: `<div class="eyebrow">Estúdio</div><h2>Arquitetura feita de luz, paisagem e pessoas.</h2>
    <p>A Castro Arquitetos desenvolve projetos autorais que equilibram técnica, sensibilidade e inovação. Acreditamos em espaços que conversam com o entorno, valorizam a natureza e criam experiências duradouras para quem os habita.</p>
    <p>Do conceito à obra, acompanhamos cada etapa com um processo colaborativo, apoiado em tecnologia, visualização 3D e pesquisa de materiais.</p>`,
  pesquisa: `<div class="eyebrow">Pesquisa</div><h2>Inovação aplicada ao projeto.</h2>
    <p>Investigamos novas formas de habitar: biofilia, conforto ambiental, eficiência energética e estruturas orgânicas. Os resultados alimentam diretamente nossos projetos.</p>`,
  contato: `<div class="eyebrow">Contato</div><h2>Vamos conversar sobre o seu projeto.</h2>
    <p>E-mail: <a href="mailto:contato@seudominio.com.br"><u>contato@seudominio.com.br</u></a><br>Telefone: (00) 00000-0000</p>
    <form class="contact" data-contact>
      <input name="nome" placeholder="Nome" required><input name="email" type="email" placeholder="E-mail" required>
      <textarea name="msg" rows="4" placeholder="Mensagem" required></textarea>
      <button class="btn-white" style="justify-self:start;margin-top:4px">Enviar</button></form>`,
};
export const CONTACT_EMAIL = 'contato@seudominio.com.br';

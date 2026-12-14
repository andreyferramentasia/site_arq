// =====================================================================
// CONTEÚDO DO SITE — edite aqui textos, projetos e contatos.
// x/z = posição do pedestal no salão (metros), r = raio do pedestal,
// model = tipo de maquete (ver js/world/models.js), view = ângulo da câmera.
// =====================================================================

export const PROJECTS = [
  { id: 'era', name: 'Torre ERA', cat: 'Residencial', loc: 'Itapema, SC',
    img: 'assets/torre-era-card.webp', thumb: 'assets/torre-era.webp',
    desc: 'Arquitetura que traduz leveza, movimento e integração com a paisagem.',
    specs: [['Tipologia', 'Residencial vertical'], ['Área', '—'], ['Ano', '—'], ['Status', 'Em desenvolvimento']],
    x: 7, z: 6, r: 3.6, model: 'era', view: 0 },
  { id: 'fludita', name: 'Fludita House', cat: 'Residência', loc: 'Santa Catarina',
    img: 'assets/fludita-house.webp', thumb: 'assets/fludita-house.webp',
    desc: 'Volumes em balanço que se abrem para o jardim e a luz natural.',
    specs: [['Tipologia', 'Residencial unifamiliar'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 14, z: -14, r: 2.7, model: 'house', view: 0 },
  { id: 'sesi', name: 'Escola SESI', cat: 'Educacional', loc: 'Santa Catarina',
    img: 'assets/escola-sesi.webp', thumb: 'assets/escola-sesi.webp',
    desc: 'Pátios sombreados e espaços de convivência que estimulam o aprendizado.',
    specs: [['Tipologia', 'Educacional'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 3, z: -10, r: 2.9, model: 'school', view: 0, pavilion: true },
  { id: 'condo', name: 'Condomínio', cat: 'Residencial', loc: 'Santa Catarina',
    img: 'assets/condominio.webp', thumb: 'assets/condominio.webp',
    desc: 'Torres implantadas entre jardins, com áreas comuns integradas à natureza.',
    specs: [['Tipologia', 'Condomínio residencial'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -11, z: -18, r: 2.8, model: 'condo', view: 0, pavilion: true },
  { id: 'hotel', name: 'Hotel', cat: 'Hospitalidade', loc: 'Santa Catarina',
    img: 'assets/hotel.webp', thumb: 'assets/hotel.webp',
    desc: 'Curvas suaves e terraços verdes para uma hospedagem em contato com a paisagem.',
    specs: [['Tipologia', 'Hotelaria'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -6, z: 2, r: 2.8, model: 'hotel', view: 0 },
  { id: 'shop', name: 'Shopping Center', cat: 'Comercial', loc: 'Santa Catarina',
    img: 'assets/shopping.webp', thumb: 'assets/shopping.webp',
    desc: 'Uma praça coberta por estruturas orgânicas, luz zenital e vegetação.',
    specs: [['Tipologia', 'Comercial'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 0, z: -24, r: 3.2, model: 'mall', view: .5 },
  // novos (nomes provisórios: troque à vontade — só "Le Blu" veio da imagem)
  { id: 'verde', name: 'Torre Verde', cat: 'Uso misto', loc: 'Santa Catarina',
    img: 'assets/torre-verde.webp', thumb: 'assets/torre-verde-thumb.webp',
    desc: 'Lâminas brancas em forma de vela abraçam terraços jardins em todos os andares, sobre uma base em diagrid.',
    specs: [['Tipologia', 'Uso misto vertical'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 11.5, z: -21.5, r: 3, model: 'sail', view: 0 },
  { id: 'parque', name: 'Parque Estrela', cat: 'Esporte e lazer', loc: 'Santa Catarina',
    img: 'assets/parque.webp', thumb: 'assets/parque-thumb.webp',
    desc: 'Coberturas orgânicas em estrela, contornadas por luz, abrigam quadras, bosque e canteiros em pátios abertos.',
    specs: [['Tipologia', 'Parque / centro esportivo'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: 8, z: -31, r: 3.3, model: 'park', view: 0 },
  { id: 'pier', name: 'Pavilhão do Píer', cat: 'Cultural', loc: 'Santa Catarina',
    img: 'assets/pier.webp', thumb: 'assets/pier-thumb.webp',
    desc: 'Uma cobertura em balanço sobre a água, com forro de madeira que se acende ao entardecer.',
    specs: [['Tipologia', 'Pavilhão à beira-mar'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -29, z: -14, r: 3, model: 'pier', view: 0 },
  { id: 'leblu', name: 'Le Blu', cat: 'Residencial', loc: 'Santa Catarina',
    img: 'assets/le-blu.webp', thumb: 'assets/le-blu-thumb.webp',
    desc: 'Varandas curvas e contínuas, faixa verde na fachada e uma base de pórticos brancos com painéis em muxarabi.',
    specs: [['Tipologia', 'Residencial vertical'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -8, z: 11, r: 3, model: 'blu', view: 0 },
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

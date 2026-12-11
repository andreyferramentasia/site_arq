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
    x: 3, z: -10, r: 2.9, model: 'school', view: 0 },
  { id: 'condo', name: 'Condomínio', cat: 'Residencial', loc: 'Santa Catarina',
    img: 'assets/condominio.webp', thumb: 'assets/condominio.webp',
    desc: 'Torres implantadas entre jardins, com áreas comuns integradas à natureza.',
    specs: [['Tipologia', 'Condomínio residencial'], ['Área', '—'], ['Ano', '—'], ['Status', '—']],
    x: -11, z: -18, r: 2.8, model: 'condo', view: 0 },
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
];

// Pontos extras clicáveis na cena. action: 'panel:<nome>' ou 'fly'
export const EXTRA_HOTSPOTS = [
  { name: 'Estúdio', sub: 'Sobre nós', pos: [20.3, 5.4, 0], action: 'panel:estudio' },
  { name: 'Jardim Central', sub: 'Permanência', pos: [-3, 4.2, -15], action: 'fly', to: [-3, 1.7, -7.5], look: [-3, 2.4, -15] },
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

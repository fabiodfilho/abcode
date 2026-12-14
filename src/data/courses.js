/**
 * Catálogo centralizado de cursos da ABCode (fonte única de verdade).
 * Inclui classes Tailwind literais para que o compilador do Tailwind v4
 * faça o scan estático sem necessidade de safelist.
 */
export const COURSES = Object.freeze({
  python: Object.freeze({
    slug: 'python',
    heading: 'PYTHON',
    titulo: 'Python Developer',
    formationLabel: 'Python Developer',
    salaryAlt: 'Tabela de salário desenvolvedor Python',
    heroGradientClass: 'bg-[radial-gradient(circle_at_50%_50%,#8929D4_12%,#0A07B5_88%)]',
    numberColorClass: 'text-course-python',
    symbolColorClass: 'text-course-python',
    showActions: true,
    interactiveModules: true,
    descricao: [
      'Aprenda uma linguagem versátil e poderosa, perfeita para iniciantes e profissionais.',
      'Desde scripts simples até projetos complexos, descubra como Python',
      'pode transformar suas ideias em realidade.',
    ],
    dados: Object.freeze({
      horasConteudo: '76',
      projetos: '11',
      desafios: '35',
    }),
    modulos: Object.freeze([
      { titulo: 'Fundamentos da Plataforma Python', atividades: 6 },
      { titulo: 'Escopos e Estruturas de Controles em Python', atividades: 6 },
      { titulo: 'Programação Orientada a Objetos em Python', atividades: 5 },
      { titulo: 'Estrutura de Dados e API de Streams em Python', atividades: 8 },
      { titulo: 'Gerenciamento de dependências em projetos Python', atividades: 3 },
      { titulo: 'Qualidade de Código e Boas Práticas com Python', atividades: 8 },
      { titulo: 'Conhecendo o Django Framework', atividades: 8 },
    ]),
  }),

  java: Object.freeze({
    slug: 'java',
    heading: 'JAVA',
    titulo: 'Java Developer',
    formationLabel: 'Java Developer',
    salaryAlt: 'Tabela de salário desenvolvedor Java',
    heroGradientClass: 'bg-[radial-gradient(circle_at_50%_50%,#e97331_22%,#f00_76%)]',
    numberColorClass: 'text-course-java',
    symbolColorClass: 'text-course-java',
    showActions: false,
    interactiveModules: true,
    descricao: [
      'Domine a linguagem mais popular do mundo, utilizada desde para desenvolvimento',
      'de aplicativos móveis até a criação de sistemas empresariais de grande escala com',
      'uma linguagem robusta, portátil e versátil.',
    ],
    dados: Object.freeze({
      horasConteudo: '76',
      projetos: '07',
      desafios: '02',
    }),
    modulos: Object.freeze([
      { titulo: 'Fundamentos da Plataforma Java', atividades: 6 },
      { titulo: 'Escopos e Estruturas de Controles em Java', atividades: 6 },
      { titulo: 'Programação Orientada a Objetos em Java', atividades: 5 },
      { titulo: 'Estrutura de Dados e API de Streams em Java', atividades: 8 },
      { titulo: 'Gerenciamento de dependências em projetos Java', atividades: 3 },
      { titulo: 'Qualidade de Código e Boas Práticas com Java', atividades: 8 },
      { titulo: 'Conhecendo o Spring Framework', atividades: 8 },
    ]),
  }),

  htmlecss: Object.freeze({
    slug: 'htmlecss',
    heading: 'HTML E CSS',
    titulo: 'Formação em HTML e CSS',
    formationLabel: 'em HTML e CSS',
    salaryAlt: 'Tabela de salário desenvolvedor HTML e CSS',
    heroGradientClass: 'bg-[radial-gradient(circle_at_50%_50%,#FF9D66_22%,#F25E0B_76%)]',
    numberColorClass: 'text-course-java',
    symbolColorClass: 'text-course-html',
    showActions: false,
    interactiveModules: true,
    descricao: [
      'Descubra o poder do design web com HTML e CSS. Aprenda a linguagem essencial da web e',
      'como estilizar elementos para criar layouts. Desenvolva habilidades para construir',
      'desde páginas simples até interfaces web complexas.',
    ],
    dados: Object.freeze({
      horasConteudo: '76',
      projetos: '07',
      desafios: '02',
    }),
    modulos: Object.freeze([
      { titulo: 'Estrutura Básica HTML', atividades: 6 },
      { titulo: 'Tags HTML Comuns', atividades: 6 },
      { titulo: 'Estilização com CSS', atividades: 5 },
      { titulo: 'Layouts e Posicionamento', atividades: 8 },
      { titulo: 'Responsividade e Media Queries', atividades: 3 },
      { titulo: 'Prática e Projetos', atividades: 8 },
      { titulo: 'Desafio HTML e CSS', atividades: 8 },
    ]),
  }),

  javascript: Object.freeze({
    slug: 'javascript',
    heading: 'JAVASCRIPT',
    titulo: 'JavaScript Developer',
    formationLabel: 'JavaScript Developer',
    salaryAlt: 'Tabela de salário desenvolvedor JavaScript',
    heroGradientClass: 'bg-[radial-gradient(circle_at_50%_50%,#FFF500_12%,#F2A40B_88%)]',
    numberColorClass: 'text-course-javascript',
    symbolColorClass: 'text-course-javascript',
    showActions: false,
    interactiveModules: true,
    descricao: [
      'Desvende os segredos da programação interativa com JavaScript. Explore a linguagem',
      'dinâmica mais popular da web e aprenda a dar vida aos seus projetos web. Domine os',
      'fundamentos do JavaScript, desde manipulação de elementos HTML até interações',
      'avançadas do usuário.',
    ],
    dados: Object.freeze({
      horasConteudo: '76',
      projetos: '07',
      desafios: '02',
    }),
    modulos: Object.freeze([
      { titulo: 'Fundamentos da Linguagem JavaScript', atividades: 6 },
      { titulo: 'Escopos, Funções e Estruturas de Controle', atividades: 6 },
      { titulo: 'Manipulação do DOM e Eventos', atividades: 5 },
      { titulo: 'Programação Assíncrona, Promises e Fetch API', atividades: 8 },
      { titulo: 'Módulos ES e Gerenciamento de Dependências', atividades: 3 },
      { titulo: 'Qualidade de Código e Boas Práticas em JavaScript', atividades: 8 },
      { titulo: 'Construindo Aplicações Web Modernas', atividades: 8 },
    ]),
  }),

  sql: Object.freeze({
    slug: 'sql',
    heading: 'SQL',
    titulo: 'Formação em Banco de Dados SQL',
    formationLabel: 'em Banco de dados',
    salaryAlt: 'Tabela de salário especialista em Banco de Dados SQL',
    heroGradientClass: 'bg-[radial-gradient(circle_at_50%_50%,#0BF0FF_12%,#2978D4_88%)]',
    numberColorClass: 'text-course-sql',
    symbolColorClass: 'text-course-sql',
    showActions: false,
    interactiveModules: true,
    descricao: [
      'Explore o mundo dos bancos de dados com SQL. Aprenda a manipular dados',
      'de forma eficiente e a extrair informações valiosas. Domine consultas SQL e',
      'otimize o desempenho do seu banco de dados.',
    ],
    dados: Object.freeze({
      horasConteudo: '76',
      projetos: '07',
      desafios: '02',
    }),
    modulos: Object.freeze([
      { titulo: 'Fundamentos de Bancos de Dados Relacionais', atividades: 6 },
      { titulo: 'Modelagem de Dados e Normalização', atividades: 6 },
      { titulo: 'Consultas Básicas e Filtragem com SELECT', atividades: 5 },
      { titulo: 'Junções (JOINs), Subconsultas e Agregações', atividades: 8 },
      { titulo: 'Manipulação de Dados (INSERT, UPDATE e DELETE)', atividades: 3 },
      { titulo: 'Índices, Views e Otimização de Consultas', atividades: 8 },
      { titulo: 'Transações, Segurança e Boas Práticas em SQL', atividades: 8 },
    ]),
  }),

  ruby: Object.freeze({
    slug: 'ruby',
    heading: 'RUBY',
    titulo: 'Ruby Developer',
    formationLabel: 'Ruby Developer',
    salaryAlt: 'Tabela de salário desenvolvedor Ruby',
    heroGradientClass: 'bg-[radial-gradient(circle_at_50%_50%,#FB3F3F_12%,#FF0000_88%)]',
    numberColorClass: 'text-course-ruby',
    symbolColorClass: 'text-course-ruby',
    showActions: false,
    interactiveModules: true,
    descricao: [
      'Explore o mundo da programação com Ruby. Aprenda uma linguagem poderosa e elegante,',
      'ideal para desenvolvimento web e mais. Desenvolva habilidades para criar soluções',
      'eficientes e expressivas para diversos desafios.',
    ],
    dados: Object.freeze({
      horasConteudo: '76',
      projetos: '07',
      desafios: '02',
    }),
    modulos: Object.freeze([
      { titulo: 'Fundamentos da Linguagem Ruby', atividades: 6 },
      { titulo: 'Estruturas de Controle, Blocos e Iteradores', atividades: 6 },
      { titulo: 'Programação Orientada a Objetos em Ruby', atividades: 5 },
      { titulo: 'Coleções, Enumerables e Manipulação de Dados', atividades: 8 },
      { titulo: 'Gerenciamento de Gems com Bundler', atividades: 3 },
      { titulo: 'Testes Automatizados e Boas Práticas em Ruby', atividades: 8 },
      { titulo: 'Conhecendo o Ruby on Rails', atividades: 8 },
    ]),
  }),
});

export function getCourse(slug) {
  if (typeof slug !== 'string') {
    return null;
  }
  return COURSES[slug.trim().toLowerCase()] ?? null;
}

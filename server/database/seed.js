import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { config } from '../config/env.js';
import { createDatabase } from './connection.js';
import { importPythonTrack } from './import-python-track.js';

const INITIAL_COURSES = [
  {
    slug: 'java',
    title: 'Java',
    description:
      'Domine a linguagem orientada a objetos mais utilizada em sistemas empresariais, APIs robustas e aplicações multiplataforma com Spring.',
    level: 'Intermediário',
    theme_color: 'mesh-java',
    audio_url: '/audio/java.mp3',
    lessons: [
      {
        title: 'Introdução ao Java e Primeiro Programa',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=EpXYPB1rv4w',
        content:
          'Nesta aula você conhece a arquitetura da JVM, como o código Java é compilado para bytecode e escreve seu primeiro programa utilizando a classe principal e o método main.',
        code_example: `public class OlaABCode {
    public static void main(String[] args) {
        String aluno = "Estudante ABCode";
        System.out.println("Bem-vindo ao Java, " + aluno + "!");
    }
}`,
        transcript:
          'Olá! Bem-vindo à primeira aula da trilha Java na ABCode. O Java é uma linguagem fortemente tipada e compilada para bytecode, executada pela Java Virtual Machine (JVM), o que permite rodar o mesmo código em diferentes sistemas operacionais. Todo programa Java começa dentro de uma classe com o método público estático main. No exemplo de código acima, declaramos uma variável String chamada aluno e exibimos uma saudação no console com System.out.println.',
        audio_url: '/audio/java.mp3',
        resources: [
          { title: 'Documentação Oficial Java (Oracle)', url: 'https://docs.oracle.com/en/java/', type: 'docs' },
          { title: 'Guia Dev.java para Iniciantes', url: 'https://dev.java/learn/', type: 'article' },
        ],
      },
      {
        title: 'Variáveis, Tipos Primitivos e Controle de Fluxo',
        lesson_order: 2,
        video_url: 'https://www.youtube.com/watch?v=sTX0UEplF54',
        content:
          'Aprenda a trabalhar com tipos primitivos (int, double, boolean) e estruturas condicionais if/else e laços for para tomar decisões e repetir tarefas em Java.',
        code_example: `public class NotasAluno {
    public static void main(String[] args) {
        double media = 8.5;
        if (media >= 7.0) {
            System.out.println("Aprovado com média: " + media);
        } else {
            System.out.println("Continue praticando!");
        }
    }
}`,
        transcript:
          'Nesta segunda aula de Java, exploramos os tipos primitivos e as estruturas de controle de fluxo. Ao declarar uma variável como double media = 8.5, reservamos memória para números decimais. Em seguida, a estrutura condicional if verifica se a média é maior ou igual a 7.0. Caso seja verdadeira, o sistema imprime Aprovado; caso contrário, executa o bloco else.',
        audio_url: '/audio/java.mp3',
        resources: [
          { title: 'Tipos Primitivos e Fluxo — Dev.java', url: 'https://dev.java/learn/language-basics/', type: 'docs' },
        ],
      },
    ],
  },
  {
    slug: 'htmlecss',
    title: 'HTML e CSS',
    description:
      'Construa páginas web semânticas, acessíveis e responsivas dominando a estrutura do HTML5 e o design moderno com CSS3.',
    level: 'Iniciante',
    theme_color: 'mesh-htmlecss',
    audio_url: '/audio/html_css.mp3',
    lessons: [
      {
        title: 'Estrutura Semântica do HTML5',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=bCFTv8a59PE',
        content:
          'Entenda a anatomia de um documento HTML5 e a importância das tags semânticas (header, main, section, article, footer) para acessibilidade e leitores de tela.',
        code_example: `<!DOCTYPE html>
<html lang="pt-br">
<head>
  <meta charset="UTF-8" />
  <title>Minha Primeira Página</title>
</head>
<body>
  <header><h1>Olá, ABCode!</h1></header>
  <main>
    <p>HTML semântico torna a web acessível para todos.</p>
  </main>
</body>
</html>`,
        transcript:
          'Bem-vindo à trilha de HTML e CSS! O HTML é a espinha dorsal de toda página web. Quando usamos tags semânticas como header, main e footer em vez de apenas divs genéricas, ajudamos leitores de tela e mecanismos de busca a compreender a hierarquia do conteúdo. Sempre defina o atributo lang="pt-br" na tag html para que sintetizadores de voz leiam o texto na pronúncia correta.',
        audio_url: '/audio/html_css.mp3',
        resources: [
          { title: 'MDN Web Docs — HTML Semântico', url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTML', type: 'docs' },
          { title: 'Diretrizes de Acessibilidade W3C (WCAG)', url: 'https://www.w3.org/WAI/standards-guidelines/wcag/', type: 'article' },
        ],
      },
      {
        title: 'Estilização Moderna com Flexbox e Cores Acessíveis',
        lesson_order: 2,
        video_url: 'https://www.youtube.com/watch?v=Ejkb_YpuHWs',
        content:
          'Descubra como alinhar elementos de forma responsiva com CSS Flexbox e aplicar contraste adequado entre texto e plano de fundo.',
        code_example: `.card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px;
  border-radius: 16px;
  background-color: #ffffff;
  color: #111111;
}`,
        transcript:
          'Nesta aula aprendemos a criar layouts flexíveis usando display: flex. Com flex-direction: column e gap: 12px, empilhamos elementos com espaçamento uniforme sem precisar de margens manuais. Também garantimos excelente leitura escolhendo alto contraste entre a cor do texto #111111 e o fundo #ffffff.',
        audio_url: '/audio/html_css.mp3',
        resources: [
          { title: 'Guia Flexbox — MDN', url: 'https://developer.mozilla.org/pt-BR/docs/Web/CSS/CSS_flexible_box_layout', type: 'docs' },
        ],
      },
    ],
  },
  {
    slug: 'sql',
    title: 'SQL',
    description:
      'Explore bancos de dados relacionais: modele tabelas, escreva consultas eficientes com SELECT e JOIN e proteja a integridade dos dados.',
    level: 'Iniciante',
    theme_color: 'mesh-sql',
    audio_url: '/audio/texto_geral.mp3',
    lessons: [
      {
        title: 'Consultas Básicas com SELECT, WHERE e ORDER BY',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=G7bMwefn8RQ',
        content:
          'Aprenda a consultar dados em tabelas relacionais filtrando registros com WHERE e ordenando resultados com ORDER BY.',
        code_example: `SELECT nome, email, xp
FROM alunos
WHERE xp >= 100
ORDER BY xp DESC;`,
        transcript:
          'Olá! Nesta primeira aula de SQL, vamos buscar informações de uma tabela chamada alunos. A cláusula SELECT define quais colunas desejamos retornar: nome, email e xp. A cláusula WHERE filtra apenas quem já acumulou 100 ou mais pontos de experiência, e ORDER BY xp DESC organiza o resultado do maior para o menor.',
        audio_url: '/audio/texto_geral.mp3',
        resources: [
          { title: 'Documentação SQLite SELECT', url: 'https://www.sqlite.org/lang_select.html', type: 'docs' },
        ],
      },
      {
        title: 'Relacionando Tabelas com INNER JOIN e Agregações',
        lesson_order: 2,
        video_url: 'https://www.youtube.com/watch?v=Ofktsne-utM',
        content:
          'Combine dados de múltiplas tabelas usando chaves estrangeiras e INNER JOIN, além de agrupar resultados com COUNT e GROUP BY.',
        code_example: `SELECT c.titulo, COUNT(l.id) AS total_aulas
FROM cursos c
INNER JOIN aulas l ON l.curso_id = c.id
GROUP BY c.id
ORDER BY total_aulas DESC;`,
        transcript:
          'Em bancos de dados relacionais, os dados são organizados em tabelas conectadas por chaves. Usando INNER JOIN ligamos a tabela de cursos à tabela de aulas através da coluna curso_id. Com COUNT(l.id) e GROUP BY c.id, descobrimos exatamente quantas aulas cada curso possui.',
        audio_url: '/audio/texto_geral.mp3',
        resources: [
          { title: 'SQLBolt — Exercícios Interativos de JOIN', url: 'https://sqlbolt.com/', type: 'exercise' },
        ],
      },
    ],
  },
  {
    slug: 'python',
    title: 'Python',
    description:
      'Aprenda uma linguagem versátil, legível e poderosa — de lógica e automação até desenvolvimento web com Django e ciência de dados.',
    level: 'Iniciante',
    theme_color: 'mesh-python',
    audio_url: '/audio/python.mp3',
    lessons: [
      {
        title: 'Primeiros Passos com Python: Variáveis e Funções',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=S9uPNppGsGo',
        content:
          'Conheça a sintaxe limpa do Python, crie funções reutilizáveis com def e utilize f-strings para formatar textos com clareza.',
        code_example: `def saudar(nome: str) -> str:
    return f"Olá, {nome}! Bem-vindo à trilha Python da ABCode."

print(saudar("Maria"))`,
        transcript:
          'Bem-vindo à trilha Python! Python se destaca pela sintaxe próxima da linguagem humana e pela indentação obrigatória que mantém o código legível. No exemplo, criamos a função saudar usando a palavra-chave def e retornamos uma f-string que insere dinamicamente o nome do estudante.',
        audio_url: '/audio/python.mp3',
        resources: [
          { title: 'Tutorial Oficial Python (pt-BR)', url: 'https://docs.python.org/pt-br/3/tutorial/', type: 'docs' },
          { title: 'Repositório de Exemplos Python', url: 'https://github.com/python/cpython', type: 'github' },
        ],
      },
      {
        title: 'Listas, Dicionários e Laços de Repetição',
        lesson_order: 2,
        video_url: 'https://www.youtube.com/watch?v=nIHq1MtJaKs',
        content:
          'Manipule coleções de dados usando listas e dicionários em Python e percorra elementos de forma elegante com o laço for.',
        code_example: `modulos = [
    {"titulo": "Fundamentos", "concluido": True},
    {"titulo": "Estruturas de Dados", "concluido": False},
]

for m in modulos:
    status = "Concluído" if m["concluido"] else "Em andamento"
    print(f"{m['titulo']}: {status}")`,
        transcript:
          'Nesta segunda aula de Python, combinamos listas e dicionários para representar dados estruturados. Cada item da lista modulos é um dicionário com as chaves titulo e concluido. O laço for percorre cada módulo e exibe o status formatado de maneira clara e concisa.',
        audio_url: '/audio/python.mp3',
        resources: [
          { title: 'Estruturas de Dados em Python — Docs', url: 'https://docs.python.org/pt-br/3/tutorial/datastructures.html', type: 'docs' },
        ],
      },
    ],
  },
  {
    slug: 'javascript',
    title: 'JavaScript',
    description:
      'Domine a linguagem interativa da web: manipulação do DOM, eventos, programação assíncrona com async/await e aplicações modernas.',
    level: 'Iniciante',
    theme_color: 'mesh-javascript',
    audio_url: '/audio/texto_geral.mp3',
    lessons: [
      {
        title: 'Fundamentos do JavaScript e Manipulação do DOM',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=1-w1RfGIov4',
        content:
          'Aprenda a usar const, let, arrow functions e manipular elementos da página com segurança usando querySelector e textContent.',
        code_example: `const botao = document.querySelector('#btn-saudacao');
const mensagem = document.querySelector('#mensagem');

botao?.addEventListener('click', () => {
  mensagem.textContent = 'Você ativou a interatividade com JavaScript!';
});`,
        transcript:
          'Olá! Bem-vindo ao curso de JavaScript. O JavaScript permite reagir às ações do usuário diretamente no navegador. Usamos document.querySelector para localizar elementos no HTML e addEventListener para escutar cliques. Preferimos sempre textContent em vez de innerHTML para manter nossa aplicação protegida contra XSS.',
        audio_url: '/audio/texto_geral.mp3',
        resources: [
          { title: 'Guia JavaScript — MDN Web Docs', url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide', type: 'docs' },
        ],
      },
      {
        title: 'Requisições Assíncronas com Fetch e Async/Await',
        lesson_order: 2,
        video_url: 'https://www.youtube.com/watch?v=BXqUH86F-kA',
        content:
          'Consuma APIs REST de forma limpa usando fetch, async/await e tratamento de erros com try/catch.',
        code_example: `async function carregarCursos() {
  try {
    const resposta = await fetch('/api/courses');
    if (!resposta.ok) throw new Error('Falha ao buscar cursos');
    const cursos = await resposta.json();
    console.log('Total de cursos:', cursos.length);
  } catch (erro) {
    console.error(erro.message);
  }
}`,
        transcript:
          'Nesta aula vemos como o front-end conversa com o back-end usando a Fetch API. Ao marcar a função com async, podemos aguardar a resposta HTTP com await sem travar a interface. O bloco try/catch garante que eventuais falhas de rede sejam tratadas com mensagens amigáveis.',
        audio_url: '/audio/texto_geral.mp3',
        resources: [
          { title: 'Usando a Fetch API — MDN', url: 'https://developer.mozilla.org/pt-BR/docs/Web/API/Fetch_API/Using_Fetch', type: 'docs' },
        ],
      },
    ],
  },
  {
    slug: 'ruby',
    title: 'Ruby',
    description:
      'Explore uma linguagem expressiva, elegante e focada na produtividade de desenvolvedores, base do ecossistema Ruby on Rails.',
    level: 'Intermediário',
    theme_color: 'mesh-ruby',
    audio_url: '/audio/ruby.mp3',
    lessons: [
      {
        title: 'Sintaxe Expressiva, Blocos e Iteradores em Ruby',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=2R0DpIdEd00',
        content:
          'Descubra por que Ruby é celebrada por sua expressividade: tudo é objeto, e blocos com each e map tornam o código limpo e natural.',
        code_example: `trilhas = ["Ruby", "Rails", "Testes"]

trilhas.each_with_index do |trilha, indice|
  puts "#{indice + 1}. Estudando #{trilha} na ABCode"
end`,
        transcript:
          'Bem-vindo à trilha de Ruby! Criada com foco na felicidade de quem programa, a linguagem Ruby trata todos os valores como objetos. No exemplo, usamos o iterador each_with_index com um bloco do/end para listar cada etapa da formação com interpolação de strings.',
        audio_url: '/audio/ruby.mp3',
        resources: [
          { title: 'Ruby em Vinte Minutos (Oficial)', url: 'https://www.ruby-lang.org/pt/documentation/quickstart/', type: 'docs' },
        ],
      },
      {
        title: 'Orientação a Objetos e Classes em Ruby',
        lesson_order: 2,
        video_url: 'https://www.youtube.com/watch?v=2R0DpIdEd00',
        content:
          'Crie classes limpas em Ruby utilizando attr_reader, método construtor initialize e métodos de instância.',
        code_example: `class Estudante
  attr_reader :nome, :xp

  def initialize(nome)
    @nome = nome
    @xp = 0
  end

  def concluir_aula
    @xp += 50
  end
end

aluno = Estudante.new("Lucas")
aluno.concluir_aula
puts "#{aluno.nome} possui #{aluno.xp} XP"`,
        transcript:
          'Nesta segunda aula de Ruby, modelamos uma classe Estudante. O macro attr_reader cria automaticamente os métodos de leitura para nome e xp. O método initialize configura o estado inicial do objeto, e concluir_aula incrementa 50 pontos de experiência a cada aula finalizada.',
        audio_url: '/audio/ruby.mp3',
        resources: [
          { title: 'Guia Oficial Ruby on Rails', url: 'https://guides.rubyonrails.org/', type: 'docs' },
        ],
      },
    ],
  },
];

export function seedDatabase(db) {
  const courseCount = db.prepare('SELECT COUNT(*) AS total FROM courses').get().total;
  const hasInstructor = Boolean(db.prepare('SELECT id FROM users WHERE email = ?').get('professor@abcode.com.br'));
  const hasAdmin = Boolean(db.prepare('SELECT id FROM users WHERE email = ?').get('admin@abcode.com.br'));

  if (courseCount > 0 && hasInstructor && hasAdmin) {
    importPythonTrack(db);
    return { seeded: false };
  }

  if (config.nodeEnv === 'production' && config.usingDefaultSeedPasswords) {
    console.warn(
      '[security] AVISO: Contas iniciais sendo criadas em produção com senhas padrão. Defina ADMIN_INITIAL_PASSWORD e INSTRUCTOR_INITIAL_PASSWORD no .env ou altere as senhas imediatamente.',
    );
  }

  const runSeed = db.transaction(() => {
    const insertUser = db.prepare(
      `INSERT OR IGNORE INTO users (name, email, password_hash, role, xp, bio, specialty, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    );

    insertUser.run(
      'Administrador ABCode',
      'admin@abcode.com.br',
      bcrypt.hashSync(config.adminInitialPassword, config.bcryptRounds),
      'admin',
      250,
      'Coordenação técnica e gestão acadêmica da plataforma ABCode.',
      'Gestão & Arquitetura Web',
    );
    insertUser.run(
      'Prof. Ana Souza',
      'professor@abcode.com.br',
      bcrypt.hashSync(config.instructorInitialPassword, config.bcryptRounds),
      'instructor',
      150,
      'Engenheira de Software e educadora focada em acessibilidade digital e fundamentos de programação.',
      'Python, Java & Arquitetura',
    );
    insertUser.run(
      'Aluno Demonstração',
      'aluno@abcode.com.br',
      bcrypt.hashSync(config.demoInitialPassword, config.bcryptRounds),
      'student',
      50,
      'Estudante da comunidade ABCode.',
      '',
    );

    const instructor = db.prepare('SELECT id FROM users WHERE email = ?').get('professor@abcode.com.br');
    const instructorId = instructor?.id ?? null;

    if (courseCount === 0) {
      const insertCourse = db.prepare(
        `INSERT INTO courses (slug, title, description, level, theme_color, audio_url, is_published, instructor_id)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      );
      const insertLesson = db.prepare(
        `INSERT INTO lessons (course_id, title, lesson_order, video_url, content, code_example, transcript, audio_url, is_published, resources_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      );

      for (const course of INITIAL_COURSES) {
        const result = insertCourse.run(
          course.slug,
          course.title,
          course.description,
          course.level,
          course.theme_color,
          course.audio_url,
          instructorId,
        );
        const courseId = Number(result.lastInsertRowid);
        for (const lesson of course.lessons) {
          insertLesson.run(
            courseId,
            lesson.title,
            lesson.lesson_order,
            lesson.video_url,
            lesson.content,
            lesson.code_example,
            lesson.transcript,
            lesson.audio_url,
            JSON.stringify(lesson.resources || []),
          );
        }
      }

      const demoUser = db.prepare('SELECT id FROM users WHERE email = ?').get('aluno@abcode.com.br');
      const firstPythonLesson = db
        .prepare(
          `SELECT l.id FROM lessons l
           INNER JOIN courses c ON c.id = l.course_id
           WHERE c.slug = 'python'
           ORDER BY l.lesson_order ASC LIMIT 1`,
        )
        .get();

      if (demoUser && firstPythonLesson) {
        db.prepare('INSERT OR IGNORE INTO user_progress (user_id, lesson_id) VALUES (?, ?)').run(
          demoUser.id,
          firstPythonLesson.id,
        );
      }
    } else if (instructorId) {
      // Vincula cursos legados sem professor ao professor de demonstração
      db.prepare('UPDATE courses SET instructor_id = ? WHERE instructor_id IS NULL').run(instructorId);
    }
  });

  runSeed();
  importPythonTrack(db);
  return { seeded: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = createDatabase();
  const { seeded } = seedDatabase(db);
  console.info(seeded ? '[seed] Banco populado com sucesso.' : '[seed] Banco já continha dados.');
  db.close();
}

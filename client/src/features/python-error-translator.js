/**
 * Tradutor pedagógico das 20 exceções Python mais comuns para Português Claro (pt-BR),
 * entregando "O quê", "Onde" (linha + destaque PEP 657 quando disponível) e "Próximo passo"
 * (feed-forward acionável), além de detector de 3 erros consecutivos do mesmo tipo.
 */

export const SUPPORTED_EXCEPTIONS = Object.freeze([
  'SyntaxError',
  'IndentationError',
  'TabError',
  'NameError',
  'TypeError',
  'ValueError',
  'ZeroDivisionError',
  'IndexError',
  'KeyError',
  'AttributeError',
  'UnboundLocalError',
  'ImportError',
  'ModuleNotFoundError',
  'FileNotFoundError',
  'RecursionError',
  'OverflowError',
  'AssertionError',
  'EOFError',
  'StopIteration',
  'RuntimeError',
]);

const EXCEPTION_CATALOG = Object.freeze({
  SyntaxError: {
    what: 'Erro de sintaxe: o Python não conseguiu entender a forma como o comando foi escrito.',
    nextStep:
      'Confira se faltam dois-pontos (:) após if/elif/else/for/while/def, se todas as aspas e parênteses foram fechados ou se você usou = no lugar de ==.',
    supportTitle: 'Apoio rápido — Revisando sintaxe básica',
    supportCode:
      '# Submeta 1: Fechar aspas e parênteses\nnome = "ABCode"\n# Submeta 2: Usar dois-pontos (:) ao abrir bloco\nif nome == "ABCode":\n    print("Sintaxe correta!")',
  },
  IndentationError: {
    what: 'Erro de indentação: o recuo de espaços no início da linha não corresponde ao bloco esperado.',
    nextStep:
      'Use exatamente 4 espaços para linhas dentro de if, elif, else, for, while ou def. Use Alt+I no editor para ouvir o nível de cada linha.',
    supportTitle: 'Apoio rápido — Blocos em múltiplos de 4 espaços',
    supportCode:
      '# Submeta 1: Linha do if no nível 0\nif idade >= 18:\n    # Submeta 2: Conteúdo do bloco com 4 espaços\n    print("Inteira")',
  },
  TabError: {
    what: 'Mistura de Tab e espaços na indentação do mesmo bloco.',
    nextStep:
      'Padronize todas as linhas do bloco usando apenas 4 espaços (evite colar código com caracteres Tab misturados).',
    supportTitle: 'Apoio rápido — Padronizando espaços',
    supportCode: '# Submeta 1: Usar sempre 4 espaços por nível\ndef ok():\n    return True',
  },
  NameError: {
    what: 'Nome não encontrado: você usou uma variável ou função que ainda não foi criada (ou digitou o nome com letras diferentes).',
    nextStep:
      'Verifique a grafia exata (maiúsculas/minúsculas e acentos) e confirme se a variável foi definida antes desta linha.',
    supportTitle: 'Apoio rápido — Declarando antes de usar',
    supportCode:
      '# Submeta 1: Definir a variável primeiro\ntotal = 0\n# Submeta 2: Só depois ler ou atualizar\ntotal += 10',
  },
  TypeError: {
    what: 'Erro de tipo: você tentou combinar ou chamar valores de tipos incompatíveis (ex.: somar texto com número ou passar argumentos faltando).',
    nextStep:
      'Verifique os tipos envolvidos com type() e converta textos numéricos com int() ou float() antes de fazer contas.',
    supportTitle: 'Apoio rápido — Convertendo tipos antes de calcular',
    supportCode:
      '# Submeta 1: Converter texto para número\nvalor = int("10")\n# Submeta 2: Somar dois números\nprint(valor + 5)',
  },
  ValueError: {
    what: 'Valor inválido: o tipo está certo, mas o conteúdo não pode ser usado nessa operação (ex.: int("abc") ou int("12.5")).',
    nextStep:
      'Confira o valor enviado para int() ou float(). Para textos com ponto decimal, converta com float() primeiro.',
    supportTitle: 'Apoio rápido — Conversão segura de decimais',
    supportCode: '# Submeta 1: Usar float() para texto com ponto decimal\npreco = float("12.50")\nprint(preco * 2)',
  },
  ZeroDivisionError: {
    what: 'Divisão por zero: na matemática e no Python não é possível dividir um número por 0.',
    nextStep:
      'Antes de dividir, adicione uma proteção como `if divisor == 0: return 0` (ou `if len(lista) == 0:`).',
    supportTitle: 'Apoio rápido — Protegendo divisões',
    supportCode:
      '# Submeta 1: Checar divisor antes da conta\ndef dividir(a, b):\n    if b == 0:\n        return None\n    return a / b',
  },
  IndexError: {
    what: 'Índice fora dos limites: você tentou acessar uma posição que não existe na lista ou no texto.',
    nextStep:
      'Lembre que índices começam em 0 e vão até `len(lista) - 1`. Use `lista[-1]` para o último item e verifique se a lista não está vazia.',
    supportTitle: 'Apoio rápido — Acesso seguro por índice',
    supportCode:
      '# Submeta 1: Conferir se a lista tem itens\nif len(itens) > 0:\n    # Submeta 2: Pegar o último com -1\n    ultimo = itens[-1]',
  },
  KeyError: {
    what: 'Chave não encontrada no dicionário.',
    nextStep:
      'Confira o nome exato da chave ou use `dicionario.get("chave", valor_padrao)` para evitar erro quando a chave não existir.',
    supportTitle: 'Apoio rápido — Leitura segura com .get()',
    supportCode: '# Submeta 1: Usar .get() com valor padrão\nnome = aluno.get("nome", "Visitante")',
  },
  AttributeError: {
    what: 'Atributo ou método inexistente para esse tipo de dado (ex.: chamar `.append()` em um número ou texto).',
    nextStep:
      'Confira se a variável tem o tipo esperado (lista, string, dicionário) e verifique a grafia do método após o ponto.',
    supportTitle: 'Apoio rápido — Conferindo o tipo antes do método',
    supportCode: '# Submeta 1: Métodos de texto funcionam em str\ntexto = "  ana  "\nprint(texto.strip().title())',
  },
  UnboundLocalError: {
    what: 'Variável local lida antes de receber um valor dentro da função.',
    nextStep:
      'Passe o valor necessário como parâmetro da função ou inicialize a variável dentro da função antes de usá-la.',
    supportTitle: 'Apoio rápido — Passando dados via parâmetro',
    supportCode:
      '# Submeta 1: Receber total como parâmetro (função pura)\ndef somar_bonus(total, bonus):\n    return total + bonus',
  },
  ImportError: {
    what: 'Não foi possível importar o item pedido a partir desse módulo.',
    nextStep: 'Verifique se o nome após `import` está escrito corretamente e pertence ao módulo informado.',
    supportTitle: 'Apoio rápido — Importação explícita',
    supportCode: '# Submeta 1: Importar função da biblioteca padrão\nfrom math import sqrt\nprint(sqrt(16))',
  },
  ModuleNotFoundError: {
    what: 'Módulo não encontrado no ambiente Python do navegador.',
    nextStep:
      'Confira a grafia do nome do módulo. Na Fase 1 do ABCode você só precisa da biblioteca padrão do Python (math, json, csv, etc.).',
    supportTitle: 'Apoio rápido — Biblioteca padrão disponível',
    supportCode: 'import math\nprint(math.floor(4.8))',
  },
  FileNotFoundError: {
    what: 'Arquivo não encontrado no caminho informado.',
    nextStep: 'Confira o nome exato do arquivo e verifique se ele foi criado antes da leitura.',
    supportTitle: 'Apoio rápido — Criando antes de ler',
    supportCode: 'with open("notas.txt", "w") as f:\n    f.write("OK")',
  },
  RecursionError: {
    what: 'Limite máximo de recursão atingido: uma função chamou a si mesma sem parar.',
    nextStep: 'Adicione um caso-base claro que devolva um resultado sem chamar a função novamente, ou use um laço for/while.',
    supportTitle: 'Apoio rápido — Caso-base obrigatório',
    supportCode: 'def fatorial(n):\n    if n <= 1:\n        return 1\n    return n * fatorial(n - 1)',
  },
  OverflowError: {
    what: 'Número grande demais para ser representado como decimal (float).',
    nextStep: 'Reduza expoentes muito altos ou use inteiros quando precisar de precisão exata.',
    supportTitle: 'Apoio rápido — Evitando potências excessivas',
    supportCode: 'resultado = 2 ** 10  # Use valores dentro de faixas esperadas',
  },
  AssertionError: {
    what: 'Um teste `assert` falhou: o valor obtido pela função foi diferente do valor esperado.',
    nextStep:
      'Compare a entrada que falhou com o retorno real da sua função usando `print()` e verifique valores de fronteira (0, vazio, <= vs <).',
    supportTitle: 'Apoio rápido — Comparando obtido vs. esperado',
    supportCode:
      '# Submeta 1: Testar caso simples e fronteira\nassert eh_par(4) is True\nassert eh_par(0) is True',
  },
  EOFError: {
    what: 'Fim das entradas: `input()` foi chamado mais vezes do que a quantidade de linhas informadas no painel de entradas.',
    nextStep: 'Adicione todas as linhas esperadas no campo de entradas ou use parâmetros de função nos testes.',
    supportTitle: 'Apoio rápido — Fornecendo entradas suficientes',
    supportCode: '# Para testar funções automaticamente, prefira receber parâmetros em vez de input()',
  },
  StopIteration: {
    what: 'O iterador chegou ao fim e não há mais elementos para `next()`.',
    nextStep: 'Prefira percorrer a sequência com `for item in colecao:` ou forneça um valor padrão em `next(it, None)`.',
    supportTitle: 'Apoio rápido — Iteração segura com for',
    supportCode: 'for item in [1, 2, 3]:\n    print(item)',
  },
  RuntimeError: {
    what: 'Erro em tempo de execução (como tempo limite excedido ou alteração de estrutura durante iteração).',
    nextStep:
      'Se houve aviso de tempo limite, verifique se algum laço `while` esqueceu de atualizar a variável de controle.',
    supportTitle: 'Apoio rápido — Garantindo parada no while',
    supportCode:
      '# Submeta 1: Atualizar variável de controle em toda volta\ni = 0\nwhile i < 3:\n    i += 1',
  },
});

/**
 * Analisa um traceback Python (string) e retorna uma explicação pedagógica em Português Claro.
 */
export function translatePythonError(rawTraceback = '') {
  const text = String(rawTraceback || '').trim();
  if (!text) {
    return {
      errorType: 'RuntimeError',
      lineNumber: null,
      detail: '',
      caretHighlight: '',
      what: EXCEPTION_CATALOG.RuntimeError.what,
      where: 'Não foi possível identificar a linha exata.',
      nextStep: EXCEPTION_CATALOG.RuntimeError.nextStep,
      supportCard: {
        title: EXCEPTION_CATALOG.RuntimeError.supportTitle,
        code: EXCEPTION_CATALOG.RuntimeError.supportCode,
      },
    };
  }

  // Detecta timeout do Web Worker (proteção contra laço infinito)
  if (/tempo limite|infinite loop|laço infinito|timeout/i.test(text)) {
    return {
      errorType: 'RuntimeError',
      lineNumber: null,
      detail: text,
      caretHighlight: '',
      what: 'A execução foi interrompida após 3 segundos para evitar travamento (possível laço infinito).',
      where: 'Verifique os laços `while` do seu código.',
      nextStep:
        'Confira se a variável usada na condição do `while` está mudando em toda volta para que a condição consiga virar False.',
      supportCard: {
        title: EXCEPTION_CATALOG.RuntimeError.supportTitle,
        code: EXCEPTION_CATALOG.RuntimeError.supportCode,
      },
    };
  }

  const lines = text.split(/\r?\n/);
  let errorType = 'RuntimeError';
  let detail = '';

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = lines[i].match(/^([A-Za-z_][A-Za-z0-9_]*(?:Error|Iteration))(?::\s*(.*))?$/);
    if (match) {
      errorType = match[1];
      detail = (match[2] || '').trim();
      break;
    }
  }

  // Captura última linha referente ao código do estudante (<exec> ou <string> ou <unknown>)
  let lineNumber = null;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const lineMatch = lines[i].match(/File\s+"<(?:exec|string|unknown)>",\s+line\s+(\d+)/i);
    if (lineMatch) {
      lineNumber = Number.parseInt(lineMatch[1], 10);
      break;
    }
  }
  if (lineNumber === null) {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const genericLine = lines[i].match(/line\s+(\d+)/i);
      if (genericLine) {
        lineNumber = Number.parseInt(genericLine[1], 10);
        break;
      }
    }
  }

  // Captura marcador de subexpressão PEP 657 (ex.: ~~~^^^~~~) quando presente
  let caretHighlight = '';
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*[~^]+\s*$/.test(lines[i]) && i > 0) {
      caretHighlight = `${lines[i - 1]}\n${lines[i]}`;
      break;
    }
  }

  const entry = EXCEPTION_CATALOG[errorType] || EXCEPTION_CATALOG.RuntimeError;

  // Dicas específicas baseadas no detalhe exato
  let customNextStep = entry.nextStep;
  if (errorType === 'NameError') {
    const varMatch = detail.match(/name '([^']+)' is not defined/);
    if (varMatch) {
      customNextStep = `O nome "${varMatch[1]}" não foi encontrado. Confira se você digitou igual à declaração ou se esqueceu de colocá-lo entre aspas caso seja um texto.`;
    }
  } else if (errorType === 'SyntaxError' && /expected ':'/i.test(detail)) {
    customNextStep = 'Faltou colocar dois-pontos (:) no final da linha do if, elif, else, for, while ou def.';
  } else if (errorType === 'TypeError' && /can only concatenate str/i.test(detail)) {
    customNextStep =
      'Você tentou juntar texto (str) com número usando +. Use uma f-string (f"{texto}{numero}") ou converta com str()/int().';
  }

  const where = lineNumber
    ? `Na linha ${lineNumber} do seu código (confira também a linha imediatamente acima).`
    : 'No bloco executado acima.';

  return {
    errorType,
    lineNumber,
    detail,
    caretHighlight,
    what: entry.what,
    where,
    nextStep: customNextStep,
    supportCard: {
      title: entry.supportTitle,
      code: entry.supportCode,
    },
  };
}

/**
 * Rastreia erros consecutivos do mesmo tipo e sinaliza Cartão de Apoio Focalizado ao atingir 3 repetições.
 */
export function createErrorStreakTracker(threshold = 3) {
  let lastType = '';
  let count = 0;

  return {
    recordError(errorType) {
      if (!errorType) {
        return { count: 0, showSupportCard: false };
      }
      if (errorType === lastType) {
        count += 1;
      } else {
        lastType = errorType;
        count = 1;
      }
      return {
        errorType: lastType,
        count,
        showSupportCard: count >= threshold,
      };
    },
    reset() {
      lastType = '';
      count = 0;
    },
    getState() {
      return { errorType: lastType, count };
    },
  };
}

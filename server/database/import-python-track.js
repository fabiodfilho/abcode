import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('../..', import.meta.url));
export const PYTHON_TRACK_DIR = resolve(ROOT_DIR, 'content', 'trilhas', 'python');

export const COMPETENCY_KEYS = Object.freeze([
  'leitura_rastreamento',
  'logica_fluxo',
  'depuracao_testes',
  'estruturas_dados',
  'arquitetura_projetos',
  'colaboracao_aberta',
]);

const COMPETENCY_SET = new Set(COMPETENCY_KEYS);

/**
 * Valida o esquema declarativo de uma unidade da trilha Python (Fase 1 completa ou Fase 2 blueprint).
 */
export function validateUnitSchema(unit, sourceName = 'unit') {
  const errors = [];
  if (!unit || typeof unit !== 'object') {
    return { ok: false, errors: [`${sourceName}: unidade deve ser um objeto JSON.`] };
  }

  const requiredStrings = ['id', 'unit_code', 'module_id', 'slug', 'title', 'feed_up', 'context_pbl', 'explanation'];
  for (const field of requiredStrings) {
    if (typeof unit[field] !== 'string' || !unit[field].trim()) {
      errors.push(`${sourceName}: campo obrigatório "${field}" ausente ou vazio.`);
    }
  }

  if (!Number.isInteger(unit.order) || unit.order < 1) {
    errors.push(`${sourceName}: "order" deve ser um inteiro positivo.`);
  }
  if (!Number.isInteger(unit.module_order) || unit.module_order < 0) {
    errors.push(`${sourceName}: "module_order" deve ser um inteiro >= 0.`);
  }
  if (!Number.isInteger(unit.estimated_minutes) || unit.estimated_minutes < 5) {
    errors.push(`${sourceName}: "estimated_minutes" deve ser um inteiro >= 5.`);
  }
  if (!Array.isArray(unit.competencies) || unit.competencies.length === 0) {
    errors.push(`${sourceName}: "competencies" deve conter ao menos uma competência.`);
  } else {
    for (const c of unit.competencies) {
      if (!COMPETENCY_SET.has(c)) {
        errors.push(`${sourceName}: competência inválida "${c}".`);
      }
    }
  }

  const isPhase1 = unit.phase === 1 || unit.is_published === true;
  if (isPhase1) {
    if (!unit.worked_example?.code || !Array.isArray(unit.worked_example?.trace_table?.rows)) {
      errors.push(`${sourceName}: Fase 1 exige worked_example com código e tabela de rastreamento.`);
    }
    if (
      !unit.primm?.predict?.options?.length ||
      !unit.primm?.run?.starter_code ||
      !unit.primm?.investigate?.options?.length ||
      !unit.primm?.modify?.tests?.length
    ) {
      errors.push(`${sourceName}: Fase 1 exige os 4 estágios PRIMM completos (predict, run, investigate, modify).`);
    }
    if (!Array.isArray(unit.parsons?.blocks) || unit.parsons.blocks.length < 2) {
      errors.push(`${sourceName}: Fase 1 exige Problema de Parsons com blocos e distratores.`);
    }
    if (!Array.isArray(unit.make_challenge?.options) || unit.make_challenge.options.length < 2) {
      errors.push(`${sourceName}: Fase 1 exige Desafio Make com ao menos 2 opções autônomas.`);
    } else {
      for (const opt of unit.make_challenge.options) {
        if (!Array.isArray(opt.tests) || opt.tests.length < 4) {
          errors.push(`${sourceName}: opção "${opt.id}" do Desafio Make exige ao menos 4 casos de teste.`);
        }
      }
    }
    if (!Array.isArray(unit.make_challenge?.hints) || unit.make_challenge.hints.length < 3) {
      errors.push(`${sourceName}: Fase 1 exige dicas graduais em 3 níveis.`);
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Carrega e valida todas as unidades (M0-M4 completos + M5-M7 blueprints), glossário e validações de módulo.
 */
export function loadPythonTrackContent(trackDir = PYTHON_TRACK_DIR) {
  const unitsDir = join(trackDir, 'units');
  const blueprintsPath = join(trackDir, 'blueprints-m5-m7.json');
  const glossaryPath = join(trackDir, 'glossary.json');
  const validationsPath = join(trackDir, 'module-validations.json');
  const weeksPath = join(trackDir, 'weeks.json');

  const units = [];
  if (existsSync(unitsDir)) {
    const files = readdirSync(unitsDir)
      .filter((f) => f.endsWith('.json'))
      .sort();
    for (const file of files) {
      const raw = JSON.parse(readFileSync(join(unitsDir, file), 'utf8'));
      const check = validateUnitSchema(raw, file);
      if (!check.ok) {
        throw new Error(`Esquema inválido na trilha Python:\n${check.errors.join('\n')}`);
      }
      units.push(raw);
    }
  }

  if (existsSync(blueprintsPath)) {
    const blueprints = JSON.parse(readFileSync(blueprintsPath, 'utf8'));
    for (const bp of blueprints) {
      const check = validateUnitSchema(bp, bp.unit_code || 'blueprint');
      if (!check.ok) {
        throw new Error(`Blueprint inválido na trilha Python:\n${check.errors.join('\n')}`);
      }
      units.push(bp);
    }
  }

  units.sort((a, b) => a.order - b.order);

  const glossary = existsSync(glossaryPath) ? JSON.parse(readFileSync(glossaryPath, 'utf8')) : [];
  const moduleValidations = existsSync(validationsPath) ? JSON.parse(readFileSync(validationsPath, 'utf8')) : [];
  const weeks = existsSync(weeksPath) ? JSON.parse(readFileSync(weeksPath, 'utf8')) : [];

  return { units, glossary, moduleValidations, weeks };
}

/**
 * Sincroniza a trilha declarativa de Python e o glossário com o SQLite de forma idempotente,
 * preservando progresso de alunos e aulas personalizadas cadastradas manualmente.
 */
export function importPythonTrack(db, { trackDir = PYTHON_TRACK_DIR } = {}) {
  const { units, glossary } = loadPythonTrackContent(trackDir);
  if (units.length === 0) {
    return { importedUnits: 0, importedTerms: 0 };
  }

  const pythonCourse = db.prepare("SELECT id FROM courses WHERE LOWER(slug) = 'python'").get();
  if (!pythonCourse) {
    return { importedUnits: 0, importedTerms: 0 };
  }

  const syncTx = db.transaction(() => {
    // Atualiza descrição editorial da trilha Python sem sobrescrever visibilidade configurada no admin
    db.prepare(
      `UPDATE courses
       SET description = COALESCE(NULLIF(description, ''), ?)
       WHERE id = ?`,
    ).run(
      'Aprenda Python do zero com o Método ABCode: texto interativo em Português Claro, editor executável no navegador, PRIMM, Parsons acessível e projetos reais.',
      pythonCourse.id,
    );

    const findByUnitCode = db.prepare('SELECT id FROM lessons WHERE course_id = ? AND unit_code = ?');
    const insertLesson = db.prepare(
      `INSERT INTO lessons (
         course_id, title, lesson_order, video_url, content, code_example, transcript, audio_url,
         is_published, resources_json, lesson_type, module_slug, module_order, unit_code,
         estimated_minutes, allow_guest, payload_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const updateLesson = db.prepare(
      `UPDATE lessons
       SET title = ?, lesson_order = ?, video_url = ?, content = ?, code_example = ?, transcript = ?,
           audio_url = ?, is_published = ?, lesson_type = ?, module_slug = ?, module_order = ?,
           estimated_minutes = ?, allow_guest = ?, payload_json = ?
       WHERE id = ?`,
    );

    // Oculta aulas legadas antigas do seed Python somente se ainda não houver unidades interativas importadas
    const existingInteractive = db
      .prepare("SELECT COUNT(*) AS total FROM lessons WHERE course_id = ? AND lesson_type = 'interactive_primm'")
      .get(pythonCourse.id).total;

    if (existingInteractive === 0) {
      db.prepare(
        `UPDATE lessons
         SET is_published = 0
         WHERE course_id = ? AND (unit_code IS NULL OR unit_code = '') AND lesson_type = 'legacy'`,
      ).run(pythonCourse.id);
    }

    let importedUnits = 0;
    for (const unit of units) {
      const codeExample = unit.worked_example?.code || unit.primm?.run?.starter_code || '';
      const transcriptText =
        (unit.micro_video?.transcript_segments || [])
          .map((seg) => `[${seg.time}] ${seg.text}`)
          .join('\n') || unit.explanation;
      const payloadJson = JSON.stringify(unit);
      const videoUrl = unit.micro_video?.url || '';
      const isPublished = unit.is_published ? 1 : 0;
      const allowGuest = unit.is_guest_accessible ? 1 : 0;

      const existing = findByUnitCode.get(pythonCourse.id, unit.unit_code);
      if (existing) {
        updateLesson.run(
          unit.title,
          unit.order,
          videoUrl,
          unit.explanation,
          codeExample,
          transcriptText,
          '/audio/python.mp3',
          isPublished,
          'interactive_primm',
          unit.module_id,
          unit.module_order,
          unit.estimated_minutes,
          allowGuest,
          payloadJson,
          existing.id,
        );
      } else {
        insertLesson.run(
          pythonCourse.id,
          unit.title,
          unit.order,
          videoUrl,
          unit.explanation,
          codeExample,
          transcriptText,
          '/audio/python.mp3',
          isPublished,
          JSON.stringify([
            {
              title: 'Documentação Oficial Python (pt-BR)',
              url: 'https://docs.python.org/pt-br/3/tutorial/',
              type: 'docs',
            },
          ]),
          'interactive_primm',
          unit.module_id,
          unit.module_order,
          unit.unit_code,
          unit.estimated_minutes,
          allowGuest,
          payloadJson,
        );
      }
      importedUnits += 1;
    }

    const upsertTerm = db.prepare(
      `INSERT INTO glossary_terms (slug, term, python_keyword, definition_plain, example_code, libras_video_url, libras_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET
         term = excluded.term,
         python_keyword = excluded.python_keyword,
         definition_plain = excluded.definition_plain,
         example_code = excluded.example_code,
         libras_status = CASE
           WHEN glossary_terms.libras_video_url IS NOT NULL AND TRIM(glossary_terms.libras_video_url) != ''
           THEN glossary_terms.libras_status
           ELSE excluded.libras_status
         END`,
    );

    let importedTerms = 0;
    for (const item of glossary) {
      upsertTerm.run(
        item.slug,
        item.term,
        item.python_keyword || '',
        item.definition_plain,
        item.example_code || '',
        item.libras_video_url || '',
        item.libras_status || 'Sinal em gravação pela comunidade',
      );
      importedTerms += 1;
    }

    return { importedUnits, importedTerms };
  });

  return syncTx();
}

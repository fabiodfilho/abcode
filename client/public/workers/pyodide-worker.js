/* eslint-env worker */
/**
 * Web Worker isolado para execução de Python client-side via Pyodide (WebAssembly).
 * Não depende de SharedArrayBuffer (mantendo compatibilidade total com YouTube e VLibras sem COEP global).
 * Proteção contra laços infinitos é garantida pelo runner principal (timeout ~3s + terminate).
 */

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/';
let pyodideReadyPromise = null;

async function ensurePyodide() {
  if (!pyodideReadyPromise) {
    self.postMessage({ type: 'status', message: 'Carregando motor Python (Pyodide) no navegador...' });
    importScripts(`${PYODIDE_INDEX_URL}pyodide.js`);
    pyodideReadyPromise = self.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
  }
  return pyodideReadyPromise;
}

self.onmessage = async (event) => {
  const { id, type, code = '', inputs = [], tests = [] } = event.data || {};
  if (type === 'warmup') {
    try {
      await ensurePyodide();
      self.postMessage({ id, type: 'ready' });
    } catch (err) {
      self.postMessage({ id, type: 'error', error: String(err?.message || err) });
    }
    return;
  }

  if (type !== 'run' && type !== 'test') {
    return;
  }

  try {
    const pyodide = await ensurePyodide();

    pyodide.globals.set('_abcode_user_code', String(code));
    pyodide.globals.set('_abcode_inputs_json', JSON.stringify(Array.isArray(inputs) ? inputs : []));
    pyodide.globals.set('_abcode_tests_json', JSON.stringify(Array.isArray(tests) ? tests : []));
    pyodide.globals.set('_abcode_mode', type);

    const rawResult = await pyodide.runPythonAsync(`
import builtins, io, json, sys, traceback

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_inputs = json.loads(_abcode_inputs_json)
_input_idx = 0

def _abcode_input(prompt=""):
    global _input_idx
    if prompt:
        _stdout_buf.write(str(prompt))
    if _input_idx >= len(_inputs):
        raise EOFError("Fim das entradas fornecidas no painel de dados.")
    val = str(_inputs[_input_idx])
    _input_idx += 1
    return val

_orig_stdout = sys.stdout
_orig_stderr = sys.stderr
_orig_input = builtins.input
sys.stdout = _stdout_buf
sys.stderr = _stderr_buf
builtins.input = _abcode_input

_namespace = {"__name__": "__main__"}
_error_tb = ""
_test_results = []

try:
    exec(compile(_abcode_user_code, "<exec>", "exec"), _namespace)
    if _abcode_mode == "test":
        _tests = json.loads(_abcode_tests_json)
        for _t in _tests:
            _label = _t.get("label", "Teste")
            _call = _t.get("call", "")
            _expected = _t.get("expected")
            _visible = _t.get("visible", True)
            try:
                _actual = eval(_call, _namespace)
                # Normaliza tuplas para listas para comparação JSON limpa
                def _norm(v):
                    if isinstance(v, tuple):
                        return [_norm(x) for x in v]
                    if isinstance(v, list):
                        return [_norm(x) for x in v]
                    return v
                _passed = _norm(_actual) == _norm(_expected)
                _test_results.append({
                    "label": _label,
                    "call": _call,
                    "expected": _norm(_expected),
                    "actual": _norm(_actual),
                    "visible": _visible,
                    "passed": _passed,
                    "error": ""
                })
            except Exception:
                _test_results.append({
                    "label": _label,
                    "call": _call,
                    "expected": _expected,
                    "actual": None,
                    "visible": _visible,
                    "passed": False,
                    "error": traceback.format_exc()
                })
except Exception:
    _error_tb = traceback.format_exc()
finally:
    sys.stdout = _orig_stdout
    sys.stderr = _orig_stderr
    builtins.input = _orig_input

json.dumps({
    "stdout": _stdout_buf.getvalue(),
    "stderr": _stderr_buf.getvalue(),
    "error": _error_tb,
    "tests": _test_results
}, ensure_ascii=False)
`);

    const parsed = JSON.parse(rawResult);
    self.postMessage({ id, type: 'result', ...parsed });
  } catch (err) {
    self.postMessage({
      id,
      type: 'result',
      stdout: '',
      stderr: '',
      error: String(err?.message || err),
      tests: [],
    });
  }
};
